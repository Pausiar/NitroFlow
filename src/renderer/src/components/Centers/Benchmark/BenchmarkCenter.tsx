import { useEffect, useState } from 'react'
import { AlertTriangle, Cpu, HardDrive, MemoryStick, Monitor, Activity } from 'lucide-react'
import type { RustMemoryInfo, RustSystemInfo } from '../../../../../shared/types'
import { formatBytes } from '../../../lib/format'
import { PageHeader } from '../../ui/PageHeader'
import { Tabs } from '../../ui/Tabs'
import { unwrapRustResult } from './core'
import { DiskBenchmarkPanel } from './DiskBenchmarkPanel'
import { FrameAnalysisPanel } from './FrameAnalysisPanel'

type Tab = 'disk' | 'frames'

const TABS = [
  { id: 'disk', label: 'Disco', icon: HardDrive },
  { id: 'frames', label: 'Fluidez de la interfaz', icon: Activity }
]

export function BenchmarkCenter() {
  const [tab, setTab] = useState<Tab>('disk')
  const [system, setSystem] = useState<RustSystemInfo | null>(null)
  const [memory, setMemory] = useState<RustMemoryInfo | null>(null)
  const [coreError, setCoreError] = useState<string | null>(null)
  const [loadingContext, setLoadingContext] = useState(true)

  useEffect(() => {
    let cancelled = false
    const load = async () => {
      try {
        const [sys, mem] = await Promise.all([
          window.electronAPI?.rust.systemInfo(),
          window.electronAPI?.rust.memoryInfo()
        ])
        if (cancelled) return
        setSystem(unwrapRustResult(sys))
        setMemory(unwrapRustResult(mem))
      } catch (err) {
        if (!cancelled) setCoreError(err instanceof Error ? err.message : String(err))
      } finally {
        if (!cancelled) setLoadingContext(false)
      }
    }
    void load()
    return () => {
      cancelled = true
    }
  }, [])

  return (
    <div className="space-y-5">
      <PageHeader
        title="Benchmarks"
        description="Medidas reales: disco secuencial a través del núcleo Rust y fluidez de la propia interfaz."
      />

      {loadingContext ? (
        <p className="text-xs text-fluent-textMuted">Cargando contexto del sistema…</p>
      ) : coreError ? (
        <div className="flex items-start gap-2 rounded-fluent border border-fluent-warning/30 bg-fluent-warning/10 p-3 text-xs text-fluent-warning">
          <AlertTriangle size={14} className="mt-0.5 flex-shrink-0" />
          <p>
            El núcleo Rust no está disponible ({coreError}). El benchmark de disco necesita el
            sidecar y no puede ejecutarse; el análisis de frames de la interfaz funciona sin él.
          </p>
        </div>
      ) : (
        system &&
        memory && (
          <div className="card flex flex-wrap items-center gap-x-5 gap-y-2 py-3 text-xs text-fluent-textMuted">
            <span className="inline-flex min-w-0 items-center gap-1.5">
              <Cpu size={13} className="flex-shrink-0" />
              <span className="truncate text-fluent-text" title={system.cpu.model}>
                {system.cpu.model}
              </span>
              <span className="flex-shrink-0">
                · {system.cpu.cores} núcleos / {system.cpu.threads} hilos
              </span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <MemoryStick size={13} className="flex-shrink-0" />
              RAM: <span className="text-fluent-text">{formatBytes(memory.availableBytes)}</span>{' '}
              libres de {formatBytes(memory.totalBytes)}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <Monitor size={13} className="flex-shrink-0" />
              {system.os.caption} (build {system.os.build})
            </span>
          </div>
        )
      )}

      <Tabs tabs={TABS} active={tab} onChange={(id) => setTab(id as Tab)} />

      {/* Both panels stay mounted so session history and results survive tab
          switches; a measurement keeps running even while its tab is hidden. */}
      <div className={tab === 'disk' ? 'space-y-4' : 'hidden'}>
        <DiskBenchmarkPanel coreError={coreError} />
      </div>
      <div className={tab === 'frames' ? 'space-y-4' : 'hidden'}>
        <FrameAnalysisPanel />
      </div>
    </div>
  )
}