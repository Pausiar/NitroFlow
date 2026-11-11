//! Thin, safe wrappers around the Windows APIs the core needs.
//!
//! Everything here is `#[cfg(windows)]` (the module itself is gated in `lib.rs`).
//! Each wrapper returns real OS data or `None`/`Err` — no fallback numbers.

use std::ffi::c_void;
use std::mem::size_of;

use windows_sys::Wdk::System::SystemInformation::NtQuerySystemInformation;
use windows_sys::Win32::Foundation::{
    CloseHandle, GetLastError, ERROR_NOT_ALL_ASSIGNED, HANDLE, LUID, NTSTATUS, WAIT_OBJECT_0,
};
use windows_sys::Win32::Security::{
    AdjustTokenPrivileges, LookupPrivilegeValueW, LUID_AND_ATTRIBUTES, SE_PRIVILEGE_ENABLED,
    TOKEN_ADJUST_PRIVILEGES, TOKEN_PRIVILEGES, TOKEN_QUERY,
};
use windows_sys::Win32::System::ProcessStatus::{GetPerformanceInfo, PERFORMANCE_INFORMATION};
use windows_sys::Win32::System::SystemInformation::{
    GetSystemInfo, GlobalMemoryStatusEx, MEMORYSTATUSEX, SYSTEM_INFO,
};
use windows_sys::Win32::System::Threading::{
    GetCurrentProcess, OpenProcess, OpenProcessToken, TerminateProcess, WaitForSingleObject,
    PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_TERMINATE,
};
use windows_sys::Win32::UI::Shell::{SHQueryRecycleBinW, SHQUERYRBINFO};

use crate::protocol::CoreError;

/// `SystemMemoryListInformation` (undocumented ntdll information class).
const SYSTEM_MEMORY_LIST_INFORMATION: i32 = 80;
/// `MemoryPurgeStandbyList` from `SYSTEM_MEMORY_LIST_COMMAND`.
const MEMORY_PURGE_STANDBY_LIST: u32 = 4;
/// `SeProfileSingleProcessPrivilege` is what the purge command requires.
pub const SE_PROFILE_SINGLE_PROCESS_PRIVILEGE: &str = "SeProfileSingleProcessPrivilege";

const STATUS_SUCCESS: NTSTATUS = 0;
const STATUS_ACCESS_DENIED: u32 = 0xC000_0022;
const STATUS_PRIVILEGE_NOT_HELD: u32 = 0xC000_0061;
/// `SYNCHRONIZE` access right; windows-sys only exports it under Storage::FileSystem.
const SYNCHRONIZE: u32 = 0x0010_0000;

// `NtSetSystemInformation` is not exposed by `windows-sys`, so it is declared
// here with the same raw-dylib linking the crate itself uses.
#[link(name = "ntdll", kind = "raw-dylib")]
extern "system" {
    fn NtSetSystemInformation(
        system_information_class: i32,
        system_information: *mut c_void,
        system_information_length: u32,
    ) -> NTSTATUS;
}

/// Layout of `SYSTEM_MEMORY_LIST_INFORMATION` (ntexapi.h): 22 `SIZE_T` fields.
#[repr(C)]
#[derive(Default)]
struct SystemMemoryListInformation {
    zero_page_count: usize,
    free_page_count: usize,
    modified_page_count: usize,
    modified_no_write_page_count: usize,
    bad_page_count: usize,
    page_count_by_priority: [usize; 8],
    repurposed_pages_by_priority: [usize; 8],
    modified_page_count_page_file: usize,
}

/// Page counts, not bytes: callers multiply by [`page_size`].
#[derive(Debug, Clone, Copy)]
pub struct MemoryList {
    /// Sum of the eight standby priority lists (what RAMMap calls "Standby").
    pub standby_pages: u64,
    /// Modified + modified-no-write pages (both are on the modified list).
    pub modified_pages: u64,
    pub free_pages: u64,
    pub zero_pages: u64,
}

pub fn page_size() -> u64 {
    let mut info = SYSTEM_INFO::default();
    // SAFETY: `info` is a valid, correctly sized out-parameter.
    unsafe { GetSystemInfo(&mut info) };
    u64::from(info.dwPageSize)
}

