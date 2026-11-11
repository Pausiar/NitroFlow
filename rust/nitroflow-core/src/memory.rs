//! `memory_info` and `purge_standby` (Windows only).
//!
//! Standby / modified page counts come from
//! `NtQuerySystemInformation(SystemMemoryListInformation)`; the commit charge from
//! `GetPerformanceInfo`. When the OS refuses a value we return `null` — never an
//! estimate.

use serde_json::json;

#[cfg(not(windows))]
use crate::protocol::CoreError;
use crate::protocol::CoreResult;

#[cfg(windows)]
pub fn memory_info() -> CoreResult {
    use crate::winapi;

    let (total, available) = winapi::physical_memory()?;
    let page = winapi::page_size();
    let list = match winapi::memory_list() {
        Some(list) if winapi::memory_list_is_plausible(&list, available) => Some(list),
        Some(_) => {
            eprintln!("[nitroflow-core] memory list failed the available-memory cross-check; reporting null");
            None
        }
        None => None,
    };

    Ok(json!({
        "totalBytes": total,
        "availableBytes": available,
        "standbyBytes": list.map(|list| list.standby_pages.saturating_mul(page)),
        "modifiedBytes": list.map(|list| list.modified_pages.saturating_mul(page)),
        "commitBytes": winapi::commit_bytes(),
    }))
}

#[cfg(not(windows))]
pub fn memory_info() -> CoreResult {
    Err(CoreError::unsupported("memory_info"))
}

/// Purge the standby list via
/// `NtSetSystemInformation(SystemMemoryListInformation, MemoryPurgeStandbyList)`.
///
/// This is a real system mutation, so it is only ever executed when a caller asks
/// for it explicitly — never from `memory_info`, and never from the test suite.
/// Without `SeProfileSingleProcessPrivilege` it fails with code `privilege`.
#[cfg(windows)]
pub fn purge_standby() -> CoreResult {
    use crate::winapi;

    let before = winapi::standby_bytes();
    winapi::enable_privilege(winapi::SE_PROFILE_SINGLE_PROCESS_PRIVILEGE)?;
    winapi::purge_standby_list()?;
    let after = winapi::standby_bytes();

    Ok(json!({
        "purged": true,
        "beforeBytes": before,
        "afterBytes": after,
    }))
}

#[cfg(not(windows))]
pub fn purge_standby() -> CoreResult {
    Err(CoreError::unsupported("purge_standby"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[cfg(windows)]
    fn memory_info_reports_real_or_null_values() {
        let value = memory_info().unwrap();
        let total = value["totalBytes"].as_u64().unwrap();
        let available = value["availableBytes"].as_u64().unwrap();
        assert!(total > 0);
        assert!(available <= total);

        for key in ["standbyBytes", "modifiedBytes", "commitBytes"] {
            let field = &value[key];
            assert!(
                field.is_null() || field.as_u64().is_some(),
                "{key} must be null or a number"
            );
            if let Some(bytes) = field.as_u64() {
                assert!(
                    bytes <= total * 4,
                    "{key} = {bytes} is implausible next to {total}"
                );
            }
        }
    }

    #[test]
    #[cfg(not(windows))]
    fn windows_only_methods_are_unsupported_elsewhere() {
        assert_eq!(
            memory_info().unwrap_err().code,
            crate::protocol::codes::UNSUPPORTED
        );
        assert_eq!(
            purge_standby().unwrap_err().code,
            crate::protocol::codes::UNSUPPORTED
        );
    }
}
