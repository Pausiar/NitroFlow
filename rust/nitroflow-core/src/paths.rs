//! Environment expansion and the protected-path guard.
//!
//! `is_path_safe` mirrors `src/main/utils/security.ts` so the Rust core refuses to
//! measure (and could never clean) the same locations the TypeScript service
//! protects. The core only ever reads sizes; it deletes nothing.

use std::path::PathBuf;

/// Look up an environment variable, case-insensitively (Windows semantics).
pub fn env_value(name: &str) -> Option<String> {
    if let Ok(value) = std::env::var(name) {
        if !value.is_empty() {
            return Some(value);
        }
    }
    std::env::vars()
        .find(|(key, _)| key.eq_ignore_ascii_case(name))
        .map(|(_, value)| value)
        .filter(|value| !value.is_empty())
}

pub fn env_or(name: &str, fallback: &str) -> String {
    env_value(name).unwrap_or_else(|| fallback.to_string())
}

/// Expand `%VAR%` references. Unknown variables are left untouched, exactly like
/// the TypeScript `expandPath` fallbacks do.
pub fn expand_env(input: &str) -> String {
    let mut output = String::with_capacity(input.len());
    let mut rest = input;

    while let Some(start) = rest.find('%') {
        output.push_str(&rest[..start]);
        let after = &rest[start + 1..];
        match after.find('%') {
            Some(end) => {
                let name = &after[..end];
                match env_value(name) {
                    Some(value) => output.push_str(&value),
                    None => {
                        output.push('%');
                        output.push_str(name);
                        output.push('%');
                    }
                }
                rest = &after[end + 1..];
            }
            None => {
                output.push('%');
                output.push_str(after);
                rest = "";
            }
        }
    }

    output.push_str(rest);
    output
}

/// `%TEMP%` / `%TMP%`, falling back to the OS temp directory.
pub fn temp_dir() -> PathBuf {
    env_value("TEMP")
        .or_else(|| env_value("TMP"))
        .map(PathBuf::from)
        .unwrap_or_else(std::env::temp_dir)
}

// ─── Windows-only locations and guards ───────────────────────────────────────

#[cfg(windows)]
pub fn windir() -> String {
    env_or("WINDIR", "C:\\Windows")
}

#[cfg(windows)]
pub fn user_profile() -> String {
    env_or("USERPROFILE", "C:\\Users\\Default")
}

#[cfg(windows)]
pub fn appdata() -> String {
    env_value("APPDATA").unwrap_or_else(|| format!("{}\\AppData\\Roaming", user_profile()))
}

#[cfg(windows)]
pub fn local_appdata() -> String {
    env_value("LOCALAPPDATA").unwrap_or_else(|| format!("{}\\AppData\\Local", user_profile()))
}

/// The per-user Startup folder, i.e. `[Environment]::GetFolderPath('Startup')`.
#[cfg(windows)]
pub fn startup_folder() -> PathBuf {
    PathBuf::from(appdata())
        .join("Microsoft")
        .join("Windows")
        .join("Start Menu")
        .join("Programs")
        .join("Startup")
}

/// Expand a cleanup category template with the same fallbacks as `expandPath` in
/// cleanup.ts (`%WINDIR%`, `%TEMP%`, `%APPDATA%`, `%LOCALAPPDATA%`).
#[cfg(windows)]
pub fn expand_category_path(template: &str) -> String {
    let expanded = replace_token(template, "%WINDIR%", &windir());
    let expanded = replace_token(&expanded, "%TEMP%", &temp_dir().display().to_string());
    let expanded = replace_token(&expanded, "%LOCALAPPDATA%", &local_appdata());
    replace_token(&expanded, "%APPDATA%", &appdata())
}

/// Case-insensitive literal replacement that keeps byte offsets intact.
#[cfg(windows)]
fn replace_token(input: &str, token: &str, value: &str) -> String {
    let haystack = input.to_ascii_lowercase();
    let needle = token.to_ascii_lowercase();
    let mut output = String::with_capacity(input.len());
    let mut cursor = 0;
    while let Some(offset) = haystack[cursor..].find(&needle) {
        let start = cursor + offset;
        output.push_str(&input[cursor..start]);
        output.push_str(value);
        cursor = start + needle.len();
    }
    output.push_str(&input[cursor..]);
    output
}

/// Absolute locations NitroFlow never touches (verbatim from security.ts).
#[cfg(windows)]
const PROTECTED_ABSOLUTE: &[&str] = &[
    "C:\\Windows\\System32",
    "C:\\Windows\\SysWOW64",
    "C:\\Windows\\WinSxS",
    "C:\\Windows\\Boot",
    "C:\\Windows\\Fonts",
    "C:\\Windows\\assembly",
    "C:\\Windows\\inf",
    "C:\\Windows\\drivers",
    "C:\\Program Files",
    "C:\\Program Files (x86)",
];

/// Personal folder names blocked anywhere in a path (verbatim from security.ts).
#[cfg(windows)]
const PROTECTED_NAMES: &[&str] = &[
    "Documents",
    "Pictures",
    "Music",
    "Videos",
    "Desktop",
    "Downloads",
];

