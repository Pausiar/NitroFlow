import { useEffect, useRef, useState } from 'react'
import { AlertTriangle, Info, ShieldAlert, X, Loader2 } from 'lucide-react'
import { useAppStore } from '../../store/app.store'
import { Button, IconButton } from '../ui/Button'

/**
 * Global, NitroFlow-styled confirmation modal.
 *
 * Rendered once at the app root. Any component can trigger it via
 * `useAppStore().requestConfirm({ ... })`, which resolves to a boolean.
 * Replaces native `window.confirm`/`alert` dialogs so confirmations match
 * the app's premium dark + electric-blue look.
 */
export function ConfirmDialog() {
  const confirmDialog = useAppStore((s) => s.confirmDialog)
  const resolveConfirm = useAppStore((s) => s.resolveConfirm)
  const [working, setWorking] = useState(false)
  const confirmBtnRef = useRef<HTMLDivElement>(null)
  const dialogRef = useRef<HTMLDivElement>(null)

  // Reset the loading state whenever a new dialog opens.
  useEffect(() => {
    setWorking(false)
    if (confirmDialog) {
      const previous = document.activeElement as HTMLElement | null
      // Move focus to the primary action for keyboard users. The kit Button does
      // not forward refs, so reach the real button through its wrapper.
      const t = setTimeout(() => confirmBtnRef.current?.querySelector('button')?.focus(), 0)
      return () => {
        clearTimeout(t)
        previous?.focus()
      }
    }
    return undefined
  }, [confirmDialog])

  useEffect(() => {
    if (!confirmDialog) return undefined

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        resolveConfirm(false)
      }
      if (event.key === 'Tab') {
        // Minimal focus trap within the dialog.
        const focusables = dialogRef.current?.querySelectorAll<HTMLElement>(
          'button, [href], input, textarea, [tabindex]:not([tabindex="-1"])'
        )
        if (!focusables || focusables.length === 0) return
        const first = focusables[0]
        const last = focusables[focusables.length - 1]
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault()
          first.focus()
        }
      }
    }

    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmDialog, resolveConfirm])

  if (!confirmDialog) return null

  const { title, description, confirmLabel, cancelLabel, variant = 'info' } = confirmDialog

  const accent = {
    danger: { ring: 'border-fluent-error/30', icon: 'text-fluent-error bg-fluent-error/10', Icon: ShieldAlert },
    warning: { ring: 'border-fluent-warning/30', icon: 'text-fluent-warning bg-fluent-warning/10', Icon: AlertTriangle },
    info: { ring: 'border-fluent-accent/30', icon: 'text-fluent-accent bg-fluent-accent/10', Icon: Info }
  }[variant]

  const confirmVariant = variant === 'danger' ? 'danger' : 'primary'
  // The kit has no warning variant, so tint the primary button instead.
  const confirmClass =
    variant === 'warning' ? 'border-transparent bg-fluent-warning hover:bg-fluent-warning/85' : ''

  const handleConfirm = () => {
    setWorking(true)
    // Allow the spinner to paint before the (possibly sync) resolver runs.
    requestAnimationFrame(() => resolveConfirm(true))
  }

  const Icon = accent.Icon

  return (
    <div
      className="fixed inset-0 z-[100] flex items-center justify-center bg-fluent-bg/80 p-4 animate-fade-in"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) resolveConfirm(false)
      }}
    >
      <div
        ref={dialogRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={description ? 'confirm-desc' : undefined}
        className={`titlebar-no-drag w-full max-w-md overflow-hidden rounded-fluentLg border ${accent.ring} bg-fluent-surface shadow-fluentLg`}
      >
        <div className="flex items-start gap-3 p-5">
          <span
            className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-fluent ${accent.icon}`}
          >
            <Icon size={18} />
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 id="confirm-title" className="text-base font-semibold leading-snug text-fluent-text">
              {title}
            </h2>
            {description && (
              <p id="confirm-desc" className="mt-1 text-sm leading-relaxed text-fluent-textMuted">
                {description}
              </p>
            )}
          </div>
          <IconButton
            label="Cerrar"
            onClick={() => resolveConfirm(false)}
            className="-mr-1 -mt-1 flex-shrink-0"
          >
            <X size={16} />
          </IconButton>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-fluent-border bg-fluent-card px-5 py-3">
          <Button onClick={() => resolveConfirm(false)} disabled={working}>
            {cancelLabel ?? 'Cancelar'}
          </Button>
          <div ref={confirmBtnRef}>
            <Button
              variant={confirmVariant}
              className={confirmClass}
              onClick={handleConfirm}
              disabled={working}
            >
              {working && <Loader2 size={14} className="animate-spin" />}
              {confirmLabel ?? 'Aceptar'}
            </Button>
          </div>
        </div>
      </div>
    </div>
  )
}
