//! Typed access to the `params` object, with honest `invalid_params` errors.

use serde_json::{Map, Value};

use crate::protocol::CoreError;

/// Accept JSON integers and integral floats (`123.0`), rejecting negatives,
/// fractions and non-numbers.
pub fn as_u64(value: &Value) -> Option<u64> {
    let number = value.as_number()?;
    if let Some(unsigned) = number.as_u64() {
        return Some(unsigned);
    }
    let float = number.as_f64()?;
    if float.is_finite() && float >= 0.0 && float.fract() == 0.0 {
        Some(float as u64)
    } else {
        None
    }
}

pub fn optional_u64(params: &Map<String, Value>, key: &str) -> Result<Option<u64>, CoreError> {
    match params.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(value) => as_u64(value).map(Some).ok_or_else(|| {
            CoreError::invalid_params(format!("`{key}` must be a non-negative integer"))
        }),
    }
}

pub fn required_u64(params: &Map<String, Value>, key: &str) -> Result<u64, CoreError> {
    match params.get(key) {
        None | Some(Value::Null) => Err(CoreError::invalid_params(format!(
            "missing required parameter `{key}`"
        ))),
        Some(value) => as_u64(value).ok_or_else(|| {
            CoreError::invalid_params(format!("`{key}` must be a non-negative integer"))
        }),
    }
}

pub fn optional_str<'a>(
    params: &'a Map<String, Value>,
    key: &str,
) -> Result<Option<&'a str>, CoreError> {
    match params.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::String(text)) => Ok(Some(text.as_str())),
        Some(_) => Err(CoreError::invalid_params(format!(
            "`{key}` must be a string"
        ))),
    }
}

pub fn optional_array<'a>(
    params: &'a Map<String, Value>,
    key: &str,
) -> Result<Option<&'a Vec<Value>>, CoreError> {
    match params.get(key) {
        None | Some(Value::Null) => Ok(None),
        Some(Value::Array(items)) => Ok(Some(items)),
        Some(_) => Err(CoreError::invalid_params(format!(
            "`{key}` must be an array"
        ))),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    fn params(value: Value) -> Map<String, Value> {
        value.as_object().unwrap().clone()
    }

    #[test]
    fn integers_and_integral_floats_are_accepted() {
        assert_eq!(as_u64(&json!(12)), Some(12));
        assert_eq!(as_u64(&json!(12.0)), Some(12));
        assert_eq!(as_u64(&json!(0)), Some(0));
    }

    #[test]
    fn fractions_negatives_and_strings_are_rejected() {
        assert_eq!(as_u64(&json!(1.5)), None);
        assert_eq!(as_u64(&json!(-3)), None);
        assert_eq!(as_u64(&json!("12")), None);
        assert_eq!(as_u64(&json!(null)), None);
    }

    #[test]
    fn missing_required_param_is_invalid_params() {
        let err = required_u64(&params(json!({})), "pid").unwrap_err();
        assert_eq!(err.code, crate::protocol::codes::INVALID_PARAMS);
        assert!(err.message.contains("pid"));
    }

    #[test]
    fn optional_helpers_accept_null_and_absent() {
        let map = params(json!({"a": null}));
        assert_eq!(optional_u64(&map, "a").unwrap(), None);
        assert_eq!(optional_u64(&map, "missing").unwrap(), None);
        assert_eq!(optional_str(&map, "a").unwrap(), None);
        assert_eq!(optional_array(&map, "a").unwrap(), None);
    }

    #[test]
    fn wrong_types_are_reported_with_the_key_name() {
        let map = params(json!({"path": 5, "hosts": {}, "sizeMb": "big"}));
        assert!(optional_str(&map, "path")
            .unwrap_err()
            .message
            .contains("path"));
        assert!(optional_array(&map, "hosts")
            .unwrap_err()
            .message
            .contains("hosts"));
        assert!(optional_u64(&map, "sizeMb")
            .unwrap_err()
            .message
            .contains("sizeMb"));
    }
}
