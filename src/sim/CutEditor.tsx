import { ArrowLeft, Drill, MousePointer2, Route, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { centre, channelPath, cutError, pathLength, withRecess, type Channel } from './cuts'
import { CutScene, HoldButton } from './CutScene'
import { nearestChannel, useTrace } from './useTrace'
import { CableEditor } from './CableEditor'
import { decimal, distance, formatLength, parseDecimal, samePoint, wallHeight, type Point, type Wall } from './model'
import { wallFaces, type Face, type Mount } from './mounts'
import { WallDrawing } from './OpeningEditor'
import type { Room } from './rooms'

type Props = {
  wall: Wall
  walls: Wall[]
  initial?: Mount
  rooms: Room[]
  start3d: boolean
  startCable: boolean
  onClose: () => void
  onDevices: () => void
  onSave: (wall: Wall) => void
}

const tools = [
  { id: 'select', label: 'Select', icon: MousePointer2 },
  { id: 'drill', label: 'Drill', icon: Drill },
  { id: 'channel', label: 'Channel', icon: Route },
] as const
type Tool = typeof tools[number]['id']

function drillSettings(m?: Mount) {
  return { size: decimal((m?.recess?.diameter ?? 0.068) * 1000), depth: decimal((m?.recess?.depth ?? 0.05) * 1000) }
}

export default function CutEditor({ wall, walls, rooms, initial, start3d, startCable, onSave, onClose, onDevices }: Props) {
  const length = distance(wall.a, wall.b)
  const faces = wallFaces(wall, length / 2, rooms)
  const [face, setFace] = useState(initial?.face ?? wall.mounts?.find(m => m.id === wall.channels?.[0]?.from)?.face
    ?? wall.mounts?.[0]?.face ?? faces.preferred)
  const [work, setWork] = useState(start3d)
  const devices = (wall.mounts ?? []).filter(m => m.face === face)
  const [tool, setTool] = useState<Tool>('drill')
  const [target, setTarget] = useState(initial?.id)
  const [via, setVia] = useState<Point[]>([])
  const [end, setEnd] = useState<string>()
  const [selected, setSelected] = useState<string>()
  const [drill, setDrill] = useState(() => drillSettings())
  const [groove, setGroove] = useState({ size: '25', depth: '20' })
  const [progress, setProgress] = useState(0)
  const [source, setSource] = useState(wall)
  const [message, setMessage] = useState('')
  const [cabling, setCabling] = useState(startCable)
  const mount = devices.find(m => m.id === target)
  const to = devices.find(m => m.id === end)
  const channels = wall.channels ?? []
  const saved = channels.find(c => c.id === selected)
  const drilling = tool === 'drill'
  const settings = drilling && mount?.recess ? drillSettings(mount) : drilling ? drill : groove
  const setSettings = drilling ? setDrill : setGroove
  const width = parseDecimal(settings.size) / 1000
  const depth = parseDecimal(settings.depth) / 1000
  const points = mount && !drilling ? [centre(mount), ...via, ...(to ? [centre(to)] : [])] : []
  const total = pathLength(points)
  const channel: Channel | undefined = tool === 'channel' && mount && to
    ? { id: '', from: mount.id, to: to.id, via, width, depth } : undefined
  const next = channel ? { ...wall, channels: [...channels, channel] }
    : drilling && mount ? withRecess(wall, mount, { diameter: width, depth }) : undefined
  const error = next && cutError(next, walls)
  const tracing = work && !!channel && !error
  const focused = work && drilling ? mount : undefined
  const height = wall.height ?? wallHeight
  function reset(mode: Tool, item?: Mount) {
    setTool(mode)
    setTarget(item?.id)
    setEnd(undefined)
    setSelected(undefined)
    setVia([])
    setProgress(0)
    setMessage('')
  }
  // An undo or a wall edit invalidates the in-progress tool position.
  if (source !== wall) {
    setSource(wall)
    reset(tool)
  }
  function apply() {
    if (!next || error) return
    onSave(channel ? { ...wall, channels: [...channels, { ...channel, id: crypto.randomUUID() }] } : next)
    reset(tool)
  }

  function undoPoint() {
    setMessage('')
    setProgress(0)
    if (end) setEnd(undefined)
    else if (via.length) setVia(via.slice(0, -1))
    else reset(tool)
  }

  function mark(p: Point, reach: number) {
    setMessage('')
    const hit = devices.reduce<Mount | undefined>((best, m) =>
      distance(centre(m), p) < (best ? distance(centre(best), p) : reach) ? m : best, undefined)
    if (tool === 'select') {
      // A short channel can fit entirely inside a device's touch radius.
      const pick = nearestChannel(wall, face, p, hit ? distance(centre(hit), p) * 0.75 : reach)
      if (!pick && hit) return reset('drill', hit)
      return setSelected(pick)
    }
    if (drilling || !mount) {
      if (hit) reset(tool, hit)
      return
    }
    if (to) return
    const last = points.at(-1)!
    if (hit) {
      if (hit === mount) return setMessage('Choose a different device.')
      const dest = centre(hit)
      if (samePoint(last, dest)) setVia(via.slice(0, -1))
      else if (dest.x !== last.x && dest.y !== last.y) setVia([...via, { x: dest.x, y: last.y }])
      setEnd(hit.id)
      return
    }
    if (p.x < 0 || p.x > length || p.y < 0 || p.y > height) return setMessage('Tap inside the wall.')
    const axis = Math.abs(p.x - last.x) > Math.abs(p.y - last.y) ? 'x' : 'y'
    const align = devices.map(m => centre(m)[axis]).sort((a,b) => Math.abs(a - p[axis]) - Math.abs(b - p[axis]))[0]
    const bend = { ...last, [axis]: Math.abs(align - p[axis]) < Math.min(0.08, reach) ? align : Math.round(p[axis] * 100) / 100 }
    if (!samePoint(last, bend)) setVia([...via, bend])
  }

  const { w, h, x, y, scale, path, traced, leg, events, viewBox } = useTrace({
    wall, face, points: tracing ? points : [], progress, setProgress, disabled: !!focused,
    onStart: () => setMessage(''), onFinish: apply,
    mark: (p, reach) => tracing ? setMessage('Start at the chaser and drag along the line.') : mark(p, reach),
  })

  const hint = !devices.length ? 'Place a device on this face first.'
    : tool === 'select' ? 'Tap a channel or device to inspect the cut.'
    : drilling ? mount?.recess ? mount.label + ' · Recess drilled'
      : mount ? 'On target · ' + mount.label : 'Tap a device to line up the drill.'
    : devices.length < 2 ? 'Place two devices on this face first.'
    : !mount ? 'Tap the first device.'
    : !to ? 'Tap bends, then the destination device.'
    : tracing ? 'Drag the chaser along the guide to ' + to.label + '.'
    : mount.label + ' → ' + to.label
  const remove = saved && !saved.cable ? { ...wall, channels: channels.filter(c => c !== saved) }
    : mount?.recess && drilling ? withRecess(wall, mount) : undefined

  if (cabling) return <CableEditor wall={wall} initial={initial} face={face} faces={faces} work={work}
    selected={saved} onSave={onSave} onClose={onClose} onFace={setFace} onWork={setWork}
    onCuts={() => { reset('select'); setCabling(false) }} />

  return <div className="flex h-full flex-col overflow-y-auto text-xs" onKeyDown={event => {
    if (event.key === 'Escape') {
      if (mount || saved) reset(tool)
      else onClose()
    }
  }}>
    <div className="flex flex-wrap items-center justify-between gap-1 border-b bg-surface px-2 py-1">
      <Button autoFocus variant="ghost" className="gap-1 px-1 text-xs" onClick={onClose}><ArrowLeft className="size-4" />Back</Button>
      <Button variant="ghost" className="px-1 text-xs" onClick={onDevices}>Devices</Button>
      <Button variant="ghost" className="px-1 text-xs text-accent" onClick={() => setCabling(true)}>Cable</Button>
      <Tabs value={String(face)} onValueChange={v => { reset(tool); setFace(v === '1' ? 1 : -1) }}>
        <TabsList aria-label="Cut face" className="gap-2">
          {([1,-1] as const).map(f => <TabsTrigger key={f} value={String(f)} className="data-[state=active]:text-accent">{faces[f]}</TabsTrigger>)}
        </TabsList>
      </Tabs>
    </div>
    <div className="flex flex-wrap items-center gap-1 border-b bg-surface px-1 py-1">
      {tools.map(({ id, label, icon: Icon }) => <Button key={id} variant="ghost" aria-pressed={tool === id}
        className="gap-1 px-1 text-xs aria-pressed:bg-accent/15 aria-pressed:text-accent @min-[30rem]:px-3"
        onClick={() => reset(id)}><Icon className="size-4 @max-[22rem]:hidden" />{work && id === 'channel' ? 'Chaser' : label}</Button>)}
      <Tabs value={work ? '3d' : '2d'} onValueChange={v => { setWork(v === '3d'); setProgress(0); setMessage('') }} className="ml-auto px-2">
        <TabsList aria-label="Cut view" className="gap-2">
          <TabsTrigger value="2d">2D</TabsTrigger><TabsTrigger value="3d">3D</TabsTrigger>
        </TabsList>
      </Tabs>
    </div>
    <div className="flex min-h-10 shrink-0 items-center justify-between gap-1 px-2">
      <span role="status" className={error || message ? 'text-warning' : 'text-muted'}>{error || message || hint}</span>
      {mount && <Button variant="ghost" className="shrink-0 gap-1 px-1 text-xs" onClick={undoPoint}><Undo2 className="size-4" />{drilling ? 'Back out' : 'Undo point'}</Button>}
    </div>
    <div className="relative min-h-40 flex-1">
      {work && <CutScene wall={wall} face={face} scale={scale}
        drill={focused && { focus: focused, diameter: error ? 0.068 : width, depth: error ? 0 : depth, fraction: progress }}
        chaser={traced.at(-1)} vertical={!!leg && points[leg].x === points[leg - 1].x} />}
      {!focused && <svg aria-label="Cut elevation" viewBox={viewBox}
        className="absolute inset-0 size-full cursor-crosshair touch-none select-none"
        {...events}>
        {!work && <WallDrawing width={w} height={h} length={length} scale={scale} openings={wall.openings ?? []} reverse={face === -1} />}
        {channels.map(c => {
          const route = channelPath(wall, c)
          return route?.face === face && (!work || c === saved) && <polyline key={c.id} points={path(route.points)}
            className={cn('fill-none', c === saved ? 'stroke-accent' : 'stroke-success')} strokeWidth={Math.max(3, c.width * scale)} />
        })}
        {!!points.length && <g className={cn(error ? 'text-warning' : 'text-accent')}>
          <polyline points={path(points)} stroke="currentColor" strokeDasharray={work ? '7 5' : undefined} strokeWidth="4" fill="none" />
          {points.slice(1).map((b, i) => {
            const a = points[i]
            return <g key={i}>
              {i < via.length && <rect x={x(b)-5} y={y(b)-5} width="10" height="10" stroke="currentColor" className="fill-background" />}
              {!work && distance(a,b)*scale > 90 && <text x={(x(a)+x(b))/2} y={(y(a)+y(b))/2 - 9} textAnchor="middle"
                className="fill-current stroke-viewport stroke-4 font-mono text-2xl [paint-order:stroke] @min-[29rem]:text-base">{formatLength(distance(a,b))}</text>}
            </g>
          })}
        </g>}
        {!!traced.length && <polyline points={path(traced)} strokeWidth="5" className="fill-none stroke-cabinet" />}
        {devices.map(m => {
          const p = centre(m)
          return <g key={m.id} transform={`translate(${x(p)} ${y(p)})`} className={cn('text-foreground', m.recess && 'text-success', (m === mount || m === to) && 'text-accent')}>
            <circle r="12" stroke="currentColor" strokeWidth="3" className={work && m.recess ? 'fill-none' : 'fill-background'} />
            {!m.recess && <path d="M-6 0H6M0 -6V6" stroke="currentColor" />}
            <text textAnchor="middle" y={y(p) < 30 ? 42 : -22} className="fill-current stroke-background stroke-[5] font-mono text-2xl [paint-order:stroke] @min-[29rem]:text-lg">{m.label}</text>
          </g>
        })}
      </svg>}
    </div>
    <div className="flex flex-wrap items-end gap-2 border-t bg-surface p-3">
      {saved && <span className="my-auto font-mono">{formatLength(pathLength(channelPath(wall, saved)!.points))} · {decimal(saved.width*1000)} × {decimal(saved.depth*1000)} mm</span>}
      {tool === 'select' && !saved && <span className="text-muted">{channels.filter(c => channelPath(wall,c)?.face === face).length} channels · {devices.filter(m => m.recess).length} recesses</span>}
      {tool !== 'select' && <>
        {(['size','depth'] as const).map(key => {
          const label = key === 'depth' ? 'Depth' : drilling ? 'Diameter' : 'Width'
          return <label key={key} className="grid min-w-20 flex-1 gap-1 text-muted">{label}
            <span className="relative">
              <Input aria-label={label} inputMode="decimal" value={settings[key]} readOnly={!!remove}
                onFocus={e => e.target.select()} onChange={e => { setSettings({ ...settings, [key]: e.target.value }); setProgress(0) }}
                className="px-2 pr-8 font-mono text-base @min-[42rem]:text-sm" />
              <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center">mm</span>
            </span>
          </label>
        })}
      </>}
      <div className="flex items-center gap-2 @max-[28rem]:w-full">
        {tool === 'channel' && <span className="font-mono">{formatLength(total)}</span>}
        {saved?.cable ? <Button className="text-xs" onClick={() => setCabling(true)}>Open cable</Button>
        : remove ? <Button variant="ghost" className="ml-auto gap-1 px-2 text-xs text-warning" onClick={() => onSave(remove)}>
          <Trash2 className="size-4" />Remove {saved ? 'channel' : 'recess'}
        </Button> : work && drilling ? <HoldButton key={[target, settings.size, settings.depth].join('/')} disabled={!next || !!error} onProgress={setProgress} onFinish={apply} />
          : tool !== 'select' && !work && <Button disabled={!next || !!error} className="flex-1 text-xs" onClick={apply}>
            {drilling ? 'Drill recess' : 'Cut channel'}
          </Button>}
        {tracing && <span className="ml-auto font-mono text-accent">{Math.floor(100 * progress / total)}% traced</span>}
      </div>
    </div>
  </div>
}