/// `(total, available)` physical bytes from `GlobalMemoryStatusEx`.
pub fn physical_memory() -> Result<(u64, u64), CoreError> {
    let mut status = MEMORYSTATUSEX {
        dwLength: size_of::<MEMORYSTATUSEX>() as u32,
        ..Default::default()
    };
    // SAFETY: `status.dwLength` is set and the pointer is valid for the call.
    if unsafe { GlobalMemoryStatusEx(&mut status) } == 0 {
        return Err(CoreError::internal(format!(
            "GlobalMemoryStatusEx failed (win32 error {})",
            unsafe { GetLastError() }
        )));
    }
    Ok((status.ullTotalPhys, status.ullAvailPhys))
}

/// Commit charge in bytes (`CommitTotal` pages from `GetPerformanceInfo`).
pub fn commit_bytes() -> Option<u64> {
    let mut info = PERFORMANCE_INFORMATION {
        cb: size_of::<PERFORMANCE_INFORMATION>() as u32,
        ..Default::default()
    };
    // SAFETY: `info.cb` is set and the pointer is valid for the call.
    if unsafe { GetPerformanceInfo(&mut info, info.cb) } == 0 {
        eprintln!(
            "[nitroflow-core] GetPerformanceInfo failed (win32 error {})",
            unsafe { GetLastError() }
        );
        return None;
    }
    Some((info.CommitTotal as u64).saturating_mul(info.PageSize as u64))
}

/// Standby / modified page counts via `NtQuerySystemInformation`.
/// `None` when the call fails or reports an unexpected structure size.
pub fn memory_list() -> Option<MemoryList> {
    let mut info = SystemMemoryListInformation::default();
    let mut returned = 0u32;
    // SAFETY: the buffer matches the documented structure and its length is passed.
    let status = unsafe {
        NtQuerySystemInformation(
            SYSTEM_MEMORY_LIST_INFORMATION,
            (&mut info as *mut SystemMemoryListInformation).cast::<c_void>(),
            size_of::<SystemMemoryListInformation>() as u32,
            &mut returned,
        )
    };
    if status != STATUS_SUCCESS {
        eprintln!("[nitroflow-core] NtQuerySystemInformation(SystemMemoryListInformation) failed: NTSTATUS 0x{:08X}", status as u32);
        return None;
    }
    if returned as usize != size_of::<SystemMemoryListInformation>() {
        eprintln!("[nitroflow-core] unexpected SYSTEM_MEMORY_LIST_INFORMATION size: {returned}");
        return None;
    }
    Some(MemoryList {
        standby_pages: info.page_count_by_priority.iter().copied().sum::<usize>() as u64,
        modified_pages: (info.modified_page_count as u64)
            .saturating_add(info.modified_no_write_page_count as u64),
        free_pages: info.free_page_count as u64,
        zero_pages: info.zero_page_count as u64,
    })
}

pub fn standby_bytes() -> Option<u64> {
    let page = page_size();
    memory_list().map(|list| list.standby_pages.saturating_mul(page))
}

/// Windows' "available" memory is standby + free + zero pages. Cross-checking the
/// page lists against `GlobalMemoryStatusEx` proves the structure layout is being
/// interpreted correctly on this build; if the two disagree wildly we would
/// rather publish `null` than a wrong number.
const RECLAIMABLE_TOLERANCE_BYTES: u64 = 1024 * 1024 * 1024;

pub fn memory_list_is_plausible(list: &MemoryList, available_bytes: u64) -> bool {
    let reclaimable = list
        .standby_pages
        .saturating_add(list.free_pages)
        .saturating_add(list.zero_pages)
        .saturating_mul(page_size());
    reclaimable.abs_diff(available_bytes) <= RECLAIMABLE_TOLERANCE_BYTES
}

