//! End-to-end protocol tests against the real binary: framing, ids, errors, EOF.

mod common;

use common::Session;
use serde_json::{json, Value};

#[test]
fn ping_answers_with_version_and_platform() {
    let mut session = Session::start();
    let result = session.call("ping", json!({}));
    assert!(!result["version"].as_str().unwrap().is_empty());
    assert_eq!(result["platform"], json!(std::env::consts::OS));
}

#[test]
fn ids_are_echoed_for_numbers_strings_and_null() {
    let mut session = Session::start();
    for id in [json!(42), json!("request-abc"), json!(null), json!(-7)] {
        session.send_line(&json!({"id": id, "method": "ping", "params": {}}).to_string());
        let response = session.next_response();
        assert_eq!(response["id"], id);
        assert_eq!(response["ok"], json!(true));
    }
}

#[test]
fn malformed_json_yields_null_id_and_parse_error() {
    let mut session = Session::start();
    for bad in ["{", "not json at all", "{\"id\":1,\"method\":}", "[1,2,"] {
        session.send_line(bad);
        let response = session.next_response();
        assert_eq!(response["id"], Value::Null, "input: {bad}");
        assert_eq!(response["ok"], json!(false));
        assert_eq!(response["error"]["code"], json!("parse_error"));
        assert!(!response["error"]["message"].as_str().unwrap().is_empty());
        assert!(response.get("result").is_none());
    }
    // The session must still be usable afterwards.
    assert_eq!(
        session.call("ping", json!({}))["platform"],
        json!(std::env::consts::OS)
    );
}

#[test]
fn non_object_and_methodless_requests_are_invalid_request() {
    let mut session = Session::start();
    for bad in ["[1,2,3]", "\"a string\"", "42", "null", "{\"id\":5}"] {
        session.send_line(bad);
        let response = session.next_response();
        assert_eq!(response["ok"], json!(false), "input: {bad}");
        assert_eq!(response["error"]["code"], json!("invalid_request"));
    }
}

#[test]
fn unknown_method_and_bad_params_keep_the_request_id() {
    let mut session = Session::start();
    session.send_line(r#"{"id":"x1","method":"does_not_exist","params":{}}"#);
    let response = session.next_response();
    assert_eq!(response["id"], json!("x1"));
    assert_eq!(response["error"]["code"], json!("unknown_method"));

    session.send_line(r#"{"id":"x2","method":"ping","params":[]}"#);
    let response = session.next_response();
    assert_eq!(response["id"], json!("x2"));
    assert_eq!(response["error"]["code"], json!("invalid_params"));
}

#[test]
fn blank_lines_are_ignored_without_a_response() {
    let mut session = Session::start();
    session.send_line("");
    session.send_line("   ");
    session.send_line(&json!({"id":1,"method":"ping"}).to_string());
    let response = session.next_response();
    assert_eq!(
        response["id"],
        json!(1),
        "blank lines must not produce responses"
    );
}

#[test]
fn many_requests_are_answered_in_order() {
    let mut session = Session::start();
    for index in 0..25 {
        session.send_line(&json!({"id": index, "method": "ping"}).to_string());
    }
    for index in 0..25 {
        let response = session.next_response();
        assert_eq!(response["id"], json!(index));
        assert_eq!(response["ok"], json!(true));
    }
}

#[test]
fn eof_on_stdin_exits_cleanly() {
    let mut session = Session::start();
    session.call("ping", json!({}));
    session.close_and_expect_clean_exit();
}

#[test]
fn stdout_contains_only_json_lines() {
    // Every line the core ever writes must parse as a response object; the
    // helper asserts this, and stderr carries the diagnostics instead.
    let mut session = Session::start();
    session.send_line("this is not json");
    let _ = session.next_response();
    session.call("ping", json!({}));
    session.send_line(r#"{"id":9,"method":"kill_process","params":{}}"#);
    let response = session.next_response();
    assert_eq!(response["error"]["code"], json!("invalid_params"));
}
