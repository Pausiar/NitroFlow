//! `cleanup_scan`: read-only replication of `src/main/services/cleanup.ts`.
//!
//! Same category ids, labels and paths, in the same order. Only sizes are
//! measured — this module never deletes anything. Unreadable directories are
//! skipped (like `-ErrorAction SilentlyContinue` in the TypeScript service) and a
//! category whose roots could not be read at all reports `bytes: null`.

#[cfg(windows)]
use serde_json::{json, Value};

#[cfg(not(windows))]
use crate::protocol::CoreError;
use crate::protocol::CoreResult;

#[cfg(windows)]
struct Category {
    id: &'static str,
    label: &'static str,
    paths: &'static [&'static str],
}

/// Mirrors `CLEANUP_CATEGORIES` in cleanup.ts (ids, names and path templates).
#[cfg(windows)]
const CATEGORIES: &[Category] = &[
    Category {
        id: "temp_windows",
        label: "Archivos temporales de Windows",
        paths: &["%WINDIR%\\Temp"],
    },
    Category {
        id: "temp_user",
        label: "Archivos temporales del usuario",
        paths: &["%TEMP%"],
    },
    Category {
        id: "prefetch",
        label: "Archivos Prefetch",
        paths: &["%WINDIR%\\Prefetch"],
    },
    Category {
        id: "recent",
        label: "Lista de archivos recientes",
        paths: &["%APPDATA%\\Microsoft\\Windows\\Recent"],
    },
    Category {
        id: "thumbnail_cache",
        label: "Caché de miniaturas",
        paths: &["%LOCALAPPDATA%\\Microsoft\\Windows\\Explorer"],
    },
    Category {
        id: "recycle_bin",
        label: "Papelera de reciclaje",
        paths: &[],
    },
    Category {
        id: "windows_update",
        label: "Caché de Windows Update",
        paths: &["%WINDIR%\\SoftwareDistribution\\Download"],
    },
    Category {
        id: "event_logs",
        label: "Registros de eventos obsoletos",
        paths: &["%WINDIR%\\Logs"],
    },
];

/// `FILE_ATTRIBUTE_REPARSE_POINT`: never follow junctions/symlinks while summing,
/// otherwise a loop could double-count or hang the scan.
#[cfg(windows)]
const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;

#[cfg(windows)]
fn is_reparse_point(metadata: &std::fs::Metadata) -> bool {
    use std::os::windows::fs::MetadataExt;
    metadata.file_attributes() & FILE_ATTRIBUTE_REPARSE_POINT != 0
}

/// Sum of every regular file below `root`. A missing root is 0 bytes (parity with
/// `getDirSize` in cleanup.ts). A root that exists but cannot be opened is an
/// error, so the category reports `null` rather than a misleading 0. Unreadable
/// subdirectories deeper in the tree are skipped and logged.
#[cfg(windows)]
fn directory_bytes(root: &std::path::Path) -> std::io::Result<u64> {
    use std::fs;

    match fs::metadata(root) {
        Ok(metadata) if metadata.is_dir() => {}
        Ok(_) => return Ok(0),
        Err(err) if err.kind() == std::io::ErrorKind::NotFound => return Ok(0),
        Err(err) => return Err(err),
    }

    let mut total = 0u64;
    let mut pending = vec![root.to_path_buf()];
    let mut at_root = true;
    while let Some(directory) = pending.pop() {
        let entries = match fs::read_dir(&directory) {
            Ok(entries) => entries,
            Err(err) => {
                if at_root {
                    // "Access denied" must never be reported as "0 bytes".
                    return Err(err);
                }
                eprintln!(
                    "[nitroflow-core] cleanup_scan: cannot read {}: {err}",
                    directory.display()
                );
                continue;
            }
        };
        at_root = false;
        for entry in entries.flatten() {
            let Ok(metadata) = entry.metadata() else {
                continue;
            };
            if is_reparse_point(&metadata) {
                continue;
            }
            if metadata.is_dir() {
                pending.push(entry.path());
            } else if metadata.is_file() {
                total = total.saturating_add(metadata.len());
            }
        }
    }
    Ok(total)
}

#[cfg(windows)]
fn measure_paths(paths: &[String]) -> Option<u64> {
    let mut total = 0u64;
    let mut measured_any = false;
    for path in paths {
        if !crate::paths::is_path_safe(path) {
            eprintln!("[nitroflow-core] cleanup_scan: protected path skipped: {path}");
            continue;
        }
        match directory_bytes(std::path::Path::new(path)) {
            Ok(bytes) => {
                total = total.saturating_add(bytes);
                measured_any = true;
            }
            Err(err) => eprintln!("[nitroflow-core] cleanup_scan: cannot measure {path}: {err}"),
        }
    }
    measured_any.then_some(total)
}

