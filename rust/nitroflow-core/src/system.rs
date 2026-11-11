//! `ping`, `system_info`, `processes`, `kill_process`.
//!
//! All numbers come from `sysinfo` (which reads the real OS counters) or from the
//! Windows API. Anything the OS will not tell us is `null`, never a guess.

use std::time::Duration;

use serde_json::{json, Map, Value};
use sysinfo::{
    CpuRefreshKind, MemoryRefreshKind, ProcessRefreshKind, ProcessesToUpdate, RefreshKind, System,
    UpdateKind, MINIMUM_CPU_UPDATE_INTERVAL,
};

use crate::params;
use crate::protocol::{CoreError, CoreResult};
use crate::util::round2;

/// CPU usage is a delta between two samples; sampling faster than this yields 0.
fn sample_delay() -> Duration {
    MINIMUM_CPU_UPDATE_INTERVAL.max(Duration::from_millis(250))
}

pub fn ping() -> CoreResult {
    Ok(json!({
        "version": env!("CARGO_PKG_VERSION"),
        "platform": std::env::consts::OS,
    }))
}

pub fn system_info() -> CoreResult {
    let mut sys = System::new_with_specifics(
        RefreshKind::nothing()
            .with_cpu(CpuRefreshKind::nothing().with_usage())
            .with_memory(MemoryRefreshKind::nothing().with_ram()),
    )
    .map_err(|err| CoreError::internal(format!("could not initialise system info: {err}")))?;

    // First sample primes the counters, second one produces the real usage.
    std::thread::sleep(sample_delay());
    sys.refresh_cpu_usage();

    let cpus = sys.cpus();
    let model = cpus
        .first()
        .map(|cpu| cpu.brand().trim())
        .filter(|brand| !brand.is_empty())
        .map(str::to_string);

    Ok(json!({
        "cpu": {
            "model": model,
            // Physical cores may be unavailable on some platforms: null, not a guess.
            "cores": System::physical_core_count().ok(),
            "threads": cpus.len(),
            "usagePercent": round2(f64::from(sys.global_cpu_usage())),
        },
        "memory": {
            "totalBytes": sys.total_memory(),
            "usedBytes": sys.used_memory(),
            "availableBytes": sys.available_memory(),
        },
        "os": os_info(),
        "uptimeSeconds": System::uptime().ok(),
    }))
}

/// Windows keeps the marketing name in the registry. `ProductName` still says
/// "Windows 10" on Windows 11 builds, so the caption is corrected from the build
/// number (>= 22000 is Windows 11) — a documented registry quirk, not a guess.
#[cfg(windows)]
fn os_info() -> Value {
    use winreg::enums::RegType;
    use winreg::{RegKey, HKLM};

    fn read_text(key: &RegKey, name: &str) -> Option<String> {
        let raw = key.get_raw_value(name).ok()?;
        match raw.vtype {
            RegType::REG_SZ | RegType::REG_EXPAND_SZ => {
                let units: Vec<u16> = raw
                    .bytes
                    .chunks_exact(2)
                    .map(|pair| u16::from_le_bytes([pair[0], pair[1]]))
                    .take_while(|unit| *unit != 0)
                    .collect();
                String::from_utf16(&units)
                    .ok()
                    .filter(|text| !text.is_empty())
            }
            RegType::REG_DWORD if raw.bytes.len() >= 4 => {
                let number =
                    u32::from_le_bytes([raw.bytes[0], raw.bytes[1], raw.bytes[2], raw.bytes[3]]);
                Some(number.to_string())
            }
            _ => None,
        }
    }

    let key = HKLM
        .open_subkey("SOFTWARE\\Microsoft\\Windows NT\\CurrentVersion")
        .ok();
    let read = |name: &str| key.as_ref().and_then(|key| read_text(key, name));

    let build_number = read("CurrentBuildNumber").or_else(|| read("CurrentBuild"));
    let build = match (build_number.as_deref(), read("UBR")) {
        (Some(build), Some(ubr)) => Some(format!("{build}.{ubr}")),
        (Some(build), None) => Some(build.to_string()),
        (None, _) => None,
    };

    let mut caption = read("ProductName");
    if let (Some(text), Some(build)) = (caption.as_deref(), build_number.as_deref()) {
        if build.parse::<u32>().is_ok_and(|number| number >= 22000) {
            caption = Some(text.replacen("Windows 10", "Windows 11", 1));
        }
    }

    let version = read("DisplayVersion")
        .or_else(|| read("ReleaseId"))
        .or_else(|| read("CurrentVersion"));

    json!({ "caption": caption, "version": version, "build": build })
}

#[cfg(not(windows))]
fn os_info() -> Value {
    json!({
        "caption": System::long_os_version().ok().or_else(|| System::name().ok()),
        "version": System::os_version().ok(),
        "build": System::kernel_version().ok(),
    })
}

