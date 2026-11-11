//! Method routing: the exact method names exposed to the Electron bridge.

use serde_json::{Map, Value};

use crate::protocol::{codes, CoreError, CoreResult};
use crate::{cleanup, disk, memory, net, startup, system};

/// Every method this core implements, in protocol order.
pub const METHODS: &[&str] = &[
    "ping",
    "system_info",
    "processes",
    "kill_process",
    "memory_info",
    "purge_standby",
    "network_probe",
    "disk_benchmark",
    "startup_list",
    "cleanup_scan",
];

pub fn dispatch(method: &str, params: &Map<String, Value>) -> CoreResult {
    match method {
        "ping" => system::ping(),
        "system_info" => system::system_info(),
        "processes" => system::processes(),
        "kill_process" => system::kill_process(params),
        "memory_info" => memory::memory_info(),
        "purge_standby" => memory::purge_standby(),
        "network_probe" => net::network_probe(params),
        "disk_benchmark" => disk::disk_benchmark(params),
        "startup_list" => startup::startup_list(),
        "cleanup_scan" => cleanup::cleanup_scan(),
        other => Err(CoreError::new(
            codes::UNKNOWN_METHOD,
            format!(
                "unknown method `{other}`; supported: {}",
                METHODS.join(", ")
            ),
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn unknown_method_lists_supported_methods() {
        let err = dispatch("definitely_not_a_method", &Map::new()).unwrap_err();
        assert_eq!(err.code, codes::UNKNOWN_METHOD);
        for method in METHODS {
            assert!(err.message.contains(method));
        }
    }

    #[test]
    fn ping_is_routable_without_params() {
        let result = dispatch("ping", &Map::new()).unwrap();
        assert_eq!(result["platform"], json!(std::env::consts::OS));
    }

    #[test]
    fn kill_process_validates_params_before_touching_any_process() {
        let err = dispatch("kill_process", &Map::new()).unwrap_err();
        assert_eq!(err.code, codes::INVALID_PARAMS);
    }
}
