import { useAppStore } from '../../store/app.store'
import type { Page } from '../../store/app.store'
import { Trash2, Rocket, Bot, Zap } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const ACTIONS: { icon: LucideIcon; label: string; desc: string; page: Page }[] = [
  {
    icon: Trash2,
    label: 'Limpiar sistema',
    desc: 'Archivos temporales y caché',
    page: 'cleanup'
  },
  {
    icon: Zap,
    label: 'Optimizar sistema',
    desc: 'Rendimiento y ajustes avanzados',
    page: 'optimizer'
  },
  {
    icon: Rocket,
    label: 'Gestionar inicio',
    desc: 'Programas en arranque',
    page: 'startup'
  },
  {
    icon: Bot,
    label: 'Diagnóstico IA',
    desc: 'Análisis inteligente',
    page: 'ai'
  }
]

export function QuickActions() {
  const { setPage } = useAppStore()

  return (
    <section>
      <h2 className="text-xs font-semibold uppercase tracking-wide text-fluent-textMuted">
        Acciones rápidas
      </h2>
      <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-4">
        {ACTIONS.map(({ icon: Icon, label, desc, page }) => (
          <button
            key={page}
            type="button"
            onClick={() => setPage(page)}
            className="group flex items-center gap-3 rounded-fluent border border-fluent-border bg-fluent-surface px-3 py-2.5 text-left transition-colors duration-150 hover:bg-fluent-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50"
          >
            <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-fluent bg-fluent-card text-fluent-textMuted transition-colors duration-150 group-hover:bg-fluent-accent/10 group-hover:text-fluent-accent">
              <Icon size={16} strokeWidth={1.75} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-fluent-text">{label}</span>
              <span className="block truncate text-xs text-fluent-textMuted" title={desc}>
                {desc}
              </span>
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}