pub fn processes() -> CoreResult {
    let mut sys = System::new()
        .map_err(|err| CoreError::internal(format!("could not initialise process list: {err}")))?;

    let kind = ProcessRefreshKind::nothing()
        .with_cpu()
        .with_memory()
        .with_exe(UpdateKind::OnlyIfNotSet);

    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, kind);
    std::thread::sleep(sample_delay());
    sys.refresh_processes_specifics(ProcessesToUpdate::All, true, kind);

    let mut rows: Vec<Value> = sys
        .processes()
        .values()
        .map(|process| {
            json!({
                "pid": process.pid().as_u32(),
                "name": process.name().to_string_lossy(),
                // sysinfo normalises this against total machine capacity, i.e.
                // the same convention Task Manager uses (0..100).
                "cpuPercent": round2(f64::from(process.cpu_usage())),
                "memoryBytes": process.memory(),
                // null when the executable path is not readable (protected processes).
                "path": process.exe().map(|path| path.to_string_lossy().into_owned()),
            })
        })
        .collect();

    rows.sort_by_key(|row| row["pid"].as_u64().unwrap_or(0));
    Ok(Value::Array(rows))
}

pub fn kill_process(params: &Map<String, Value>) -> CoreResult {
    let raw = params::required_u64(params, "pid")?;
    let pid = u32::try_from(raw).map_err(|_| CoreError::invalid_params("`pid` is out of range"))?;

    // Hard guards: never terminate the idle process or ourselves.
    if pid == 0 {
        return Err(CoreError::invalid_params(
            "pid 0 is the System Idle Process and can never be terminated",
        ));
    }
    if pid == std::process::id() {
        return Err(CoreError::invalid_params(
            "refusing to terminate nitroflow-core itself",
        ));
    }

    let killed = terminate(pid);
    if !killed {
        eprintln!("[nitroflow-core] kill_process({pid}) did not terminate the process");
    }
    Ok(json!({ "killed": killed }))
}

/// Windows: `OpenProcess` + `TerminateProcess` directly (no `taskkill` shell-out),
/// then a bounded wait so the caller can rely on the process being gone.
#[cfg(windows)]
fn terminate(pid: u32) -> bool {
    crate::winapi::terminate_process(pid)
}

#[cfg(not(windows))]
fn terminate(pid: u32) -> bool {
    use sysinfo::Pid;

    let Ok(mut sys) = System::new() else {
        return false;
    };
    let pids = [Pid::from_u32(pid)];
    sys.refresh_processes_specifics(
        ProcessesToUpdate::Some(&pids),
        false,
        ProcessRefreshKind::nothing(),
    );
    sys.process(Pid::from_u32(pid))
        .is_some_and(|process| process.kill())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ping_reports_crate_version_and_os() {
        let value = ping().unwrap();
        assert_eq!(value["version"], json!(env!("CARGO_PKG_VERSION")));
        assert_eq!(value["platform"], json!(std::env::consts::OS));
    }

    #[test]
    fn system_info_has_real_memory_and_cpu_shape() {
        let value = system_info().unwrap();
        assert!(value["memory"]["totalBytes"].as_u64().unwrap() > 0);
        assert!(value["memory"]["availableBytes"].as_u64().unwrap() > 0);
        assert!(value["cpu"]["threads"].as_u64().unwrap() >= 1);
        let usage = value["cpu"]["usagePercent"].as_f64().unwrap();
        assert!((0.0..=100.0).contains(&usage));
        assert!(value["uptimeSeconds"].as_u64().unwrap() > 0);
    }

    #[test]
    fn processes_include_this_process_with_a_real_pid() {
        let value = processes().unwrap();
        let rows = value.as_array().unwrap();
        let own = std::process::id();
        let mine = rows
            .iter()
            .find(|row| row["pid"].as_u64() == Some(u64::from(own)))
            .expect("own process must be listed");
        assert!(mine["name"].as_str().unwrap().contains("nitroflow"));
        assert!(mine["memoryBytes"].as_u64().unwrap() > 0);
        assert!(mine["cpuPercent"].as_f64().unwrap() >= 0.0);
    }

    #[test]
    fn kill_process_rejects_pid_zero_and_self() {
        let mut params = Map::new();
        params.insert("pid".into(), json!(0));
        assert_eq!(
            kill_process(&params).unwrap_err().code,
            crate::protocol::codes::INVALID_PARAMS
        );

        params.insert("pid".into(), json!(std::process::id()));
        assert_eq!(
            kill_process(&params).unwrap_err().code,
            crate::protocol::codes::INVALID_PARAMS
        );

        params.insert("pid".into(), json!(-1));
        assert_eq!(
            kill_process(&params).unwrap_err().code,
            crate::protocol::codes::INVALID_PARAMS
        );
    }

    /// Killing a real process is covered by `tests/processes.rs`, which spawns its
    /// own child. Unit tests must never touch a system process.
    #[test]
    fn kill_process_reports_false_for_a_pid_that_does_not_exist() {
        let mut params = Map::new();
        // 0x7FFFFFFF is far above any live pid on Windows/Linux.
        params.insert("pid".into(), json!(2_147_483_646u32));
        let value = kill_process(&params).unwrap();
        assert_eq!(value["killed"], json!(false));
    }
}
