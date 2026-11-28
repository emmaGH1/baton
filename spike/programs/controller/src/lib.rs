use solana_loader_v3_interface::instruction::upgrade;
use solana_program::{
    account_info::AccountInfo, clock::Clock, entrypoint, entrypoint::ProgramResult, msg,
    program::invoke_signed, program_error::ProgramError, pubkey::Pubkey, rent::Rent,
    sysvar::Sysvar,
};
use solana_system_interface::instruction::create_account;

entrypoint!(process);

const SEED: &[u8] = b"handoff";
const STATE_LEN: usize = 41; // accepted flag, successor, cutoff slot
const NOT_ACTIVE: ProgramError = ProgramError::Custom(1);
const BAD_ACCEPTANCE: ProgramError = ProgramError::Custom(2);

fn process(program: &Pubkey, accounts: &[AccountInfo], data: &[u8]) -> ProgramResult {
    let [actor, state, target, founder, rest @ ..] = accounts else {
        return Err(ProgramError::NotEnoughAccountKeys);
    };
    if !actor.is_signer {
        return Err(ProgramError::MissingRequiredSignature);
    }
    let base_seeds = [SEED, target.key.as_ref(), founder.key.as_ref()];
    let (address, bump) = Pubkey::find_program_address(&base_seeds, program);
    if *state.key != address {
        return Err(ProgramError::InvalidSeeds);
    }
    let bump_seed = [bump];
    let signer = [base_seeds[0], base_seeds[1], base_seeds[2], &bump_seed];
    match data {
        [0, payload @ ..] if payload.len() == 40 => {
            let [system] = rest else {
                return Err(ProgramError::NotEnoughAccountKeys);
            };
            if actor.key != founder.key || payload[..32] == founder.key.to_bytes() {
                return Err(ProgramError::InvalidArgument);
            }
            let cutoff = u64::from_le_bytes(payload[32..].try_into().unwrap());
            if cutoff <= Clock::get()?.slot {
                return Err(ProgramError::InvalidArgument);
            }
            let create = create_account(
                actor.key,
                state.key,
                Rent::get()?.minimum_balance(STATE_LEN),
                STATE_LEN as u64,
                program,
            );
            invoke_signed(
                &create,
                &[actor.clone(), state.clone(), system.clone()],
                &[&signer],
            )?;
            state.try_borrow_mut_data()?[1..].copy_from_slice(payload);
            Ok(())
        }
        [1] | [2] => {
            if state.owner != program || state.data_len() != STATE_LEN {
                return Err(ProgramError::InvalidAccountData);
            }
            let (accepted, successor, cutoff) = {
                let bytes = state.try_borrow_data()?;
                (
                    bytes[0] == 1,
                    Pubkey::new_from_array(bytes[1..33].try_into().unwrap()),
                    u64::from_le_bytes(bytes[33..41].try_into().unwrap()),
                )
            };
            let now = Clock::get()?.slot;
            if data[0] == 1 {
                if *actor.key != successor || now >= cutoff || accepted {
                    return Err(BAD_ACCEPTANCE);
                }
                state.try_borrow_mut_data()?[0] = 1;
                return Ok(());
            }
            let active = if now < cutoff {
                Some(*founder.key)
            } else {
                accepted.then_some(successor)
            };
            if active != Some(*actor.key) {
                msg!("Handoff: signer inactive at slot {}", now);
                return Err(NOT_ACTIVE);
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
            msg!("Handoff: upgrade authorized at slot {}", now);
            invoke_signed(
                &ix,
                &[
                    programdata.clone(),
                    target.clone(),
                    buffer.clone(),
                    spill.clone(),
                    rent.clone(),
                    clock.clone(),
                    state.clone(),
                    loader.clone(),
                ],
                &[&signer],
            )
        }
        _ => Err(ProgramError::InvalidInstructionData),
    }
}
