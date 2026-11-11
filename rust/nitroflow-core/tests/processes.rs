//! Process listing and termination.
//!
//! Safety: the only process these tests ever kill is a child they spawn
//! themselves (another `nitroflow-core` instance blocked on stdin). No system
//! process is touched, and `purge_standby` is never invoked from the suite.

mod common;

use std::process::{Command, Stdio};

use common::Session;
use serde_json::json;

/// Spawn a child that is guaranteed to be ours and stays alive until we kill it.
fn spawn_victim() -> std::process::Child {
    Command::new(env!("CARGO_BIN_EXE_nitroflow-core"))
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .expect("could not spawn the victim child")
}

#[test]
fn processes_lists_the_core_with_real_metrics() {
    let mut session = Session::start();
    let own_pid = session.pid();
    let rows = session.call("processes", json!({}));
    let rows = rows.as_array().expect("processes must return an array");
    assert!(rows.len() > 1, "a real machine has more than one process");

    let mine = rows
        .iter()
        .find(|row| row["pid"] == json!(own_pid))
        .expect("the core must list itself");

    assert!(mine["name"]
        .as_str()
        .unwrap()
        .to_ascii_lowercase()
        .contains("nitroflow-core"));
    assert!(mine["memoryBytes"].as_u64().unwrap() > 0);
    assert!(mine["cpuPercent"].as_f64().unwrap() >= 0.0);
    assert!(mine["path"].as_str().unwrap().contains("nitroflow-core"));

    for row in rows {
        assert!(row["pid"].as_u64().is_some());
        assert!(row["name"].is_string());
        assert!(row["cpuPercent"].as_f64().unwrap() >= 0.0);
        assert!(row["memoryBytes"].as_u64().is_some());
        // path is either a real string or an honest null.
        assert!(row["path"].is_string() || row["path"].is_null());
    }
}

#[test]
fn kill_process_terminates_our_own_child() {
    let mut victim = spawn_victim();
    let victim_pid = victim.id();

    let mut session = Session::start();
    let response = session.request("kill_process", json!({"pid": victim_pid}));
    assert_eq!(response["ok"], json!(true), "{response}");
    assert_eq!(response["result"]["killed"], json!(true));

    let status = victim.wait().expect("could not reap the victim");
    assert!(!status.success(), "a terminated process exits non-zero");

    // The pid must be gone from a fresh listing.
    let rows = session.call("processes", json!({}));
    assert!(
        !rows
            .as_array()
            .unwrap()
            .iter()
            .any(|row| row["pid"] == json!(victim_pid)),
        "killed process is still listed"
    );
}

#[test]
fn kill_process_refuses_pid_zero_and_itself() {
    let mut session = Session::start();
    let own_pid = session.pid();

    for pid in [json!(0), json!(own_pid)] {
        let response = session.request("kill_process", json!({"pid": pid}));
        assert_eq!(response["ok"], json!(false), "{response}");
        assert_eq!(response["error"]["code"], json!("invalid_params"));
    }

    // The core is still alive and answering.
    assert_eq!(
        session.call("ping", json!({}))["platform"],
        json!(std::env::consts::OS)
    );
}

#[test]
fn kill_process_validates_the_pid_parameter() {
    let mut session = Session::start();
    for params in [
        json!({}),
        json!({"pid": "123"}),
        json!({"pid": -5}),
        json!({"pid": null}),
    ] {
        let response = session.request("kill_process", params.clone());
        assert_eq!(response["ok"], json!(false), "{params}");
        assert_eq!(response["error"]["code"], json!("invalid_params"));
    }
}

#[test]
fn kill_process_reports_false_for_an_unused_pid() {
    let mut session = Session::start();
    let result = session.call("kill_process", json!({"pid": 2_147_483_646u32}));
    assert_eq!(result["killed"], json!(false));
}
