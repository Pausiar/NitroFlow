import { useState } from 'react'
import { Database, Trash2 } from 'lucide-react'
import { Tabs } from '../ui/Tabs'
import { Cleanup } from './Cleanup'
import { Registry } from '../Registry/Registry'

const TABS = [
  { id: 'files', label: 'Archivos', icon: Trash2 },
  { id: 'registry', label: 'Registro', icon: Database }
]

export function CleanupSection() {
  const [tab, setTab] = useState('files')

  return (
    <div className="space-y-4">
      <Tabs tabs={TABS} active={tab} onChange={setTab} />
      {tab === 'files' ? <Cleanup /> : <Registry />}
    </div>
  )
}