//! Wire protocol for the NitroFlow Rust core.
//!
//! Transport is JSON-lines over stdin/stdout: one request object per line, one
//! response object per line. `stdout` carries **only** response lines; every
//! diagnostic goes to `stderr` so the Electron sidecar bridge can pipe stdout
//! straight into a JSON parser.
//!
//! ```text
//! -> {"id":1,"method":"ping","params":{}}
//! <- {"id":1,"ok":true,"result":{"version":"0.1.0","platform":"windows"}}
//! <- {"id":2,"ok":false,"error":{"code":"privilege","message":"..."}}
//! ```

use serde::Serialize;
use serde_json::{Map, Value};

/// Stable error codes. The Electron bridge switches on these strings.
pub mod codes {
    /// stdin line was not valid JSON. The response id is always `null`.
    pub const PARSE_ERROR: &str = "parse_error";
    /// Valid JSON, but not a request object (missing/non-string `method`, ...).
    pub const INVALID_REQUEST: &str = "invalid_request";
    /// `params` had the wrong shape or an out-of-range value.
    pub const INVALID_PARAMS: &str = "invalid_params";
    /// No such method.
    pub const UNKNOWN_METHOD: &str = "unknown_method";
    /// Method needs Windows and we are not on Windows.
    pub const UNSUPPORTED: &str = "unsupported";
    /// The operation needs a privilege this process does not hold.
    pub const PRIVILEGE: &str = "privilege";
    /// Filesystem / OS I/O failure.
    pub const IO: &str = "io";
    /// A measurement or OS call failed for another reason.
    pub const INTERNAL: &str = "internal";
}

/// An error payload: `{"code":"...","message":"..."}`.
#[derive(Debug, Clone, Serialize, PartialEq, Eq)]
pub struct CoreError {
    pub code: String,
    pub message: String,
}

impl CoreError {
    pub fn new(code: &str, message: impl Into<String>) -> Self {
        Self {
            code: code.to_string(),
            message: message.into(),
        }
    }

    pub fn invalid_params(message: impl Into<String>) -> Self {
        Self::new(codes::INVALID_PARAMS, message)
    }

    pub fn unsupported(method: &str) -> Self {
        Self::new(
            codes::UNSUPPORTED,
            format!(
                "`{method}` requires Windows and is not available on {}",
                std::env::consts::OS
            ),
        )
    }

    pub fn privilege(message: impl Into<String>) -> Self {
        Self::new(codes::PRIVILEGE, message)
    }

    pub fn io(message: impl Into<String>) -> Self {
        Self::new(codes::IO, message)
    }

    pub fn internal(message: impl Into<String>) -> Self {
        Self::new(codes::INTERNAL, message)
    }
}

impl std::fmt::Display for CoreError {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "{}: {}", self.code, self.message)
    }
}

impl std::error::Error for CoreError {}

impl From<std::io::Error> for CoreError {
    fn from(err: std::io::Error) -> Self {
        Self::io(err.to_string())
    }
}

/// Every method returns either a JSON result or a [`CoreError`].
pub type CoreResult = Result<Value, CoreError>;

/// A single response line. Field order matches the protocol contract.
#[derive(Debug, Clone, Serialize, PartialEq)]
pub struct Response {
    pub id: Value,
    pub ok: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub error: Option<CoreError>,
}

impl Response {
    pub fn success(id: Value, result: Value) -> Self {
        Self {
            id,
            ok: true,
            result: Some(result),
            error: None,
        }
    }

    pub fn failure(id: Value, error: CoreError) -> Self {
        Self {
            id,
            ok: false,
            result: None,
            error: Some(error),
        }
    }

    /// Serialize to one line (no trailing newline). Never panics: a result that
    /// cannot be serialized is replaced by an `internal` error with the same id.
    pub fn to_line(&self) -> String {
        match serde_json::to_string(self) {
            Ok(line) => line,
            Err(err) => {
                let fallback = Self::failure(
                    self.id.clone(),
                    CoreError::internal(format!("could not serialize result: {err}")),
                );
                serde_json::to_string(&fallback).unwrap_or_else(|_| {
                    r#"{"id":null,"ok":false,"error":{"code":"internal","message":"serialization failure"}}"#.to_string()
                })
            }
        }
    }
}

