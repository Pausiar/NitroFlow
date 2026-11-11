//! End-to-end coverage of the remaining methods against the real binary.
//!
//! `purge_standby` is deliberately NOT exercised here: it mutates system memory
//! state and is only ever run on an explicit request from the operator.

mod common;

use common::{ScratchDir, Session};
use serde_json::json;

#[test]
fn system_info_reports_real_machine_metrics() {
    let mut session = Session::start();
    let info = session.call("system_info", json!({}));

    let cpu = &info["cpu"];
    assert!(cpu["threads"].as_u64().unwrap() >= 1);
    assert!(cpu["model"].is_null() || !cpu["model"].as_str().unwrap().is_empty());
    assert!(cpu["cores"].is_null() || cpu["cores"].as_u64().unwrap() >= 1);
    let usage = cpu["usagePercent"].as_f64().unwrap();
    assert!((0.0..=100.0).contains(&usage), "usage {usage}");

    let memory = &info["memory"];
    let total = memory["totalBytes"].as_u64().unwrap();
    assert!(
        total > 1024 * 1024 * 1024,
        "a real machine has more than 1 GiB"
    );
    assert!(memory["availableBytes"].as_u64().unwrap() <= total);
    assert!(memory["usedBytes"].as_u64().unwrap() <= total);

    assert!(info["os"]["caption"].is_null() || info["os"]["caption"].is_string());
    assert!(info["os"]["version"].is_null() || info["os"]["version"].is_string());
    assert!(info["os"]["build"].is_null() || info["os"]["build"].is_string());
    assert!(info["uptimeSeconds"].as_u64().unwrap() > 0);
}

#[test]
#[cfg(windows)]
fn memory_info_reports_real_values_or_honest_nulls() {
    let mut session = Session::start();
    let info = session.call("memory_info", json!({}));

    let total = info["totalBytes"].as_u64().unwrap();
    let available = info["availableBytes"].as_u64().unwrap();
    assert!(total > 0);
    assert!(available <= total);

    for key in ["standbyBytes", "modifiedBytes", "commitBytes"] {
        let field = &info[key];
        assert!(
            field.is_null() || field.as_u64().is_some(),
            "{key}: {field}"
        );
    }

    // On a normal Windows session the standby list is readable and non-empty.
    if let Some(standby) = info["standbyBytes"].as_u64() {
        assert!(
            standby > 0,
            "standby list should not be empty on a running machine"
        );
        assert!(standby <= total);
    }
    if let Some(commit) = info["commitBytes"].as_u64() {
        assert!(commit > 0);
    }
}

#[test]
#[cfg(not(windows))]
fn windows_only_methods_report_unsupported() {
    let mut session = Session::start();
    for method in [
        "memory_info",
        "purge_standby",
        "startup_list",
        "cleanup_scan",
    ] {
        let response = session.request(method, json!({}));
        assert_eq!(response["ok"], json!(false), "{method}");
        assert_eq!(response["error"]["code"], json!("unsupported"));
    }
}

#[test]
fn network_probe_defaults_to_the_two_cloudflare_endpoints() {
    let mut session = Session::start();
    let rows = session.call("network_probe", json!({}));
    let rows = rows.as_array().unwrap();
    assert_eq!(rows.len(), 2);
    assert_eq!(rows[0]["host"], json!("1.1.1.1"));
    assert_eq!(rows[0]["port"], json!(443));
    assert_eq!(rows[1]["host"], json!("one.one.one.one"));
    assert_eq!(rows[1]["port"], json!(443));

    for row in rows {
        assert!(row["ok"].is_boolean());
        assert!(row["dnsMs"].is_null() || row["dnsMs"].as_f64().unwrap() >= 0.0);
        assert!(row["connectMs"].is_null() || row["connectMs"].as_f64().unwrap() >= 0.0);
        if row["ok"] == json!(true) {
            assert!(row["connectMs"].as_f64().is_some());
            assert!(row.get("error").is_none());
        } else {
            assert!(!row["error"].as_str().unwrap().is_empty());
        }
        // The per-host budget is 3s; allow scheduling slack.
        for key in ["dnsMs", "connectMs"] {
            if let Some(ms) = row[key].as_f64() {
                assert!(ms < 10_000.0, "{key} = {ms} exceeds the host budget");
            }
        }
    }
}

#[test]
fn network_probe_accepts_custom_hosts_and_rejects_bad_ones() {
    let mut session = Session::start();

    // A closed local port: deterministic failure with a real connect timing.
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let port = listener.local_addr().unwrap().port();
    drop(listener);

    let rows = session.call(
        "network_probe",
        json!({"hosts": [{"host": "127.0.0.1", "port": port}]}),
    );
    let row = &rows.as_array().unwrap()[0];
    assert_eq!(row["host"], json!("127.0.0.1"));
    assert_eq!(row["ok"], json!(false));
    assert!(row["error"].as_str().unwrap().contains("connect"));

    let response = session.request(
        "network_probe",
        json!({"hosts": [{"host": "x", "port": 0}]}),
    );
    assert_eq!(response["error"]["code"], json!("invalid_params"));
}

