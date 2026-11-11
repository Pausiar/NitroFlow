//! `network_probe`: real DNS resolution and TCP connect timings.
//!
//! `dnsMs` is the wall time of `ToSocketAddrs`, `connectMs` the wall time of
//! `TcpStream::connect_timeout`. Each host gets a 3 second total budget; whatever
//! could not be measured is `null` and `ok` is `false` with a reason.

use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::sync::mpsc;
use std::time::{Duration, Instant};

use serde_json::{json, Map, Value};

use crate::params;
use crate::protocol::{CoreError, CoreResult};
use crate::util::round3;

const HOST_BUDGET: Duration = Duration::from_secs(3);
/// Bound the worst case runtime of a single request (3s per host).
const MAX_HOSTS: usize = 64;

#[derive(Debug, Clone, PartialEq, Eq)]
struct Target {
    host: String,
    port: u16,
}

fn default_targets() -> Vec<Target> {
    vec![
        Target {
            host: "1.1.1.1".to_string(),
            port: 443,
        },
        Target {
            host: "one.one.one.one".to_string(),
            port: 443,
        },
    ]
}

fn parse_targets(params: &Map<String, Value>) -> Result<Vec<Target>, CoreError> {
    let Some(items) = params::optional_array(params, "hosts")? else {
        return Ok(default_targets());
    };
    if items.is_empty() {
        return Ok(default_targets());
    }
    if items.len() > MAX_HOSTS {
        return Err(CoreError::invalid_params(format!(
            "`hosts` accepts at most {MAX_HOSTS} entries, got {}",
            items.len()
        )));
    }

    items
        .iter()
        .map(|item| {
            let object = item.as_object().ok_or_else(|| {
                CoreError::invalid_params("each `hosts` entry must be an object {host,port}")
            })?;
            let host = object
                .get("host")
                .and_then(Value::as_str)
                .map(str::trim)
                .filter(|host| !host.is_empty())
                .ok_or_else(|| {
                    CoreError::invalid_params("each `hosts` entry needs a non-empty string `host`")
                })?;
            let port = object
                .get("port")
                .and_then(params::as_u64)
                .and_then(|port| u16::try_from(port).ok())
                .filter(|port| *port > 0)
                .ok_or_else(|| {
                    CoreError::invalid_params(
                        "each `hosts` entry needs a `port` between 1 and 65535",
                    )
                })?;
            Ok(Target {
                host: host.to_string(),
                port,
            })
        })
        .collect()
}

pub fn network_probe(params: &Map<String, Value>) -> CoreResult {
    let targets = parse_targets(params)?;
    let rows: Vec<Value> = targets.iter().map(probe).collect();
    Ok(Value::Array(rows))
}

fn elapsed_ms(since: Instant) -> f64 {
    round3(since.elapsed().as_secs_f64() * 1000.0)
}

fn row(
    target: &Target,
    dns_ms: Option<f64>,
    connect_ms: Option<f64>,
    ok: bool,
    error: Option<String>,
) -> Value {
    let mut value = json!({
        "host": target.host,
        "port": target.port,
        "dnsMs": dns_ms,
        "connectMs": connect_ms,
        "ok": ok,
    });
    if let Some(error) = error {
        value["error"] = json!(error);
    }
    value
}