/// Parse one stdin line and run the requested method.
///
/// Returns `None` for blank lines (nothing to answer). Malformed JSON yields an
/// `ok:false` response with `id:null`. A panicking method is contained so one bad
/// request can never take the sidecar down.
pub fn handle_line(line: &str) -> Option<Response> {
    let trimmed = line.trim();
    if trimmed.is_empty() {
        return None;
    }

    let parsed: Value = match serde_json::from_str(trimmed) {
        Ok(value) => value,
        Err(err) => {
            return Some(Response::failure(
                Value::Null,
                CoreError::new(codes::PARSE_ERROR, format!("invalid JSON: {err}")),
            ))
        }
    };

    let Some(object) = parsed.as_object() else {
        return Some(Response::failure(
            Value::Null,
            CoreError::new(codes::INVALID_REQUEST, "request must be a JSON object"),
        ));
    };

    let id = object.get("id").cloned().unwrap_or(Value::Null);

    let Some(method) = object.get("method").and_then(Value::as_str) else {
        return Some(Response::failure(
            id,
            CoreError::new(
                codes::INVALID_REQUEST,
                "missing or non-string field `method`",
            ),
        ));
    };

    let params: Map<String, Value> = match object.get("params") {
        None | Some(Value::Null) => Map::new(),
        Some(Value::Object(map)) => map.clone(),
        Some(_) => {
            return Some(Response::failure(
                id,
                CoreError::invalid_params("`params` must be an object"),
            ))
        }
    };

    let outcome = std::panic::catch_unwind(std::panic::AssertUnwindSafe(|| {
        crate::dispatch::dispatch(method, &params)
    }));

    Some(match outcome {
        Ok(Ok(result)) => Response::success(id, result),
        Ok(Err(err)) => Response::failure(id, err),
        Err(panic) => Response::failure(
            id,
            CoreError::internal(format!(
                "method `{method}` panicked: {}",
                panic_message(&panic)
            )),
        ),
    })
}

fn panic_message(panic: &(dyn std::any::Any + Send)) -> String {
    if let Some(text) = panic.downcast_ref::<&str>() {
        (*text).to_string()
    } else if let Some(text) = panic.downcast_ref::<String>() {
        text.clone()
    } else {
        "unknown panic".to_string()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn line(response: Option<Response>) -> Value {
        serde_json::from_str(&response.expect("expected a response").to_line()).unwrap()
    }

    #[test]
    fn blank_lines_produce_no_response() {
        assert!(handle_line("").is_none());
        assert!(handle_line("   \t ").is_none());
    }

    #[test]
    fn malformed_json_has_null_id() {
        let value = line(handle_line("{not json"));
        assert_eq!(value["id"], Value::Null);
        assert_eq!(value["ok"], json!(false));
        assert_eq!(value["error"]["code"], json!(codes::PARSE_ERROR));
        assert!(value.get("result").is_none());
    }

    #[test]
    fn non_object_request_is_invalid_request() {
        let value = line(handle_line("[1,2,3]"));
        assert_eq!(value["id"], Value::Null);
        assert_eq!(value["error"]["code"], json!(codes::INVALID_REQUEST));
    }

    #[test]
    fn missing_method_keeps_id() {
        let value = line(handle_line(r#"{"id":"abc"}"#));
        assert_eq!(value["id"], json!("abc"));
        assert_eq!(value["error"]["code"], json!(codes::INVALID_REQUEST));
    }

    #[test]
    fn non_object_params_are_rejected() {
        let value = line(handle_line(r#"{"id":7,"method":"ping","params":42}"#));
        assert_eq!(value["id"], json!(7));
        assert_eq!(value["error"]["code"], json!(codes::INVALID_PARAMS));
    }

    #[test]
    fn unknown_method_is_reported() {
        let value = line(handle_line(r#"{"id":9,"method":"nope"}"#));
        assert_eq!(value["error"]["code"], json!(codes::UNKNOWN_METHOD));
    }

    #[test]
    fn ping_round_trip_echoes_numeric_and_string_ids() {
        for id in [json!(1), json!("req-1"), Value::Null] {
            let request = json!({"id": id, "method": "ping", "params": {}});
            let value = line(handle_line(&request.to_string()));
            assert_eq!(value["id"], id);
            assert_eq!(value["ok"], json!(true));
            assert_eq!(value["result"]["platform"], json!(std::env::consts::OS));
            assert!(!value["result"]["version"].as_str().unwrap().is_empty());
        }
    }

    #[test]
    fn absent_params_are_treated_as_empty_object() {
        let value = line(handle_line(r#"{"id":3,"method":"ping"}"#));
        assert_eq!(value["ok"], json!(true));
    }

    #[test]
    fn response_line_is_single_line_json() {
        let response = Response::success(json!(1), json!({"a": [1, 2]}));
        let text = response.to_line();
        assert!(!text.contains('\n'));
        assert_eq!(
            serde_json::from_str::<Value>(&text).unwrap()["ok"],
            json!(true)
        );
    }

    #[test]
    fn error_display_and_io_conversion() {
        let err = CoreError::from(std::io::Error::new(std::io::ErrorKind::NotFound, "gone"));
        assert_eq!(err.code, codes::IO);
        assert!(err.to_string().contains("gone"));
    }
}