#[test]
fn disk_benchmark_measures_and_leaves_no_file_behind() {
    let scratch = ScratchDir::new("disk");
    let mut session = Session::start();

    let result = session.call(
        "disk_benchmark",
        json!({"path": scratch.path_str(), "sizeMb": 4}),
    );
    assert_eq!(result["sizeMb"], json!(4));
    assert_eq!(result["path"], json!(scratch.path_str()));
    assert!(result["readMBs"].as_f64().unwrap() > 0.0);
    assert!(result["writeMBs"].as_f64().unwrap() > 0.0);

    let leftover: Vec<_> = std::fs::read_dir(&scratch.path)
        .unwrap()
        .flatten()
        .filter(|entry| {
            entry
                .file_name()
                .to_string_lossy()
                .starts_with("nitroflow-bench-")
        })
        .collect();
    assert!(
        leftover.is_empty(),
        "benchmark file was not deleted: {leftover:?}"
    );
}

#[test]
fn disk_benchmark_defaults_to_64_mib_in_temp() {
    let mut session = Session::start();
    let result = session.call("disk_benchmark", json!({}));
    assert_eq!(result["sizeMb"], json!(64));
    assert!(!result["path"].as_str().unwrap().is_empty());
    assert!(result["readMBs"].as_f64().unwrap() > 0.0);
    assert!(result["writeMBs"].as_f64().unwrap() > 0.0);
}

#[test]
fn disk_benchmark_clamps_oversized_requests() {
    let scratch = ScratchDir::new("clamp");
    let mut session = Session::start();
    // 4096 MiB is clamped to the documented 512 MiB maximum; the value actually
    // used is reported back so the caller is never misled.
    let result = session.call(
        "disk_benchmark",
        json!({"path": scratch.path_str(), "sizeMb": 4096}),
    );
    assert_eq!(result["sizeMb"], json!(512));
}

#[test]
fn disk_benchmark_reports_errors_for_bad_paths() {
    let scratch = ScratchDir::new("bad");
    let mut session = Session::start();
    let missing = scratch.path.join("does-not-exist");
    let response = session.request(
        "disk_benchmark",
        json!({"path": missing.to_str().unwrap(), "sizeMb": 1}),
    );
    assert_eq!(response["ok"], json!(false));
    assert_eq!(response["error"]["code"], json!("io"));

    let response = session.request("disk_benchmark", json!({"sizeMb": "big"}));
    assert_eq!(response["error"]["code"], json!("invalid_params"));
}

#[test]
#[cfg(windows)]
fn startup_list_replicates_the_typescript_ids() {
    let mut session = Session::start();
    let rows = session.call("startup_list", json!({}));
    let rows = rows.as_array().unwrap();

    let mut ids = std::collections::HashSet::new();
    for row in rows {
        let id = row["id"].as_str().unwrap();
        assert!(ids.insert(id.to_string()), "duplicate id {id}");
        assert!(row["name"].is_string());
        assert!(row["command"].is_string());
        assert!(row["enabled"].is_boolean());
        match row["location"].as_str().unwrap() {
            "HKCU" => assert!(id.starts_with("hkcu_")),
            "HKLM" => assert!(id.starts_with("hklm_")),
            "Startup" => assert!(id.starts_with("startup_")),
            other => panic!("unexpected location {other}"),
        }
        // Exactly the five contract fields, nothing invented.
        assert_eq!(row.as_object().unwrap().len(), 5);
    }
}

#[test]
#[cfg(windows)]
fn cleanup_scan_replicates_categories_and_never_deletes() {
    let mut session = Session::start();

    // A file we own inside the scanned user-temp category must survive.
    let temp = std::env::temp_dir();
    let probe = temp.join(format!("nitroflow-it-probe-{}.tmp", std::process::id()));
    std::fs::write(&probe, vec![3u8; 4096]).unwrap();

    let rows = session.call("cleanup_scan", json!({}));
    let rows = rows.as_array().unwrap();

    let expected = [
        "temp_windows",
        "temp_user",
        "prefetch",
        "recent",
        "thumbnail_cache",
        "recycle_bin",
        "windows_update",
        "event_logs",
    ];
    assert_eq!(rows.len(), expected.len());
    for (row, id) in rows.iter().zip(expected) {
        assert_eq!(row["id"], json!(id));
        assert!(!row["label"].as_str().unwrap().is_empty());
        assert!(row["bytes"].is_null() || row["bytes"].as_u64().is_some());
        let paths = row["paths"].as_array().unwrap();
        for path in paths {
            let text = path.as_str().unwrap();
            assert!(!text.contains('%'), "unexpanded path {text}");
            assert!(std::path::Path::new(text).is_absolute());
        }
        if id == "recycle_bin" {
            assert!(paths.is_empty());
        } else {
            assert!(!paths.is_empty());
        }
        assert_eq!(row.as_object().unwrap().len(), 4);
    }

    assert!(probe.exists(), "cleanup_scan deleted a file");
    std::fs::remove_file(&probe).unwrap();
}

#[test]
fn every_advertised_method_is_routable() {
    let mut session = Session::start();
    // Methods with side effects or heavy cost are covered by their own tests;
    // here we only check that none of them is reported as unknown.
    for method in ["ping", "system_info", "memory_info", "startup_list"] {
        let response = session.request(method, json!({}));
        let code = response["error"]["code"].as_str().unwrap_or("");
        assert_ne!(code, "unknown_method", "{method} must exist");
    }
}
