//! `startup_list`: read-only replication of `src/main/services/startup-manager.ts`.
//!
//! Sources and ids are identical to the TypeScript service:
//! * `HKCU\...\CurrentVersion\Run`      -> `hkcu_<value name>`
//! * `HKLM\...\CurrentVersion\Run`      -> `hklm_<value name>`
//! * user Startup folder                -> `startup_<file name>`
//!
//! The enabled flag lives in `Explorer\StartupApproved\{Run,StartupFolder}`: the
//! first byte of the binary value is even when enabled, odd when disabled, and a
//! missing value means enabled. Nothing here writes to the registry.

#[cfg(windows)]
use serde_json::{json, Value};

#[cfg(not(windows))]
use crate::protocol::CoreError;
use crate::protocol::CoreResult;

#[cfg(windows)]
const RUN_SUBKEY: &str = "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Run";
#[cfg(windows)]
const APPROVED_BASE: &str =
    "SOFTWARE\\Microsoft\\Windows\\CurrentVersion\\Explorer\\StartupApproved";

/// First byte even (02/06) = enabled, odd (03/07) = disabled, absent = enabled.
#[cfg(windows)]
fn enabled_from_approved(bytes: &[u8]) -> bool {
    bytes.first().is_none_or(|first| first & 1 == 0)
}

#[cfg(windows)]
fn decode_command(value: &winreg::RegValue) -> Option<String> {
    use winreg::enums::RegType;

    let text = match &value.vtype {
        RegType::REG_SZ | RegType::REG_EXPAND_SZ => {
            let units: Vec<u16> = value
                .bytes
                .chunks_exact(2)
                .map(|pair| u16::from_le_bytes([pair[0], pair[1]]))
                .take_while(|unit| *unit != 0)
                .collect();
            String::from_utf16(&units).ok()?
        }
        other => {
            eprintln!("[nitroflow-core] skipping Run value with unsupported type {other:?}");
            return None;
        }
    };

    if text.is_empty() {
        return None;
    }
    // PowerShell's Get-ItemProperty expands REG_EXPAND_SZ; do the same.
    Some(if matches!(value.vtype, RegType::REG_EXPAND_SZ) {
        crate::paths::expand_env(&text)
    } else {
        text
    })
}

#[cfg(windows)]
fn approved_flag(approved: Option<&winreg::RegKey>, name: &str) -> bool {
    approved
        .and_then(|key| key.get_raw_value(name).ok())
        .is_none_or(|raw| enabled_from_approved(&raw.bytes))
}

#[cfg(windows)]
fn read_run_entries(hive: &winreg::RegKey, location: &str, prefix: &str) -> Vec<Value> {
    let Ok(run) = hive.open_subkey(RUN_SUBKEY) else {
        // A missing Run key simply means no entries from this hive.
        return Vec::new();
    };
    let approved = hive.open_subkey(format!("{APPROVED_BASE}\\Run")).ok();

    let mut rows = Vec::new();
    for entry in run.enum_values() {
        let Ok((name, value)) = entry else { continue };
        // The unnamed default value is not a startup entry.
        if name.is_empty() {
            continue;
        }
        let Some(command) = decode_command(&value) else {
            continue;
        };
        rows.push(json!({
            "id": format!("{prefix}{name}"),
            "name": name,
            "command": command,
            "location": location,
            "enabled": approved_flag(approved.as_ref(), &name),
        }));
    }
    rows
}

#[cfg(windows)]
fn read_startup_folder() -> Vec<Value> {
    let folder = crate::paths::startup_folder();
    let Ok(entries) = std::fs::read_dir(&folder) else {
        return Vec::new();
    };
    let approved = winreg::HKCU
        .open_subkey(format!("{APPROVED_BASE}\\StartupFolder"))
        .ok();

    let mut rows = Vec::new();
    for entry in entries.flatten() {
        let path = entry.path();
        if !path.is_file() {
            continue;
        }
        let Some(file_name) = path.file_name().and_then(|name| name.to_str()) else {
            continue;
        };
        if file_name.eq_ignore_ascii_case("desktop.ini") {
            continue;
        }
        let name = path
            .file_stem()
            .and_then(|stem| stem.to_str())
            .unwrap_or(file_name)
            .to_string();
        rows.push(json!({
            "id": format!("startup_{file_name}"),
            "name": name,
            "command": path.display().to_string(),
            "location": "Startup",
            "enabled": approved_flag(approved.as_ref(), file_name),
        }));
    }
    rows
}

#[cfg(windows)]
pub fn startup_list() -> CoreResult {
    let mut rows = Vec::new();
    rows.extend(read_run_entries(winreg::HKCU, "HKCU", "hkcu_"));
    rows.extend(read_run_entries(winreg::HKLM, "HKLM", "hklm_"));
    rows.extend(read_startup_folder());
    Ok(Value::Array(rows))
}

#[cfg(not(windows))]
pub fn startup_list() -> CoreResult {
    Err(CoreError::unsupported("startup_list"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[cfg(windows)]
    fn approved_flag_decoding_matches_the_powershell_rule() {
        assert!(enabled_from_approved(&[2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
        assert!(enabled_from_approved(&[6, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]));
        assert!(!enabled_from_approved(&[
            3, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
        ]));
        assert!(!enabled_from_approved(&[
            7, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0
        ]));
        // Missing value means enabled.
        assert!(enabled_from_approved(&[]));
    }

    #[test]
    #[cfg(windows)]
    fn startup_entries_have_the_documented_shape() {
        let value = startup_list().unwrap();
        let rows = value.as_array().unwrap();
        let mut ids = std::collections::HashSet::new();
        for row in rows {
            let id = row["id"].as_str().unwrap();
            let location = row["location"].as_str().unwrap();
            assert!(ids.insert(id.to_string()), "duplicate id {id}");
            assert!(row["name"].is_string());
            assert!(row["command"].is_string());
            assert!(row["enabled"].is_boolean());
            match location {
                "HKCU" => assert!(id.starts_with("hkcu_")),
                "HKLM" => assert!(id.starts_with("hklm_")),
                "Startup" => assert!(id.starts_with("startup_")),
                other => panic!("unexpected location {other}"),
            }
        }
    }

    #[test]
    #[cfg(not(windows))]
    fn startup_list_is_unsupported_off_windows() {
        assert_eq!(
            startup_list().unwrap_err().code,
            crate::protocol::codes::UNSUPPORTED
        );
    }
}
