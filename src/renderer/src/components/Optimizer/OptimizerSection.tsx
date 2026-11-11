import { useState } from 'react'
import { Gauge, SlidersHorizontal } from 'lucide-react'
import { Tabs } from '../ui/Tabs'
import { Optimizer } from './Optimizer'
import { ProOptimizer } from '../ProOptimizer/ProOptimizer'

const TABS = [
  { id: 'performance', label: 'Rendimiento', icon: Gauge },
  { id: 'advanced', label: 'Ajustes avanzados', icon: SlidersHorizontal }
]

export function OptimizerSection() {
  const [tab, setTab] = useState('performance')

  return (
    <div className="space-y-4">
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === 'performance' ? <Optimizer /> : <ProOptimizer />}
    </div>
  )
}