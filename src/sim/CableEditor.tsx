import { ArrowLeft, ChevronDown } from 'lucide-react'
import { use, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { WiringContext } from './WiringContext'
import { CableBench } from './CableBench'
import { ends, installError, runLength, sections, withCable, type Cable, type End } from './cables'
import { channelPath, centre, pathLength, type Channel } from './cuts'
import { CutScene } from './CutScene'
import { decimal, distance, formatLength, parseDecimal, type Wall } from './model'
import type { Face, Mount } from './mounts'
import { WallDrawing } from './OpeningEditor'
import { nearestChannel, useTrace } from './useTrace'

type Props = {
  wall: Wall
  initial?: Mount
  selected?: Channel
  face: Face
  faces: Record<Face, string>
  work: boolean
  onFace: (face: Face) => void
  onWork: (work: boolean) => void
  onSave: (wall: Wall) => void
  onClose: () => void
  onCuts: () => void
}

export function CableEditor({ wall, initial, selected, face, faces, work, onFace, onWork, onSave, onClose, onCuts }: Props) {
  const { wiring } = use(WiringContext)!
  const devices = (wall.mounts ?? []).filter(m => m.face === face)
  const channels = (wall.channels ?? []).filter(c => devices.some(m => m.id === c.from))
  const first = selected ?? channels.find(c => c.from === initial?.id || c.to === initial?.id) ?? channels[0]
  const [id, setId] = useState<string | undefined>(first?.id)
  const [bench, setBench] = useState<End | null>(null)
  const [section, setSection] = useState<Cable['section']>(2.5)
  const [tails, setTails] = useState({ from: '20', to: '20' })
  const [progress, setProgress] = useState(0)
  const [message, setMessage] = useState('')
  const channel = channels.find(c => c.id === id) ?? channels[0]
  const [source, setSource] = useState(channel)
  // Undo, redo and wall edits must never transfer an unfinished pull to a different route.
  if (source !== channel) {
    setSource(channel)
    setProgress(0)
    setMessage('')
    if (!channel?.cable || channel.id !== source?.id) setBench(null)
  }

  const installed = channel?.cable
  const points = channel ? channelPath(wall, channel)?.points ?? [] : []
  const total = pathLength(points)
  const draft: Cable = {
    section,
    from: { tail: parseDecimal(tails.from) / 100, stripped: false, seats: {} },
    to: { tail: parseDecimal(tails.to) / 100, stripped: false, seats: {} },
  }
  const error = channel && !installed && installError(wiring, channel, draft)
  const pulling = work && !!channel && !installed && !error
  const ready = !work || progress >= total
  const label = (id: string) => devices.find(m => m.id === id)?.label
  const title = (c: Channel) => label(c.from) + ' → ' + label(c.to)
  const length = channel && runLength(wall, channel, installed ?? draft)

  function pick(id?: string) {
    setId(id)
    setBench(null)
    setMessage('')
    setProgress(0)
  }

  const { w, h, x, y, scale, path, traced, events, viewBox } = useTrace({
    wall, face, points: pulling ? points : [], progress, setProgress,
    onStart: () => setMessage(''), onFinish: () => setProgress(total),
    mark(p, reach) {
      const hit = nearestChannel(wall, face, p, reach)
      if (!hit) return
      if (hit !== channel?.id) return pick(hit)
      if (installed) setBench(distance(p, points[0]) < distance(p, points.at(-1)!) ? 'from' : 'to')
      else if (pulling && !ready) setMessage('Drag from the blue tip along the guide.')
    },
  })

  if (bench && installed) return <CableBench channel={channel} cable={installed} initial={bench} length={length} onBack={() => setBench(null)} />

  const hint = !channel ? 'Cut a channel between devices on this face first.'
    : installed ? 'Open either end to strip, wire or check the cable.'
    : !work ? 'Tap a channel and set the extra length at each end.'
    : ready ? 'Cable pulled. Set the tails and cut it from the reel.'
    : 'Drag the blue tip along the channel.'
  const tip = traced.at(-1)
  return <div className="flex h-full flex-col overflow-y-auto text-xs" onKeyDown={e => {
    if (e.key === 'Escape') progress ? pick(channel?.id) : onClose()
  }}>
    <div className="flex flex-wrap items-center justify-between gap-1 border-b bg-surface px-2 py-1">
      <Button variant="ghost" className="gap-1 px-1 text-xs" onClick={onClose}><ArrowLeft className="size-4" />Back</Button>
      <Button variant="ghost" className="px-1 text-xs" onClick={onCuts}>Cuts</Button>
      <strong className="text-accent">Cable</strong>
      <Tabs value={String(face)} onValueChange={v => { pick(); onFace(v === '1' ? 1 : -1) }}>
        <TabsList aria-label="Cable face" className="gap-2">
          {([1,-1] as const).map(f => <TabsTrigger key={f} value={String(f)} className="data-[state=active]:text-accent">{faces[f]}</TabsTrigger>)}
        </TabsList>
      </Tabs>
    </div>
    <div className="flex min-h-11 shrink-0 items-center gap-2 border-b bg-surface px-2">
      {channel && <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" aria-label="Choose channel" className="min-w-0 px-1 font-mono text-xs text-foreground">
            <span className="truncate">{title(channel)}</span><ChevronDown className="size-3 shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>{channels.map(c => <DropdownMenuItem key={c.id} onSelect={() => pick(c.id)}>
          <span className="max-w-40 truncate">{title(c)}</span><span className="ml-auto text-xs text-muted">{c.cable ? 'Installed' : 'Empty'}</span>
        </DropdownMenuItem>)}</DropdownMenuContent>
      </DropdownMenu>}
      {channel && <span className="shrink-0 font-mono text-muted">{formatLength(total)}</span>}
      <Tabs value={work ? '3d' : '2d'} onValueChange={v => { pick(channel?.id); onWork(v === '3d') }} className="ml-auto px-1">
        <TabsList aria-label="Cable view" className="gap-2"><TabsTrigger value="2d">2D</TabsTrigger><TabsTrigger value="3d">3D</TabsTrigger></TabsList>
      </Tabs>
    </div>
    <div role="status" className={cn('px-3 py-2 text-muted', (message || error) && 'text-warning')}>{error || message || hint}</div>
    <div className="relative min-h-44 flex-1">
      {work && <CutScene wall={wall} face={face} scale={scale} pull={pulling ? { traced, section, progress } : undefined} />}
      <svg aria-label="Cable elevation" viewBox={viewBox} {...events} className="absolute inset-0 size-full cursor-pointer touch-none select-none">
        {!work && <WallDrawing width={w} height={h} length={distance(wall.a, wall.b)} scale={scale} openings={wall.openings ?? []} reverse={face === -1} />}
        {channels.map(c => {
          const route = channelPath(wall, c)
          if (!route) return null
          return <polyline key={c.id} points={path(route.points)} strokeLinejoin="round" strokeWidth={c === channel ? 5 : 3}
            strokeDasharray={work && !c.cable ? '7 6' : undefined}
            className={cn('fill-none stroke-muted', c.cable && 'stroke-success', channel === c && 'stroke-accent', channel === c && work && !!installed && 'stroke-transparent', channel === c && !!error && 'stroke-warning')} />
        })}
        {tip && <polyline points={path(traced)} strokeWidth="5" className="fill-none stroke-plastic" />}
        {!work && channel && !error && ends.map((end, i) => {
          const p = i ? points.at(-1) : points[0]
          if (!p) return null
          const dx = x(p) < 70 ? 1 : x(p) > w - 70 ? -1 : x(p) < w / 2 ? -1 : 1
          const dy = y(p) > h / 2 ? -1 : 1
          const tail = (installed ?? draft)[end].tail
          const size = Math.min(68, Math.max(32, tail * scale * 1.8))
          return <g key={end} transform={`translate(${x(p)} ${y(p)})`}>
            <path d={`M0 0 q${dx * size} ${dy * size * 0.4} ${dx * size / 2} ${dy * size}`} strokeDasharray="5 4" strokeWidth="3" className="fill-none stroke-accent" />
            <text x={dx * 45} y={dy * (size + 22)} textAnchor="middle" className="fill-accent stroke-viewport stroke-4 font-mono text-2xl [paint-order:stroke] @min-[29rem]:text-base">{decimal(tail * 100)} cm</text>
          </g>
        })}
        {devices.map(m => {
          const p = centre(m)
          return <g key={m.id} transform={`translate(${x(p)} ${y(p)})`}>
            <circle r="11" strokeWidth="3" className="fill-background stroke-accent" />
            <text textAnchor="middle" y={y(p) < 30 ? 40 : -20} className="fill-foreground stroke-background stroke-[5] font-mono text-2xl [paint-order:stroke] @min-[29rem]:text-lg">{m.label}</text>
          </g>
        })}
        {tip && <g transform={`translate(${x(tip)} ${y(tip)})`}>
          <circle r="15" className="fill-accent stroke-background" strokeWidth="3" /><circle r="5" className="fill-background" />
        </g>}
      </svg>
    </div>
    {channel && (installed ? <div className="flex flex-wrap items-center gap-2 border-t bg-surface p-3">
      <span className="mr-auto font-mono @max-[32rem]:basis-full">3 × {installed.section} mm² · {formatLength(length)} installed</span>
      {ends.map(end => <Button key={end} className="min-w-0 flex-1 px-2 text-xs @min-[32rem]:max-w-40" onClick={() => setBench(end)}>
        <span className="truncate">Open {label(channel[end])}</span>
      </Button>)}
    </div> : <div className="flex flex-wrap items-end gap-2 border-t bg-surface p-3">
      <div className="grid gap-1 text-muted @max-[32rem]:basis-full">Cable
        <DropdownMenu>
          <DropdownMenuTrigger asChild><Button variant="outline" aria-label="Cable size" className="justify-between font-mono text-xs text-foreground">
            3 × {section} mm²<ChevronDown className="size-3" />
          </Button></DropdownMenuTrigger>
          <DropdownMenuContent>{sections.map(size => <DropdownMenuItem key={size} onSelect={() => { setSection(size); setProgress(0) }}>
            3 × {size} mm²
          </DropdownMenuItem>)}</DropdownMenuContent>
        </DropdownMenu>
      </div>
      {ends.map(end => <label key={end} className="grid min-w-20 flex-1 gap-1 text-muted">
        <span className="truncate">{label(channel[end])} tail</span>
        <span className="relative">
          <Input aria-label={label(channel[end]) + ' tail'} inputMode="decimal" value={tails[end]}
            onFocus={e => e.target.select()} onChange={e => setTails({ ...tails, [end]: e.target.value })}
            className="px-2 pr-8 font-mono text-base @min-[32rem]:text-sm" />
          <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center">cm</span>
        </span>
      </label>)}
      {work && !ready ? <div className="flex items-center justify-between gap-2 @max-[32rem]:basis-full">
        <span className="font-mono">{formatLength(progress)} / {formatLength(total)}</span>
        <Button className="px-2 text-xs" variant="outline" disabled={!progress} onClick={() => pick(channel.id)}>Release cable</Button>
      </div> : <Button className="text-xs @max-[32rem]:w-full" disabled={!!error}
        onClick={() => { if (!error) onSave(withCable(wall, channel, draft)) }}>
        {work ? 'Cut from reel' : 'Install'} {!error && formatLength(length)}
      </Button>}
    </div>)}
  </div>
}
