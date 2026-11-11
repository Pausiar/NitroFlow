import { useEffect, useState } from 'react'
import { BrandLogo } from './BrandLogo'

export function TitleBar() {
  // Read the real version instead of hardcoding it, so it follows package.json.
  const [version, setVersion] = useState('')

  useEffect(() => {
    let mounted = true
    const request = window.electronAPI?.getAppVersion()
    request
      ?.then((value) => {
        if (mounted && typeof value === 'string' && value) setVersion(`v${value}`)
      })
      .catch(() => undefined)
    return () => {
      mounted = false
    }
  }, [])

  const handleMinimize = () => window.electronAPI?.minimize()
  const handleMaximize = () => window.electronAPI?.maximize()
  const handleClose = () => window.electronAPI?.close()

  return (
    <div className="titlebar-drag flex items-center justify-between h-10 bg-fluent-bg border-b border-fluent-border px-4 flex-shrink-0 select-none">
      <div className="flex items-center gap-2">
        <BrandLogo size={20} />
        {version && <span className="text-xs text-fluent-textMuted ml-1">{version}</span>}
      </div>

      <div className="titlebar-no-drag flex items-center gap-1">
        {/* Minimize */}
        <button
          onClick={handleMinimize}
          className="w-8 h-8 flex items-center justify-center rounded hover:bg-fluent-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
          aria-label="Minimizar"
        >
          <svg width="10" height="1" viewBox="0 0 10 1" fill="currentColor">
            <rect width="10" height="1" />
          </svg>
        </button>

        {/* Maximize */}
        <button
          onClick={handleMaximize}
          className="w-8 h-8 flex items-center justify-center rounded hover:bg-fluent-surface transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
          aria-label="Maximizar"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1">
            <rect x="0.5" y="0.5" width="9" height="9" />
          </svg>
        </button>

        {/* Close */}
        <button
          onClick={handleClose}
          className="w-8 h-8 flex items-center justify-center rounded hover:bg-fluent-error hover:text-fluent-onAccent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
          aria-label="Cerrar"
        >
          <svg width="10" height="10" viewBox="0 0 10 10" stroke="currentColor" strokeWidth="1.2">
            <line x1="0" y1="0" x2="10" y2="10" />
            <line x1="10" y1="0" x2="0" y2="10" />
          </svg>
        </button>
      </div>
    </div>
  )
}