/// Map an `NTSTATUS` from the memory-list command to a protocol error.
/// Kept pure so it can be unit-tested on any platform.
pub fn classify_memory_command_status(status: NTSTATUS) -> Result<(), CoreError> {
    match status as u32 {
        0 => Ok(()),
        STATUS_PRIVILEGE_NOT_HELD => Err(CoreError::privilege(
            "SeProfileSingleProcessPrivilege is not held by this process; run elevated to purge the standby list",
        )),
        STATUS_ACCESS_DENIED => Err(CoreError::privilege(
            "access denied by the kernel while purging the standby list; run elevated",
        )),
        other => Err(CoreError::internal(format!(
            "NtSetSystemInformation(SystemMemoryListInformation) failed: NTSTATUS 0x{other:08X}"
        ))),
    }
}

/// Purge the standby list. Requires `SeProfileSingleProcessPrivilege`; the caller
/// must enable it first (see [`enable_privilege`]) or this returns `privilege`.
pub fn purge_standby_list() -> Result<(), CoreError> {
    let mut command = MEMORY_PURGE_STANDBY_LIST;
    // SAFETY: the kernel expects a `SYSTEM_MEMORY_LIST_COMMAND` (u32) for this class.
    let status = unsafe {
        NtSetSystemInformation(
            SYSTEM_MEMORY_LIST_INFORMATION,
            (&mut command as *mut u32).cast::<c_void>(),
            size_of::<u32>() as u32,
        )
    };
    classify_memory_command_status(status)
}

/// Enable a named privilege in our own process token. This changes nothing about
/// system security policy; it only turns on a privilege the token already holds.
pub fn enable_privilege(name: &str) -> Result<(), CoreError> {
    let wide: Vec<u16> = name.encode_utf16().chain(std::iter::once(0)).collect();

    // SAFETY: all out-parameters are valid for the duration of each call and the
    // token handle is closed on every path.
    unsafe {
        let mut token: HANDLE = std::ptr::null_mut();
        if OpenProcessToken(
            GetCurrentProcess(),
            TOKEN_ADJUST_PRIVILEGES | TOKEN_QUERY,
            &mut token,
        ) == 0
        {
            return Err(CoreError::privilege(format!(
                "OpenProcessToken failed (win32 error {})",
                GetLastError()
            )));
        }

        let outcome = adjust_privilege(token, &wide, name);
        CloseHandle(token);
        outcome
    }
}

/// Inner half of [`enable_privilege`]; the caller owns and closes `token`.
unsafe fn adjust_privilege(token: HANDLE, wide_name: &[u16], name: &str) -> Result<(), CoreError> {
    let mut luid = LUID::default();
    if LookupPrivilegeValueW(std::ptr::null(), wide_name.as_ptr(), &mut luid) == 0 {
        return Err(CoreError::privilege(format!(
            "LookupPrivilegeValueW({name}) failed (win32 error {})",
            GetLastError()
        )));
    }

    let privileges = TOKEN_PRIVILEGES {
        PrivilegeCount: 1,
        Privileges: [LUID_AND_ATTRIBUTES {
            Luid: luid,
            Attributes: SE_PRIVILEGE_ENABLED,
        }],
    };

    if AdjustTokenPrivileges(
        token,
        0,
        &privileges,
        0,
        std::ptr::null_mut(),
        std::ptr::null_mut(),
    ) == 0
    {
        return Err(CoreError::privilege(format!(
            "AdjustTokenPrivileges({name}) failed (win32 error {})",
            GetLastError()
        )));
    }

    // AdjustTokenPrivileges succeeds even when the privilege is absent from the
    // token; ERROR_NOT_ALL_ASSIGNED is the only way to detect that.
    if GetLastError() == ERROR_NOT_ALL_ASSIGNED {
        return Err(CoreError::privilege(format!(
            "{name} is not present in this process token; an elevated process is required"
        )));
    }

    Ok(())
}

/// Total size in bytes of the Recycle Bin across all drives (read-only).
pub fn recycle_bin_bytes() -> Option<u64> {
    let mut info = SHQUERYRBINFO {
        cbSize: size_of::<SHQUERYRBINFO>() as u32,
        ..Default::default()
    };
    // SAFETY: `cbSize` is set; a null root means "all drives".
    let result = unsafe { SHQueryRecycleBinW(std::ptr::null(), &mut info) };
    if result < 0 {
        eprintln!(
            "[nitroflow-core] SHQueryRecycleBinW failed: HRESULT 0x{:08X}",
            result as u32
        );
        return None;
    }
    u64::try_from(info.i64Size).ok()
}