fn probe(target: &Target) -> Value {
    let start = Instant::now();
    let address = format!("{}:{}", target.host, target.port);

    // `to_socket_addrs` has no timeout of its own, so it runs on a worker thread
    // and we wait for at most the remaining budget.
    let (sender, receiver) = mpsc::channel();
    let owned = address.clone();
    std::thread::spawn(move || {
        let resolved = owned
            .to_socket_addrs()
            .map(|addresses| addresses.collect::<Vec<SocketAddr>>());
        let _ = sender.send(resolved);
    });

    let resolved = match receiver.recv_timeout(HOST_BUDGET.saturating_sub(start.elapsed())) {
        Ok(Ok(addresses)) => addresses,
        Ok(Err(err)) => {
            return row(
                target,
                Some(elapsed_ms(start)),
                None,
                false,
                Some(format!("dns: {err}")),
            )
        }
        Err(_) => {
            return row(
                target,
                Some(elapsed_ms(start)),
                None,
                false,
                Some(format!("dns: timed out after {}s", HOST_BUDGET.as_secs())),
            )
        }
    };
    let dns_ms = elapsed_ms(start);

    if resolved.is_empty() {
        return row(
            target,
            Some(dns_ms),
            None,
            false,
            Some("dns: no addresses returned".to_string()),
        );
    }

    let connect_start = Instant::now();
    let mut last_error = "connect: no address attempted".to_string();
    for address in resolved {
        let remaining = HOST_BUDGET.saturating_sub(start.elapsed());
        if remaining.is_zero() {
            last_error = format!("connect: timed out after {}s", HOST_BUDGET.as_secs());
            break;
        }
        match TcpStream::connect_timeout(&address, remaining) {
            Ok(stream) => {
                drop(stream);
                return row(
                    target,
                    Some(dns_ms),
                    Some(elapsed_ms(connect_start)),
                    true,
                    None,
                );
            }
            Err(err) => last_error = format!("connect {address}: {err}"),
        }
    }

    row(
        target,
        Some(dns_ms),
        Some(elapsed_ms(connect_start)),
        false,
        Some(last_error),
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    fn params(value: Value) -> Map<String, Value> {
        value.as_object().unwrap().clone()
    }

    #[test]
    fn defaults_are_cloudflare_endpoints() {
        let targets = parse_targets(&Map::new()).unwrap();
        assert_eq!(targets, default_targets());
        assert_eq!(targets[0].host, "1.1.1.1");
        assert_eq!(targets[1].host, "one.one.one.one");
        assert!(targets.iter().all(|target| target.port == 443));
    }

    #[test]
    fn empty_hosts_falls_back_to_defaults() {
        let targets = parse_targets(&params(json!({"hosts": []}))).unwrap();
        assert_eq!(targets, default_targets());
    }

    #[test]
    fn invalid_hosts_are_rejected() {
        for bad in [
            json!({"hosts": "1.1.1.1"}),
            json!({"hosts": [{"host": "x"}]}),
            json!({"hosts": [{"port": 443}]}),
            json!({"hosts": [{"host": "", "port": 443}]}),
            json!({"hosts": [{"host": "x", "port": 0}]}),
            json!({"hosts": [{"host": "x", "port": 70000}]}),
            json!({"hosts": [{"host": "x", "port": "443"}]}),
        ] {
            let err = parse_targets(&params(bad.clone())).unwrap_err();
            assert_eq!(err.code, crate::protocol::codes::INVALID_PARAMS, "{bad}");
        }
    }

    #[test]
    fn too_many_hosts_are_rejected() {
        let hosts: Vec<Value> = (0..MAX_HOSTS + 1)
            .map(|index| json!({"host": format!("h{index}"), "port": 443}))
            .collect();
        let err = parse_targets(&params(json!({"hosts": hosts}))).unwrap_err();
        assert_eq!(err.code, crate::protocol::codes::INVALID_PARAMS);
    }

    #[test]
    fn probing_a_local_listener_succeeds_with_real_timings() {
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        let target = Target {
            host: "127.0.0.1".to_string(),
            port,
        };
        let result = probe(&target);
        assert_eq!(result["ok"], json!(true), "{result}");
        assert!(result["dnsMs"].as_f64().unwrap() >= 0.0);
        assert!(result["connectMs"].as_f64().unwrap() >= 0.0);
        assert!(result.get("error").is_none());
        assert!(listener.accept().is_ok());
    }

    #[test]
    fn probing_a_closed_local_port_fails_honestly() {
        // Bind then drop: the port is almost certainly free, so connect is refused.
        let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
        let port = listener.local_addr().unwrap().port();
        drop(listener);

        let result = probe(&Target {
            host: "127.0.0.1".to_string(),
            port,
        });
        assert_eq!(result["ok"], json!(false));
        assert!(result["error"].as_str().unwrap().contains("connect"));
        assert!(result["dnsMs"].as_f64().is_some());
    }

    #[test]
    fn unresolvable_host_reports_a_dns_error() {
        let result = probe(&Target {
            host: "nitroflow-nonexistent-host.invalid".to_string(),
            port: 443,
        });
        assert_eq!(result["ok"], json!(false));
        assert!(result["error"].as_str().unwrap().starts_with("dns:"));
        assert!(result["connectMs"].is_null());
    }
}
