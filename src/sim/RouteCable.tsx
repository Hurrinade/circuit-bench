import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { ends, installError, sections, type Cable, type End, type Wiring } from './cables'
import { HoldButton } from './CutScene'
import type { Route } from './installation'
import { formatLength, parseDecimal } from './model'

type Props = {
  route: Route
  wiring: Wiring
  length: number
  save: (cable: Cable) => void
  remove: () => void
  open: (end: End) => void
}

export function RouteCable({ route, wiring, length, save, remove, open }: Props) {
  const [section, setSection] = useState<Cable['section']>(1.5)
  const [tails, setTails] = useState({ from: '20', to: '20' })
  const [progress, setProgress] = useState(0)
  const tail = (end: End) => ({ tail: parseDecimal(tails[end]) / 100, stripped: false, seats: {} })
  const cable = route.cable ?? { section, from: tail('from'), to: tail('to') }
  const total = length + cable.from.tail + cable.to.tail
  const error = !route.cable && installError(wiring, route, cable)
  const label = (end: End) => wiring.devices.find(d => d.id === route[end])?.label

  if (route.cable) return <>
    <p className="font-mono text-success">3 × {cable.section} mm² · {formatLength(total)} installed</p>
    <div className="flex flex-wrap gap-2">
      {ends.map(end => <Button key={end} className="min-w-0 flex-1 px-2 text-xs" onClick={() => open(end)}>
        <span className="truncate">Open {label(end)}</span>
      </Button>)}
    </div>
  </>

  return <>
    <Tabs value={String(section)} onValueChange={v => { setSection(v === '1.5' ? 1.5 : 2.5); setProgress(0) }}>
      <TabsList aria-label="Cable size" className="py-2">
        {sections.map(s => <TabsTrigger key={s} value={String(s)}>3 × {s} mm²</TabsTrigger>)}
      </TabsList>
    </Tabs>
    <div className="flex gap-2">
      {ends.map(end => <label key={end} className="grid min-w-0 flex-1 gap-1">
        <span className="truncate text-muted">{label(end)} tail (cm)</span>
        <Input inputMode="decimal" value={tails[end]} onFocus={e => e.target.select()}
          onChange={e => setTails({ ...tails, [end]: e.target.value })} />
      </label>)}
    </div>
    {error ? <p className="text-warning">{error}</p> : progress === 1 ?
      <Button onClick={() => save(cable)}>Cut from reel · {formatLength(total)}</Button> :
      <div className="flex items-center gap-2">
        <HoldButton disabled={false} label="Hold to pull" onProgress={setProgress} onFinish={() => setProgress(1)} />
        <span className="font-mono">{formatLength(length * progress)} / {formatLength(length)}</span>
      </div>}
    <Button variant="ghost" className="text-xs text-warning" onClick={remove}>Remove channel</Button>
  </>
}
