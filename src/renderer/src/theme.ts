const THEME_MIRROR_KEY = 'nitroflow.darkMode'

function readMirroredTheme(): boolean | null {
  try {
    const value = window.localStorage.getItem(THEME_MIRROR_KEY)
    return value === null ? null : value === 'true'
  } catch {
    return null
  }
}

export function applyTheme(darkMode: boolean): void {
  document.documentElement.classList.toggle('dark', darkMode)
  try {
    window.localStorage.setItem(THEME_MIRROR_KEY, String(darkMode))
  } catch {
    // Storage may be unavailable; the persisted IPC value still corrects the theme on load.
  }
}

// Settings arrive over IPC after mount, so the mirror is what lets the first
// painted frame use the theme the user chose instead of flashing the default.
export function applyInitialTheme(defaultDarkMode = true): void {
  applyTheme(readMirroredTheme() ?? defaultDarkMode)
}