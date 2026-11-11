//! Portable Rust core for NitroFlow.
//!
//! This crate is deliberately **not** a Tauri app and exposes no HTTP server: it
//! is a plain library plus a `nitroflow-core` binary that speaks JSON-lines on
//! stdin/stdout, so Electron can run it as a sidecar today and Tauri can link the
//! same library later.
//!
//! ```no_run
//! let response = nitroflow_core::protocol::handle_line(r#"{"id":1,"method":"ping"}"#);
//! if let Some(response) = response {
//!     println!("{}", response.to_line());
//! }
//! ```
//!
//! Honesty rule enforced throughout: every metric is either measured from the OS
//! or reported as `null` / an error. Nothing is ever simulated.

pub mod dispatch;
pub mod protocol;

mod cleanup;
mod disk;
mod memory;
mod net;
mod params;
mod paths;
mod startup;
mod system;
mod util;

#[cfg(windows)]
mod winapi;

pub use protocol::{handle_line, CoreError, CoreResult, Response};
