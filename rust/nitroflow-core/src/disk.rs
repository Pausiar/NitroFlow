//! `disk_benchmark`: write + flush + read + delete a real temporary file.
//!
//! The file is removed on every path (including errors) through a `Drop` guard.
//! Throughput is computed from measured wall-clock time and the bytes actually
//! transferred. Note that reads may be served from the OS file cache: the numbers
//! are real measurements of this process' I/O, not a claim about raw device speed.

use std::fs::{self, File, OpenOptions};
use std::io::{Read, Write};
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Instant, SystemTime, UNIX_EPOCH};

use serde_json::{json, Map, Value};

use crate::params;
use crate::protocol::{CoreError, CoreResult};
use crate::util::round2;

const DEFAULT_SIZE_MB: u64 = 64;
const MAX_SIZE_MB: u64 = 512;
const CHUNK_BYTES: usize = 1024 * 1024;
const MIB: f64 = (1024 * 1024) as f64;

static SEQUENCE: AtomicU64 = AtomicU64::new(0);

/// Clamp the requested size into `1..=512` MiB (default 64). The value actually
/// used is reported back as `sizeMb`, so nothing is hidden from the caller.
fn clamp_size_mb(requested: Option<u64>) -> u64 {
    requested.unwrap_or(DEFAULT_SIZE_MB).clamp(1, MAX_SIZE_MB)
}

fn unique_file_name() -> String {
    let nanos = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|since| since.as_nanos())
        .unwrap_or(0);
    let sequence = SEQUENCE.fetch_add(1, Ordering::Relaxed);
    format!(
        "nitroflow-bench-{}-{nanos}-{sequence}.tmp",
        std::process::id()
    )
}

/// Deletes the benchmark file when it goes out of scope, even on an early return.
struct TempFile {
    path: PathBuf,
}

impl TempFile {
    fn new(path: PathBuf) -> Self {
        Self { path }
    }
}

impl Drop for TempFile {
    fn drop(&mut self) {
        if let Err(err) = fs::remove_file(&self.path) {
            if err.kind() != std::io::ErrorKind::NotFound {
                eprintln!(
                    "[nitroflow-core] could not delete benchmark file {}: {err}",
                    self.path.display()
                );
            }
        }
    }
}

/// A varied 1 MiB pattern: a uniform buffer could be optimised away by
/// deduplicating/compressing storage and inflate the result.
fn write_pattern() -> Vec<u8> {
    let mut buffer = vec![0u8; CHUNK_BYTES];
    let mut state: u32 = 0x2545_F491;
    for chunk in buffer.chunks_mut(4) {
        state = state.wrapping_mul(1_664_525).wrapping_add(1_013_904_223);
        let bytes = state.to_le_bytes();
        for (slot, byte) in chunk.iter_mut().zip(bytes) {
            *slot = byte;
        }
    }
    buffer
}

