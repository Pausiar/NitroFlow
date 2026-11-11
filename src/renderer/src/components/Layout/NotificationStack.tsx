import { useEffect } from 'react'
import { useAppStore } from '../../store/app.store'
import type { Notification } from '../../store/app.store'
import { CheckCircle, AlertCircle, AlertTriangle, Info, X } from 'lucide-react'
import { IconButton } from '../ui/Button'

const icons = {
  success: CheckCircle,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info
}

const tones = {
  success: { chip: 'bg-fluent-success/10 text-fluent-success', edge: 'border-l-fluent-success' },
  error: { chip: 'bg-fluent-error/10 text-fluent-error', edge: 'border-l-fluent-error' },
  warning: { chip: 'bg-fluent-warning/10 text-fluent-warning', edge: 'border-l-fluent-warning' },
  info: { chip: 'bg-fluent-info/10 text-fluent-info', edge: 'border-l-fluent-info' }
}

export function NotificationStack() {
  const notifications = useAppStore((s) => s.notifications)
  const removeNotification = useAppStore((s) => s.removeNotification)

  if (notifications.length === 0) return null

  return (
    <div
      role="region"
      aria-label="Notificaciones"
      aria-live="polite"
      className="fixed bottom-4 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      {notifications.map((n) => (
        <NotificationItem key={n.id} notification={n} onClose={removeNotification} />
      ))}
    </div>
  )
}

// Each toast owns its timer: a shared effect keyed on the whole array would keep
// resetting the countdown and only ever dismiss the newest one.
function NotificationItem({
  notification,
  onClose
}: {
  notification: Notification
  onClose: (id: string) => void
}) {
  const { id, type, message } = notification
  const Icon = icons[type]
  const tone = tones[type]

  useEffect(() => {
    const timer = setTimeout(() => onClose(id), 5000)
    return () => clearTimeout(timer)
  }, [id, onClose])

  return (
    <div
      role={type === 'error' ? 'alert' : undefined}
      className={`flex items-start gap-2.5 rounded-fluent border border-l-2 border-fluent-border ${tone.edge} bg-fluent-surface p-2.5 shadow-fluentLg animate-fade-in`}
    >
      <span
        className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-fluent ${tone.chip}`}
      >
        <Icon size={14} />
      </span>
      <p className="min-w-0 flex-1 break-words pt-0.5 text-sm leading-snug text-fluent-text">
        {message}
      </p>
      <IconButton
        label="Cerrar notificación"
        onClick={() => onClose(id)}
        className="-mr-1 -mt-1 flex-shrink-0"
      >
        <X size={14} />
      </IconButton>
    </div>
  )
}