#[cfg(windows)]
pub fn cleanup_scan() -> CoreResult {
    let mut rows = Vec::new();
    for category in CATEGORIES {
        let paths: Vec<String> = category
            .paths
            .iter()
            .map(|template| crate::paths::expand_category_path(template))
            .collect();

        let bytes = if category.id == "recycle_bin" {
            // Real shell query, read-only, across all drives.
            crate::winapi::recycle_bin_bytes()
        } else {
            measure_paths(&paths)
        };

        rows.push(json!({
            "id": category.id,
            "label": category.label,
            "bytes": bytes,
            "paths": paths,
        }));
    }
    Ok(Value::Array(rows))
}

#[cfg(not(windows))]
pub fn cleanup_scan() -> CoreResult {
    Err(CoreError::unsupported("cleanup_scan"))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    #[cfg(windows)]
    fn category_table_matches_cleanup_ts() {
        let expected: &[(&str, &str, &[&str])] = &[
            (
                "temp_windows",
                "Archivos temporales de Windows",
                &["%WINDIR%\\Temp"],
            ),
            ("temp_user", "Archivos temporales del usuario", &["%TEMP%"]),
            ("prefetch", "Archivos Prefetch", &["%WINDIR%\\Prefetch"]),
            (
                "recent",
                "Lista de archivos recientes",
                &["%APPDATA%\\Microsoft\\Windows\\Recent"],
            ),
            (
                "thumbnail_cache",
                "Caché de miniaturas",
                &["%LOCALAPPDATA%\\Microsoft\\Windows\\Explorer"],
            ),
            ("recycle_bin", "Papelera de reciclaje", &[]),
            (
                "windows_update",
                "Caché de Windows Update",
                &["%WINDIR%\\SoftwareDistribution\\Download"],
            ),
            (
                "event_logs",
                "Registros de eventos obsoletos",
                &["%WINDIR%\\Logs"],
            ),
        ];
        assert_eq!(CATEGORIES.len(), expected.len());
        for (category, (id, label, paths)) in CATEGORIES.iter().zip(expected) {
            assert_eq!(category.id, *id);
            assert_eq!(category.label, *label);
            assert_eq!(category.paths, *paths);
        }
    }

    #[test]
    #[cfg(windows)]
    fn directory_bytes_sums_real_files_recursively() {
        let root = std::env::temp_dir().join(format!("nitroflow-scan-test-{}", std::process::id()));
        let nested = root.join("nested");
        std::fs::create_dir_all(&nested).unwrap();
        std::fs::write(root.join("a.bin"), vec![7u8; 1000]).unwrap();
        std::fs::write(nested.join("b.bin"), vec![9u8; 250]).unwrap();

        assert_eq!(directory_bytes(&root).unwrap(), 1250);
        // A missing directory is empty, not an error (cleanup.ts parity).
        assert_eq!(directory_bytes(&root.join("missing")).unwrap(), 0);

        std::fs::remove_dir_all(&root).unwrap();
    }

    #[test]
    #[cfg(windows)]
    fn scan_reports_every_category_and_deletes_nothing() {
        // A file we own inside a scanned category must survive the scan.
        let temp = crate::paths::temp_dir();
        let probe = temp.join(format!("nitroflow-scan-probe-{}.tmp", std::process::id()));
        std::fs::write(&probe, vec![1u8; 2048]).unwrap();

        let value = cleanup_scan().unwrap();
        let rows = value.as_array().unwrap();
        assert_eq!(rows.len(), CATEGORIES.len());

        for (row, category) in rows.iter().zip(CATEGORIES) {
            assert_eq!(row["id"], json!(category.id));
            assert_eq!(row["label"], json!(category.label));
            let bytes = &row["bytes"];
            assert!(
                bytes.is_null() || bytes.as_u64().is_some(),
                "{} bytes",
                category.id
            );
            let paths = row["paths"].as_array().unwrap();
            assert_eq!(paths.len(), category.paths.len());
            for path in paths {
                let text = path.as_str().unwrap();
                assert!(!text.contains('%'), "path was not expanded: {text}");
                assert!(std::path::Path::new(text).is_absolute());
            }
        }

        assert!(probe.exists(), "cleanup_scan must never delete files");
        std::fs::remove_file(&probe).unwrap();
    }

    #[test]
    #[cfg(not(windows))]
    fn cleanup_scan_is_unsupported_off_windows() {
        assert_eq!(
            cleanup_scan().unwrap_err().code,
            crate::protocol::codes::UNSUPPORTED
        );
    }
}
