pub mod commands;
mod client;
pub mod models;
pub mod runtime;
pub mod store;
pub(crate) mod runs;
#[cfg(test)] mod tests;

pub fn failure(code: &str, message: &str) -> crate::error::AppError {
    crate::error::AppError { code: code.into(), message: message.into(), recoverable: true, details: None }
}
