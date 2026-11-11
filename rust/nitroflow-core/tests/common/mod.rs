//! Shared helper: drive the real `nitroflow-core` binary over stdin/stdout.
#![allow(dead_code)] // each integration test crate uses a subset of these helpers

use std::io::{BufRead, BufReader, Write};
use std::process::{Child, ChildStdin, Command, Stdio};
use std::sync::mpsc;
use std::time::Duration;

use serde_json::{json, Value};

/// Generous: `cleanup_scan` walks real directory trees and `network_probe` may
/// spend its full 3s budget per host.
const RESPONSE_TIMEOUT: Duration = Duration::from_secs(90);

pub struct Session {
    child: Child,
    stdin: Option<ChildStdin>,
    receiver: mpsc::Receiver<String>,
    next_id: u64,
}

impl Session {
    pub fn start() -> Self {
        let mut child = Command::new(env!("CARGO_BIN_EXE_nitroflow-core"))
            .stdin(Stdio::piped())
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .expect("could not spawn nitroflow-core");

        let stdin = child.stdin.take().expect("stdin was piped");
        let stdout = child.stdout.take().expect("stdout was piped");
        let stderr = child.stderr.take().expect("stderr was piped");

        let (sender, receiver) = mpsc::channel();
        std::thread::spawn(move || {
            for line in BufReader::new(stdout).lines() {
                match line {
                    Ok(line) => {
                        if sender.send(line).is_err() {
                            break;
                        }
                    }
                    Err(_) => break,
                }
            }
        });

        // Drain stderr so the pipe can never fill up, and surface it in test logs.
        std::thread::spawn(move || {
            for line in BufReader::new(stderr).lines().map_while(Result::ok) {
                eprintln!("[core] {line}");
            }
        });

        Self {
            child,
            stdin: Some(stdin),
            receiver,
            next_id: 0,
        }
    }

    pub fn pid(&self) -> u32 {
        self.child.id()
    }

    pub fn send_line(&mut self, line: &str) {
        let stdin = self.stdin.as_mut().expect("session is still open");
        writeln!(stdin, "{line}").expect("could not write to core stdin");
        stdin.flush().expect("could not flush core stdin");
    }

    /// Read the next stdout line and assert it is a well-formed response object.
    pub fn next_response(&mut self) -> Value {
        let line = self
            .receiver
            .recv_timeout(RESPONSE_TIMEOUT)
            .expect("core did not answer in time");
        let value: Value = serde_json::from_str(&line)
            .unwrap_or_else(|err| panic!("stdout line is not JSON ({err}): {line}"));
        assert!(value.is_object(), "response must be an object: {line}");
        assert!(
            value.get("id").is_some(),
            "response must carry an id: {line}"
        );
        assert!(value["ok"].is_boolean(), "response must carry ok: {line}");
        value
    }

    /// Send a request with a fresh numeric id and return the response.
    pub fn request(&mut self, method: &str, params: Value) -> Value {
        self.next_id += 1;
        let id = self.next_id;
        self.send_line(&json!({"id": id, "method": method, "params": params}).to_string());
        let response = self.next_response();
        assert_eq!(response["id"], json!(id), "id must be echoed");
        response
    }

    /// Send a request and assert success, returning `result`.
    pub fn call(&mut self, method: &str, params: Value) -> Value {
        let response = self.request(method, params);
        assert_eq!(response["ok"], json!(true), "{method} failed: {response}");
        response["result"].clone()
    }

    /// Close stdin and assert the core exits cleanly on EOF.
    pub fn close_and_expect_clean_exit(mut self) {
        drop(self.stdin.take());
        let status = self
            .child
            .wait()
            .expect("could not wait for the core process");
        assert!(status.success(), "core must exit 0 on EOF, got {status:?}");
        // stdout must be closed too (no trailing junk after the last response).
        assert!(
            self.receiver.recv_timeout(Duration::from_secs(2)).is_err(),
            "core wrote to stdout after EOF"
        );
    }
}

impl Drop for Session {
    fn drop(&mut self) {
        // Closing stdin makes the core exit on its own; kill only if it lingers.
        drop(self.stdin.take());
        for _ in 0..50 {
            match self.child.try_wait() {
                Ok(Some(_)) => return,
                Ok(None) => std::thread::sleep(Duration::from_millis(100)),
                Err(_) => return,
            }
        }
        let _ = self.child.kill();
        let _ = self.child.wait();
    }
}

/// A unique scratch directory under the OS temp dir, removed on drop.
pub struct ScratchDir {
    pub path: std::path::PathBuf,
}

impl ScratchDir {
    pub fn new(tag: &str) -> Self {
        let unique = format!(
            "nitroflow-it-{}-{}-{tag}",
            std::process::id(),
            std::time::SystemTime::now()
                .duration_since(std::time::UNIX_EPOCH)
                .unwrap()
                .as_nanos()
        );
        let path = std::env::temp_dir().join(unique);
        std::fs::create_dir_all(&path).expect("could not create scratch dir");
        Self { path }
    }

    pub fn path_str(&self) -> &str {
        self.path.to_str().expect("scratch path is valid UTF-8")
    }
}

impl Drop for ScratchDir {
    fn drop(&mut self) {
        let _ = std::fs::remove_dir_all(&self.path);
    }
}
