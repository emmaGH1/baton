//! Baton: a scheduled, repeatable handoff of a Solana program's upgrade rights.
//!
//! A per-program PDA holds the target's loader-v3 upgrade authority. The PDA's
//! state names exactly one *lead* who may ship upgrades, plus an optional pending
//! handoff (next lead + cutoff time).
//!
//! Rules, enforced at execution time:
//! - Before the cutoff, the current lead is the only one who can upgrade.
//! - At the cutoff, if the next lead accepted, they become the lead. The outgoing
//!   lead is rejected from then on. No transaction is needed at the cutoff.
//! - At the cutoff, if the next lead never accepted, the handoff lapses and the
//!   current lead keeps control. The program can never be left without a lead.
//! - A lead can schedule the next handoff, so the baton can be passed every term.
//! - A lead can move the upgrade authority out of Baton (for example to a multisig)
//!   whenever no accepted handoff is pending.
use solana_loader_v3_interface::{
    get_program_data_address,
    instruction::{set_upgrade_authority, upgrade},
};
use solana_program::{
    account_info::AccountInfo, clock::Clock, entrypoint, entrypoint::ProgramResult, msg,
    program::invoke_signed, program_error::ProgramError, pubkey::Pubkey, rent::Rent,
    sysvar::Sysvar,
};
use solana_system_interface::instruction::create_account;

entrypoint!(process);

const SEED: &[u8] = b"baton";
// lead (32) | next (32) | cutoff unix seconds (8) | pending (1) | accepted (1)
const STATE_LEN: usize = 74;
const LOADER: Pubkey = solana_program::pubkey!("BPFLoaderUpgradeab1e11111111111111111111111");

const NOT_LEAD: ProgramError = ProgramError::Custom(1);
const BAD_ACCEPTANCE: ProgramError = ProgramError::Custom(2);
const BAD_SCHEDULE: ProgramError = ProgramError::Custom(3);
const LOCKED: ProgramError = ProgramError::Custom(4);

struct State {
    lead: Pubkey,
    next: Pubkey,
    cutoff: i64,
    pending: bool,
    accepted: bool,
}

impl State {
    fn read(bytes: &[u8]) -> Self {
        State {
            lead: Pubkey::new_from_array(bytes[0..32].try_into().unwrap()),
            next: Pubkey::new_from_array(bytes[32..64].try_into().unwrap()),
            cutoff: i64::from_le_bytes(bytes[64..72].try_into().unwrap()),
            pending: bytes[72] == 1,
            accepted: bytes[73] == 1,
        }
    }

    fn write(&self, bytes: &mut [u8]) {
        bytes[0..32].copy_from_slice(self.lead.as_ref());
        bytes[32..64].copy_from_slice(self.next.as_ref());
        bytes[64..72].copy_from_slice(&self.cutoff.to_le_bytes());
        bytes[72] = self.pending as u8;
        bytes[73] = self.accepted as u8;
    }

    /// Apply a handoff whose cutoff has passed. Called before every rule check,
    /// so the cutoff takes effect even if nobody sends a transaction at that time.
    fn settle(&mut self, now: i64) {
        if self.pending && now >= self.cutoff {
            if self.accepted {
                msg!("Baton: handoff completed; lead is now {}", self.next);
                self.lead = self.next;
            } else {
                msg!("Baton: handoff lapsed (never accepted); lead stays {}", self.lead);
            }
            self.pending = false;
            self.accepted = false;
            self.next = Pubkey::default();
        }
    }
}

/// The loader's upgrade authority recorded in a ProgramData account, if any.
fn upgrade_authority(programdata: &AccountInfo) -> Result<Option<Pubkey>, ProgramError> {
    let data = programdata.try_borrow_data()?;
    if *programdata.owner != LOADER || data.len() < 45 || data[0..4] != 3u32.to_le_bytes() {
        return Err(ProgramError::InvalidAccountData);
    }
    Ok((data[12] == 1).then(|| Pubkey::new_from_array(data[13..45].try_into().unwrap())))
}

