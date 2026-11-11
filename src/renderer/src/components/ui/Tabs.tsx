import { useRef } from 'react'
import type { LucideIcon } from 'lucide-react'

export interface TabItem {
  id: string
  label: string
  icon?: LucideIcon
}

interface Props {
  tabs: TabItem[]
  active: string
  onChange: (id: string) => void
  className?: string
}

export function Tabs({ tabs, active, onChange, className = '' }: Props) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])

  const focusTab = (index: number) => {
    const next = (index + tabs.length) % tabs.length
    onChange(tabs[next].id)
    refs.current[next]?.focus()
  }

  return (
    <div
      role="tablist"
      className={`flex w-fit gap-1 rounded-fluent border border-fluent-border bg-fluent-surface p-1 ${className}`}
    >
      {tabs.map((tab, i) => {
        const selected = tab.id === active
        return (
          <button
            key={tab.id}
            ref={(el) => {
              refs.current[i] = el
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => onChange(tab.id)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault()
                focusTab(i + 1)
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault()
                focusTab(i - 1)
              } else if (e.key === 'Home') {
                e.preventDefault()
                focusTab(0)
              } else if (e.key === 'End') {
                e.preventDefault()
                focusTab(tabs.length - 1)
              }
            }}
            className={`inline-flex h-7 items-center gap-1.5 rounded px-2.5 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-fluent-accent/50 ${
              selected
                ? 'bg-fluent-accent text-fluent-onAccent'
                : 'text-fluent-textMuted hover:bg-fluent-card hover:text-fluent-text'
            }`}
          >
            {tab.icon && <tab.icon size={13} />}
            {tab.label}
          </button>
        )
      })}
    </div>
  )
}