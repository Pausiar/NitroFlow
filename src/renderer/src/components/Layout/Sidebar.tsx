import { useAppStore } from '../../store/app.store'
import type { Page } from '../../store/app.store'
import {
  LayoutDashboard,
  Trash2,
  Cpu,
  Rocket,
  Bot,
  Zap,
  Settings,
  Clock,
  Gamepad2,
  SlidersHorizontal,
  ListChecks,
  MonitorSmartphone,
  MemoryStick,
  Network,
  Gauge,
  Timer
} from 'lucide-react'
import type { LucideIcon } from 'lucide-react'

const navGroups: { label: string; items: { id: Page; label: string; icon: LucideIcon }[] }[] = [
  {
    label: 'Sistema',
    items: [
      { id: 'dashboard', label: 'Panel', icon: LayoutDashboard },
      { id: 'optimizer', label: 'Optimización', icon: Zap },
      { id: 'processes', label: 'Procesos', icon: Cpu },
      { id: 'cleanup', label: 'Limpieza', icon: Trash2 },
      { id: 'startup', label: 'Inicio', icon: Rocket },
      { id: 'ai', label: 'Asistente IA', icon: Bot }
    ]
  },
  {
    label: 'Centros',
    items: [
      { id: 'gaming', label: 'Gaming', icon: Gamepad2 },
      { id: 'tweaks', label: 'Tweaks Windows', icon: SlidersHorizontal },
      { id: 'processes-pro', label: 'Procesos avanzado', icon: ListChecks },
      { id: 'hardware', label: 'Hardware', icon: MonitorSmartphone },
      { id: 'memory', label: 'Memoria', icon: MemoryStick },
      { id: 'network', label: 'Red', icon: Network },
      { id: 'benchmark', label: 'Benchmark', icon: Gauge },
      { id: 'latency', label: 'Latencia', icon: Timer }
    ]
  }
]

const bottomItems = [
  { id: 'history', label: 'Historial', icon: Clock },
  { id: 'settings', label: 'Ajustes', icon: Settings }
] as const

function NavButton({ id, label, icon: Icon }: { id: Page; label: string; icon: LucideIcon }) {
  const { currentPage, setPage } = useAppStore()
  const active = currentPage === id

  return (
    <button
      type="button"
      onClick={() => setPage(id)}
      aria-current={active ? 'page' : undefined}
      className={`relative flex h-8 w-full items-center gap-2.5 rounded-fluent px-3 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 ${
        active
          ? 'bg-fluent-card font-medium text-fluent-text'
          : 'text-fluent-textMuted hover:bg-fluent-card/60 hover:text-fluent-text'
      }`}
    >
      {active && (
        <span className="absolute bottom-1.5 left-0 top-1.5 w-0.5 rounded-full bg-fluent-accent" />
      )}
      <Icon size={15} className={active ? 'text-fluent-accent' : undefined} />
      {label}
    </button>
  )
}

export function Sidebar() {
  return (
    <aside className="flex w-56 flex-shrink-0 flex-col border-r border-fluent-border bg-fluent-surface py-2">
      <nav
        aria-label="Navegación principal"
        className="flex-1 space-y-3 overflow-y-auto px-2 [scrollbar-width:thin]"
      >
        {navGroups.map((group) => (
          <div key={group.label}>
            <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-fluent-textMuted">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => (
                <NavButton key={item.id} {...item} />
              ))}
            </div>
          </div>
        ))}
      </nav>

      <div className="mt-2 space-y-0.5 border-t border-fluent-border px-2 pt-2">
        {bottomItems.map((item) => (
          <NavButton key={item.id} {...item} />
        ))}
      </div>
    </aside>
  )
}