fn process(program: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    let [actor, state, target, rest @ ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if !actor.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    let (address, bump) = Pubkey::find_program_address(&[SEED, target.key.as_ref()], program);
    if *state.key != address {
        return Err(ProgramError::InvalidSeeds);
    }
    let bump_seed = [bump];
    let signer: &[&[u8]] = &[SEED, target.key.as_ref(), &bump_seed];
    let now = Clock::get()?.unix_timestamp;

    // 0: register. Only the program's current upgrade authority can register it.
    if let [0] = data {
        let [programdata, system] = rest else {
            return Err(ProgramError::NotEnoughAccountKeys);
        };
        if *programdata.key != get_program_data_address(target.key)
            || upgrade_authority(programdata)? != Some(*actor.key)
        {
            return Err(ProgramError::InvalidArgument);
        }
        let create = create_account(
            actor.key,
            state.key,
            Rent::get()?.minimum_balance(STATE_LEN),
            STATE_LEN as u64,
            program,
        );
        invoke_signed(&create, &[actor.clone(), state.clone(), system.clone()], &[signer])?;
        let fresh = State { lead: *actor.key, next: Pubkey::default(), cutoff: 0, pending: false, accepted: false };
        fresh.write(&mut state.try_borrow_mut_data()?);
        msg!("Baton: registered; lead is {}", actor.key);
        return Ok(());
    }

    if state.owner != program || state.data_len() != STATE_LEN {
        return Err(ProgramError::InvalidAccountData);
    }
    let mut s = State::read(&state.try_borrow_data()?);
    s.settle(now);

    match data {
        // 1: schedule {next lead, cutoff}. Lead only; can't override an accepted handoff.
        [1, payload @ ..] if payload.len() == 40 => {
            let next = Pubkey::new_from_array(payload[..32].try_into().unwrap());
            let cutoff = i64::from_le_bytes(payload[32..].try_into().unwrap());
            if *actor.key != s.lead {
                msg!("Baton: only the lead can schedule a handoff");
                return Err(NOT_LEAD);
            }
            if s.pending && s.accepted {
                msg!("Baton: an accepted handoff is already locked in");
                return Err(LOCKED);
            }
            if next == s.lead || next == Pubkey::default() || cutoff <= now {
                return Err(BAD_SCHEDULE);
            }
            s.next = next;
            s.cutoff = cutoff;
            s.pending = true;
            s.accepted = false;
            msg!("Baton: handoff to {} scheduled for {}", next, cutoff);
        }
        // 2: accept. Next lead only, before the cutoff.
        [2] => {
            if !s.pending || *actor.key != s.next || s.accepted {
                msg!("Baton: no handoff for this signer to accept");
                return Err(BAD_ACCEPTANCE);
            }
            s.accepted = true;
            msg!("Baton: {} accepted; becomes lead at {}", actor.key, s.cutoff);
        }
        // 3: upgrade. Whoever is lead right now.
        [3] => {
            if *actor.key != s.lead {
                msg!("Baton: rejected; {} is not the lead at {}", actor.key, now);
                return Err(NOT_LEAD);
            }
            let [programdata, buffer, spill, rent, clock, loader] = rest else {
                return Err(ProgramError::NotEnoughAccountKeys);
            };
            let ix = upgrade(target.key, buffer.key, state.key, spill.key);
            if ix.program_id != *loader.key
                || ix.accounts[0].pubkey != *programdata.key
                || ix.accounts[4].pubkey != *rent.key
                || ix.accounts[5].pubkey != *clock.key
                || spill.key != actor.key
            {
                return Err(ProgramError::InvalidArgument);
            }
            s.write(&mut state.try_borrow_mut_data()?);
            msg!("Baton: upgrade shipped by lead {} at {}", actor.key, now);
            return invoke_signed(
                &ix,
                &[programdata.clone(), target.clone(), buffer.clone(), spill.clone(),
                  rent.clone(), clock.clone(), state.clone(), loader.clone()],
                &[signer],
            );
        }
        // 4: release. Lead moves upgrade authority out of Baton (e.g. to a multisig).
        [4] => {
            let [programdata, new_authority, loader] = rest else {
                return Err(ProgramError::NotEnoughAccountKeys);
            };
            if *actor.key != s.lead {
                msg!("Baton: only the lead can release");
                return Err(NOT_LEAD);
            }
            if s.pending && s.accepted {
                msg!("Baton: an accepted handoff is locked in; release after the cutoff");
                return Err(LOCKED);
            }
            let ix = set_upgrade_authority(target.key, state.key, Some(new_authority.key));
            if ix.program_id != *loader.key || ix.accounts[0].pubkey != *programdata.key {
                return Err(ProgramError::InvalidArgument);
            }
            msg!("Baton: upgrade authority released to {}", new_authority.key);
            return invoke_signed(
                &ix,
                &[programdata.clone(), state.clone(), new_authority.clone(), loader.clone()],
                &[signer],
            );
        }
        _ => return Err(ProgramError::InvalidInstructionData),
    }
    s.write(&mut state.try_borrow_mut_data()?);
    Ok(())
}
