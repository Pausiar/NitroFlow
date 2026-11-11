//! `nitroflow-core` sidecar entry point.
//!
//! Reads JSON requests line by line from stdin, writes one JSON response line per
//! request to stdout, and logs diagnostics to stderr only. EOF on stdin (the
//! Electron parent closed the pipe) exits cleanly with status 0.

use std::io::{self, BufRead, Write};

use nitroflow_core::protocol;

fn main() {
    let stdin = io::stdin();
    let stdout = io::stdout();
    let mut out = io::BufWriter::new(stdout.lock());

    eprintln!(
        "[nitroflow-core] v{} ready (pid {}, {})",
        env!("CARGO_PKG_VERSION"),
        std::process::id(),
        std::env::consts::OS
    );

    for line in stdin.lock().lines() {
        let line = match line {
            Ok(line) => line,
            Err(err) => {
                eprintln!("[nitroflow-core] stdin read error: {err}");
                break;
            }
        };

        let Some(response) = protocol::handle_line(&line) else {
            continue;
        };

        let text = response.to_line();
        if let Err(err) = writeln!(out, "{text}").and_then(|()| out.flush()) {
            // The parent went away (broken pipe): nothing useful left to do.
            eprintln!("[nitroflow-core] stdout write error: {err}");
            break;
        }
    }

    eprintln!("[nitroflow-core] stdin closed, exiting");
}