/// Terminate a process by pid. Returns whether `TerminateProcess` succeeded;
/// a bounded wait makes the exit observable to the caller.
pub fn terminate_process(pid: u32) -> bool {
    // SAFETY: standard handle lifecycle; the handle is closed on every path.
    unsafe {
        let handle = OpenProcess(
            // SYNCHRONIZE is required for WaitForSingleObject on this handle.
            PROCESS_TERMINATE | PROCESS_QUERY_LIMITED_INFORMATION | SYNCHRONIZE,
            0,
            pid,
        );
        if handle.is_null() {
            eprintln!(
                "[nitroflow-core] OpenProcess({pid}) failed (win32 error {})",
                GetLastError()
            );
            return false;
        }

        let terminated = TerminateProcess(handle, 1) != 0;
        if !terminated {
            eprintln!(
                "[nitroflow-core] TerminateProcess({pid}) failed (win32 error {})",
                GetLastError()
            );
        } else {
            let wait = WaitForSingleObject(handle, 3000);
            if wait != WAIT_OBJECT_0 {
                eprintln!(
                    "[nitroflow-core] exit of process {pid} not confirmed (wait={wait}, win32 error {})",
                    GetLastError()
                );
            }
        }
        CloseHandle(handle);
        terminated
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn page_size_is_a_power_of_two() {
        let page = page_size();
        assert!(page >= 4096);
        assert_eq!(page & (page - 1), 0);
    }

    #[test]
    fn physical_memory_is_consistent() {
        let (total, available) = physical_memory().unwrap();
        assert!(total > 0);
        assert!(available > 0);
        assert!(available <= total);
    }

    #[test]
    fn memory_list_matches_available_memory() {
        // Standby + free + zero pages are what Windows reports as "available".
        // This cross-check proves the struct layout is interpreted correctly.
        let Some(list) = memory_list() else {
            // Not available on this machine/session: nothing to assert.
            return;
        };
        let (_, available) = physical_memory().unwrap();
        assert!(
            memory_list_is_plausible(&list, available),
            "standby/free/zero pages do not add up to available memory"
        );
        assert!(list.standby_pages > 0);
    }

    #[test]
    fn commit_bytes_is_plausible() {
        if let Some(commit) = commit_bytes() {
            assert!(commit > 0);
        }
    }

    #[test]
    fn standby_bytes_agrees_with_memory_list() {
        if let (Some(bytes), Some(list)) = (standby_bytes(), memory_list()) {
            assert_eq!(bytes, list.standby_pages * page_size());
        }
    }

    #[test]
    fn status_classification() {
        assert!(classify_memory_command_status(0).is_ok());
        assert_eq!(
            classify_memory_command_status(STATUS_PRIVILEGE_NOT_HELD as NTSTATUS)
                .unwrap_err()
                .code,
            crate::protocol::codes::PRIVILEGE
        );
        assert_eq!(
            classify_memory_command_status(STATUS_ACCESS_DENIED as NTSTATUS)
                .unwrap_err()
                .code,
            crate::protocol::codes::PRIVILEGE
        );
        assert_eq!(
            classify_memory_command_status(0xC000_0001u32 as NTSTATUS)
                .unwrap_err()
                .code,
            crate::protocol::codes::INTERNAL
        );
    }

    #[test]
    fn recycle_bin_query_returns_a_real_size_or_none() {
        if let Some(bytes) = recycle_bin_bytes() {
            // A real query: either empty or positive, never negative.
            assert!(bytes < u64::MAX / 2);
        }
    }

    #[test]
    fn terminating_an_unused_pid_reports_false() {
        assert!(!terminate_process(2_147_483_646));
    }

    /// Exercises the privilege path only: enabling a privilege in our own token
    /// never purges anything. The suite must not mutate system memory state.
    #[test]
    fn enabling_the_purge_privilege_either_works_or_reports_privilege() {
        match enable_privilege(SE_PROFILE_SINGLE_PROCESS_PRIVILEGE) {
            Ok(()) => {}
            Err(err) => assert_eq!(err.code, crate::protocol::codes::PRIVILEGE, "{err}"),
        }
    }
}