pub fn disk_benchmark(params: &Map<String, Value>) -> CoreResult {
    let directory = match params::optional_str(params, "path")? {
        Some(text) if !text.trim().is_empty() => PathBuf::from(text),
        _ => crate::paths::temp_dir(),
    };
    let size_mb = clamp_size_mb(params::optional_u64(params, "sizeMb")?);

    if !directory.is_dir() {
        return Err(CoreError::io(format!(
            "benchmark directory does not exist or is not a directory: {}",
            directory.display()
        )));
    }

    let total_bytes = size_mb * MIB as u64;
    let path = directory.join(unique_file_name());
    // Registered before the file is created so every error path cleans up.
    let temp = TempFile::new(path.clone());
    let pattern = write_pattern();

    let write_seconds = {
        let mut file = OpenOptions::new()
            .create_new(true)
            .write(true)
            .open(&path)
            .map_err(|err| CoreError::io(format!("could not create {}: {err}", path.display())))?;
        let start = Instant::now();
        for _ in 0..size_mb {
            file.write_all(&pattern)?;
        }
        file.flush()?;
        // FlushFileBuffers: the write is on stable storage before we stop the clock.
        file.sync_all()?;
        start.elapsed().as_secs_f64()
    };

    let (read_seconds, read_bytes) = {
        let mut file = File::open(&path)
            .map_err(|err| CoreError::io(format!("could not reopen {}: {err}", path.display())))?;
        let mut buffer = vec![0u8; CHUNK_BYTES];
        let mut read_bytes = 0u64;
        let start = Instant::now();
        loop {
            let count = file.read(&mut buffer)?;
            if count == 0 {
                break;
            }
            read_bytes += count as u64;
        }
        (start.elapsed().as_secs_f64(), read_bytes)
    };

    if read_bytes != total_bytes {
        return Err(CoreError::internal(format!(
            "short read: got {read_bytes} of {total_bytes} bytes"
        )));
    }
    if write_seconds <= 0.0 || read_seconds <= 0.0 {
        return Err(CoreError::internal(
            "benchmark clock did not advance; refusing to report infinite throughput",
        ));
    }

    let result = json!({
        "readMBs": round2(total_bytes as f64 / MIB / read_seconds),
        "writeMBs": round2(total_bytes as f64 / MIB / write_seconds),
        "sizeMb": size_mb,
        "path": directory.display().to_string(),
    });

    // Explicit delete (the guard would also do it) so the file is gone before we
    // answer, and so a delete failure is visible in the log.
    drop(temp);
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::path::Path;

    /// Asserts that no benchmark file survives a run.
    fn benchmark_files_in(directory: &Path) -> Vec<PathBuf> {
        fs::read_dir(directory)
            .map(|entries| {
                entries
                    .flatten()
                    .map(|entry| entry.path())
                    .filter(|path| {
                        path.file_name()
                            .and_then(|name| name.to_str())
                            .is_some_and(|name| name.starts_with("nitroflow-bench-"))
                    })
                    .collect()
            })
            .unwrap_or_default()
    }

    fn params(value: Value) -> Map<String, Value> {
        value.as_object().unwrap().clone()
    }

    #[test]
    fn size_is_clamped_to_the_documented_range() {
        assert_eq!(clamp_size_mb(None), DEFAULT_SIZE_MB);
        assert_eq!(clamp_size_mb(Some(0)), 1);
        assert_eq!(clamp_size_mb(Some(1)), 1);
        assert_eq!(clamp_size_mb(Some(512)), 512);
        assert_eq!(clamp_size_mb(Some(4096)), MAX_SIZE_MB);
    }

    #[test]
    fn unique_names_do_not_collide() {
        let first = unique_file_name();
        let second = unique_file_name();
        assert_ne!(first, second);
        assert!(first.starts_with("nitroflow-bench-"));
        assert!(first.ends_with(".tmp"));
    }

    #[test]
    fn pattern_is_not_uniform() {
        let pattern = write_pattern();
        assert_eq!(pattern.len(), CHUNK_BYTES);
        assert!(pattern.iter().any(|byte| *byte != pattern[0]));
    }

    #[test]
    fn temp_file_guard_deletes_on_drop() {
        let directory = std::env::temp_dir().join(unique_file_name().replace(".tmp", "-dir"));
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join("guard.tmp");
        fs::write(&path, b"payload").unwrap();
        assert!(path.exists());
        drop(TempFile::new(path.clone()));
        assert!(!path.exists());
        fs::remove_dir_all(&directory).unwrap();
    }

    #[test]
    fn temp_file_guard_tolerates_a_missing_file() {
        let path = std::env::temp_dir().join("nitroflow-guard-missing.tmp");
        let _ = fs::remove_file(&path);
        drop(TempFile::new(path));
    }

    #[test]
    fn benchmark_measures_and_cleans_up() {
        let directory = std::env::temp_dir().join(unique_file_name().replace(".tmp", "-bench"));
        fs::create_dir_all(&directory).unwrap();

        let value = disk_benchmark(&params(
            json!({"path": directory.to_str().unwrap(), "sizeMb": 2}),
        ))
        .unwrap();
        assert_eq!(value["sizeMb"], json!(2));
        assert_eq!(value["path"], json!(directory.display().to_string()));
        assert!(value["readMBs"].as_f64().unwrap() > 0.0);
        assert!(value["writeMBs"].as_f64().unwrap() > 0.0);
        assert!(
            benchmark_files_in(&directory).is_empty(),
            "temporary file was left behind"
        );

        fs::remove_dir_all(&directory).unwrap();
    }

    #[test]
    fn missing_directory_is_an_io_error() {
        let missing = std::env::temp_dir().join("nitroflow-does-not-exist-12345");
        let _ = fs::remove_dir_all(&missing);
        let err = disk_benchmark(&params(
            json!({"path": missing.to_str().unwrap(), "sizeMb": 1}),
        ))
        .unwrap_err();
        assert_eq!(err.code, crate::protocol::codes::IO);
    }

    #[test]
    fn a_file_is_not_a_valid_benchmark_directory() {
        let path = std::env::temp_dir().join(unique_file_name());
        fs::write(&path, b"not a directory").unwrap();
        let err = disk_benchmark(&params(
            json!({"path": path.to_str().unwrap(), "sizeMb": 1}),
        ))
        .unwrap_err();
        assert_eq!(err.code, crate::protocol::codes::IO);
        fs::remove_file(&path).unwrap();
    }

    #[test]
    fn invalid_param_types_are_rejected() {
        let err = disk_benchmark(&params(json!({"sizeMb": "lots"}))).unwrap_err();
        assert_eq!(err.code, crate::protocol::codes::INVALID_PARAMS);
        let err = disk_benchmark(&params(json!({"path": 42}))).unwrap_err();
        assert_eq!(err.code, crate::protocol::codes::INVALID_PARAMS);
    }
}
