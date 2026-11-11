//! Small shared helpers.

/// Round to 2 decimals, mapping non-finite values to 0 so JSON never carries NaN.
pub fn round2(value: f64) -> f64 {
    round(value, 2)
}

/// Round to 3 decimals (used for millisecond timings).
pub fn round3(value: f64) -> f64 {
    round(value, 3)
}

fn round(value: f64, decimals: u32) -> f64 {
    if !value.is_finite() {
        return 0.0;
    }
    let factor = 10f64.powi(decimals as i32);
    (value * factor).round() / factor
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rounding() {
        assert_eq!(round2(12.3456), 12.35);
        assert_eq!(round3(1.23456), 1.235);
        assert_eq!(round2(f64::INFINITY), 0.0);
        assert_eq!(round3(f64::NAN), 0.0);
    }
}
