use solana_program::{
    account_info::AccountInfo, entrypoint, entrypoint::ProgramResult, program::set_return_data,
    pubkey::Pubkey,
};

entrypoint!(version);

fn version(_: &Pubkey, _: &[AccountInfo], _: &[u8]) -> ProgramResult {
    set_return_data(if cfg!(feature = "v3") { b"v3" } else if cfg!(feature = "v2") { b"v2" } else { b"v1" });
    Ok(())
}