/// Normalise separators the way `path.normalize` + `toLowerCase` does in the TS guard.
#[cfg(windows)]
fn normalize(target: &str) -> String {
    let replaced = target.replace('/', "\\");
    let mut output = String::with_capacity(replaced.len());
    for character in replaced.chars() {
        if character == '\\' && output.ends_with('\\') {
            continue;
        }
        output.push(character);
    }
    while output.len() > 3 && output.ends_with('\\') {
        output.pop();
    }
    output.to_lowercase()
}

/// True when a path may be measured. Segment-aware: `C:\Windows\inf` blocks
/// `C:\Windows\inf\x` but not `C:\Windows\infrastructure`.
#[cfg(windows)]
pub fn is_path_safe(target: &str) -> bool {
    let normalized = normalize(target);

    for protected in PROTECTED_ABSOLUTE {
        let protected = protected.to_lowercase();
        if normalized == protected || normalized.starts_with(&format!("{protected}\\")) {
            return false;
        }
    }

    for name in PROTECTED_NAMES {
        let name = name.to_lowercase();
        if normalized.contains(&format!("\\{name}\\")) || normalized.ends_with(&format!("\\{name}"))
        {
            return false;
        }
    }

    true
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn expands_known_variables_and_keeps_unknown_ones() {
        std::env::set_var("NITROFLOW_TEST_VAR", "expanded");
        assert_eq!(expand_env("%NITROFLOW_TEST_VAR%\\Temp"), "expanded\\Temp");
        assert_eq!(
            expand_env("%NITROFLOW_MISSING_VAR%\\x"),
            "%NITROFLOW_MISSING_VAR%\\x"
        );
        assert_eq!(expand_env("no variables"), "no variables");
        assert_eq!(expand_env("trailing %"), "trailing %");
        std::env::remove_var("NITROFLOW_TEST_VAR");
    }

    #[test]
    fn expansion_is_case_insensitive() {
        std::env::set_var("NITROFLOW_CASE_VAR", "value");
        assert_eq!(expand_env("%nitroflow_case_var%"), "value");
        std::env::remove_var("NITROFLOW_CASE_VAR");
    }

    #[test]
    fn env_or_falls_back_when_unset() {
        assert_eq!(env_or("NITROFLOW_DEFINITELY_UNSET", "fallback"), "fallback");
    }

    #[test]
    fn temp_dir_is_absolute() {
        assert!(temp_dir().is_absolute());
    }

    #[test]
    #[cfg(windows)]
    fn protected_paths_match_the_typescript_guard() {
        assert!(!is_path_safe("C:\\Windows\\System32"));
        assert!(!is_path_safe("C:\\Windows\\System32\\drivers\\etc"));
        assert!(!is_path_safe("C:/Windows/System32/config"));
        assert!(!is_path_safe("C:\\Windows\\inf\\x"));
        assert!(!is_path_safe("C:\\Program Files\\App"));
        assert!(!is_path_safe("C:\\Users\\someone\\Documents\\file.txt"));
        assert!(!is_path_safe("C:\\Users\\someone\\Desktop"));
    }

    #[test]
    #[cfg(windows)]
    fn cleanup_targets_are_safe() {
        assert!(is_path_safe("C:\\Windows\\Temp"));
        assert!(is_path_safe("C:\\Windows\\Prefetch"));
        assert!(is_path_safe("C:\\Windows\\SoftwareDistribution\\Download"));
        assert!(is_path_safe("C:\\Windows\\Logs"));
        // Segment boundaries: "inf" must not block "infrastructure".
        assert!(is_path_safe("C:\\Windows\\infrastructure"));
        assert!(is_path_safe("C:\\Users\\someone\\AppData\\Local\\Temp"));
        assert!(is_path_safe(
            "C:\\Users\\someone\\AppData\\Roaming\\Microsoft\\Windows\\Recent"
        ));
    }

    #[test]
    #[cfg(windows)]
    fn trailing_separators_and_case_are_normalised() {
        assert!(!is_path_safe("c:\\windows\\system32\\"));
        assert!(!is_path_safe("C:\\\\Windows\\\\System32"));
    }

    #[test]
    #[cfg(windows)]
    fn derived_folders_are_absolute() {
        assert!(startup_folder().is_absolute());
        assert!(startup_folder().ends_with("Startup"));
        assert!(!windir().is_empty());
        assert!(appdata().contains("AppData") || std::env::var("APPDATA").is_ok());
        assert!(!local_appdata().is_empty());
        assert!(!user_profile().is_empty());
    }

    #[test]
    #[cfg(windows)]
    fn category_templates_expand_like_cleanup_ts() {
        assert_eq!(
            expand_category_path("%WINDIR%\\Temp"),
            format!("{}\\Temp", windir())
        );
        assert_eq!(
            expand_category_path("%TEMP%"),
            temp_dir().display().to_string()
        );
        assert_eq!(
            expand_category_path("%APPDATA%\\Microsoft\\Windows\\Recent"),
            format!("{}\\Microsoft\\Windows\\Recent", appdata())
        );
        assert_eq!(
            expand_category_path("%LOCALAPPDATA%\\Microsoft\\Windows\\Explorer"),
            format!("{}\\Microsoft\\Windows\\Explorer", local_appdata())
        );
        // %LOCALAPPDATA% must not be corrupted by the %APPDATA% replacement.
        assert!(!expand_category_path("%LOCALAPPDATA%").contains('%'));
        assert_eq!(
            expand_category_path("%windir%\\Logs"),
            format!("{}\\Logs", windir())
        );
    }
}
