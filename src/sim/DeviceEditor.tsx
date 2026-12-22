import { ArrowLeft, Plug, SquareMinus, SquareX, Trash2, X } from 'lucide-react'
import { useRef, useState, type PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { cutError, linked } from './cuts'
import { decimal, distance, parseDecimal, wallHeight, type Wall } from './model'
import { wallFaces, fittings, mountError, newMount, snapMount, type Mount, type MountKind } from './mounts'
import { WallDrawing } from './OpeningEditor'
import type { Room } from './rooms'

export const deviceTools = [
  { id: 'outlet', label: 'Socket', icon: Plug },
  { id: 'switch', label: 'Switch', icon: SquareMinus },
  { id: 'junction', label: 'Junction', icon: SquareX },
] as const

type Props = {
  wall: Wall
  walls: Wall[]
  rooms: Room[]
  initial?: Mount
  elevation?: boolean
  onToggle: () => void
  onCuts: (device?: Mount, cable?: boolean) => void
  onClose: () => void
  onSave: (item: Mount) => void
  onDelete: (item: Mount) => void
}

function fields(item: Mount) {
  return { item, along: decimal(item.offset * 100), above: decimal(item.height * 100), label: item.label }
}

export function DeviceEditor({ wall, walls, rooms, initial, elevation, onToggle, onCuts, onClose, onSave, onDelete }: Props) {
  const centre = distance(wall.a, wall.b) / 2
  function fresh(kind: MountKind, face: Mount['face']) {
    return newMount(kind, walls, face, centre)
  }
  function draft() {
    const face = wallFaces(wall, centre, rooms).preferred
    return { wall, ...fields(initial ?? fresh('outlet', face)) }
  }
  const [edit, setEdit] = useState(draft)
  if (wall !== edit.wall) setEdit(draft())
  const { item, along, above, label } = edit
  const base = fields(item)
  const next = {
    ...item, label: label.trim(),
    offset: along === base.along ? item.offset : parseDecimal(along) / 100,
    height: above === base.above ? item.height : parseDecimal(above) / 100,
  }
  const original = wall.mounts?.find(o => o.id === item.id)
  const moved = original && (original.face !== next.face || original.offset !== next.offset || original.height !== next.height)
  const unchanged = original && !moved && original.label === next.label
  const error = mountError(next, wall, walls) ?? (moved && linked(wall, original) ? 'Remove connected channels in Cuts before moving the device.'
    : cutError({ ...wall, mounts: [...(wall.mounts ?? []).filter(m => m.id !== next.id), next] }, walls))
  const preview = Number.isFinite(next.offset) && Number.isFinite(next.height) &&
    next.offset >= 0 && next.offset <= centre * 2 && next.height >= 0 && next.height <= (wall.height ?? wallHeight) ? next : item
  const faces = wallFaces(wall, preview.offset, rooms)
  const title = fittings[item.kind].name
  const faceTabs = <Tabs value={String(item.face)} onValueChange={v => setEdit({ ...edit, item: { ...item, face: v === '1' ? 1 : -1 } })}>
    <TabsList aria-label="Wall face" className="justify-around gap-3 text-xs">
      {([1,-1] as const).map(f => <TabsTrigger key={f} value={String(f)} className="whitespace-nowrap data-[state=active]:text-accent">{faces[f]}</TabsTrigger>)}
    </TabsList>
  </Tabs>
  const controls = <form aria-label={title + ' properties'} className={cn('flex shrink-0 flex-col gap-2 overflow-y-auto border-t bg-surface p-3 text-xs',
    elevation ? 'max-h-[50%]'
      : 'max-h-[61%] @min-[42rem]:max-h-full @min-[42rem]:w-60 @min-[42rem]:gap-4 @min-[42rem]:border-t-0 @min-[42rem]:border-l')}
    onSubmit={event => {
      event.preventDefault()
      if (!error && !unchanged) onSave(next)
    }}>
    {!elevation && <>
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        <Button variant="ghost" className="-my-2 px-1 text-xs text-accent" onClick={onToggle}>Wall elevation</Button>
        <Button variant="ghost" className="-my-2 px-1 text-xs text-accent" onClick={() => onCuts(original)}>Cuts</Button>
        <Button size="icon" variant="ghost" aria-label="Close device properties" className="-my-2 -mr-2 size-8" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <div className="flex min-h-7 items-center justify-between text-muted">Wall face{faceTabs}</div>
    </>}
    <div className={cn('grid grid-cols-2 gap-2', elevation ? '@min-[42rem]:grid-cols-[1fr_1fr_1fr_auto]' : '@min-[42rem]:grid-cols-1')}>
      {([['along','From wall start'],['above','Above floor'],['label','Label']] as const).map(([id, name]) =>
        <label key={id} className="grid gap-1 text-muted">{name}
          <span className="relative">
            <Input aria-label={name} inputMode={id === 'label' ? 'text' : 'decimal'} value={edit[id]} maxLength={24}
              onChange={event => setEdit({ ...edit, [id]: event.target.value })} onFocus={event => event.target.select()}
              className={cn('px-2 text-base @min-[42rem]:text-sm', id !== 'label' && 'pr-7 font-mono')} />
            {id !== 'label' && <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center">cm</span>}
          </span>
        </label>)}
      <div className="flex items-end gap-1">
        <Button type="submit" className="flex-1 px-2 text-xs" disabled={!!error || unchanged}>{original ? 'Apply' : 'Place ' + title.toLowerCase()}</Button>
        {original && <Button size="icon" variant="ghost" aria-label={'Delete ' + title.toLowerCase()} className="shrink-0 text-warning" onClick={() => onDelete(original)}><Trash2 className="size-4" /></Button>}
      </div>
    </div>
    {original && linked(wall, original) && <Button variant="outline" className="text-xs" onClick={() => onCuts(original, true)}>
      Cable · {original.label}
    </Button>}
    {error && <p role="alert" className="text-warning">{error}</p>}
  </form>
  if (!elevation) return controls
  return <div className="flex h-full flex-col" onKeyDown={event => { if (event.key === 'Escape') onClose() }}>
    <div className="flex flex-wrap items-center justify-between gap-1 border-b bg-surface px-2 py-1 text-xs">
      <Button autoFocus variant="ghost" className="gap-1 px-1 text-xs" onClick={onClose}><ArrowLeft className="size-4" />Back</Button>
      <Button variant="ghost" className="px-1 text-xs" onClick={onToggle}>Openings</Button>
      <Button variant="ghost" className="-my-2 px-1 text-xs text-accent" onClick={() => onCuts(original)}>Cuts</Button>
      {faceTabs}
    </div>
    <div className="flex gap-1 border-b bg-surface px-1 py-1">
      {deviceTools.map(({ id, icon: Icon }) => <Button key={id} variant="ghost" aria-pressed={id === item.kind && !original}
        className="gap-1 px-1 text-xs aria-pressed:bg-accent/15 aria-pressed:text-accent @min-[22rem]:px-2"
        onClick={() => setEdit({ wall, ...fields(fresh(id, item.face)) })}><Icon className="size-4" />{fittings[id].name}</Button>)}
    </div>
    <p className="px-3 py-1.5 text-xs text-muted">Tap or drag to position. Wall start on the {item.face === 1 ? 'left' : 'right'}.</p>
    <DeviceElevation wall={wall} walls={walls} active={preview} invalid={!!error} onEdit={m => setEdit({ wall, ...fields(m) })} />
    {controls}
  </div>
}

export function DeviceSymbol({ kind }: { kind: MountKind }) {
  return <g stroke="currentColor" strokeWidth="1.6" fill="none">
    <rect x="-10" y="-10" width="20" height="20" rx="3" className="fill-background" />
    {kind === 'junction' ? <path d="M-6 -6L6 6M-6 6L6 -6" /> : kind === 'switch' ? <>
      <rect x="-6" y="-6" width="12" height="12" rx="1" /><path d="M-3 3H3" />
    </> : <><circle r="7" /><circle cx="-3" r="0.8" /><circle cx="3" r="0.8" /></>}
  </g>
}

type DrawingProps = Pick<Props, 'wall' | 'walls'> & {
  active: Mount
  invalid: boolean
  onEdit: (m: Mount) => void
}

function DeviceElevation({ wall, walls, active, invalid, onEdit }: DrawingProps) {
  const drag = useRef<{ item: Mount; start: DOMPoint } | null>(null)
  const length = distance(wall.a, wall.b)
  const height = wall.height ?? wallHeight
  const scale = 520 / Math.max(length, height * 1.55)
  const w = length * scale
  const h = height * scale
  const reverse = active.face === -1
  const x = (item: Mount) => (reverse ? length - item.offset : item.offset) * scale
  const y = (item: Mount) => h - item.height * scale
  const devices = [...(wall.mounts ?? []).filter(m => m.id !== active.id && m.face === active.face), active]
  const origin = reverse ? w : 0

  function point(event: PointerEvent<SVGSVGElement>) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(event.currentTarget.getScreenCTM()!.inverse())
  }
  function move(item: Mount, dx: number, dy: number) {
    onEdit(snapMount({ ...item, offset: item.offset + active.face * dx / scale, height: item.height - dy / scale },
      wall, walls, Math.min(0.06, 7 / scale)))
  }
  return <svg role="img" aria-label="Device elevation" viewBox={`-54 -48 ${w + 138} ${h + 96}`}
    className="min-h-0 flex-1 touch-none select-none"
    onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return
      const start = point(event)
      const radius = event.pointerType === 'touch' ? 32 : 18
      const hit = devices.findLast(d => Math.hypot(start.x - x(d), start.y - y(d)) < radius)
      if (!hit && (start.x < 0 || start.x > w || start.y < 0 || start.y > h)) return
      event.currentTarget.setPointerCapture(event.pointerId)
      if (hit && hit !== active) onEdit(hit)
      const anchor = hit ? start : new DOMPoint(x(active), y(active))
      drag.current = { item: hit ?? active, start: anchor }
      if (!hit) move(active, start.x - anchor.x, start.y - anchor.y)
    }}
    onPointerMove={event => {
      if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
      const to = point(event)
      const { item, start } = drag.current
      move(item, to.x - start.x, to.y - start.y)
    }}
    onLostPointerCapture={() => { drag.current = null }}>
    <WallDrawing width={w} height={h} length={length} scale={scale} openings={wall.openings ?? []} reverse={reverse} />
    <g className={invalid ? 'text-warning' : 'text-accent'}>
      <path d={`M0 ${y(active)}H${w + 20}M${x(active)} 0V${h + 24}`} fill="none" stroke="currentColor" strokeDasharray="4 4" />
      <path d={`M${origin} ${h + 18}H${x(active)}M${w + 14} ${h}V${y(active)}`} stroke="currentColor" />
      <g textAnchor="middle" className="fill-current font-mono text-lg @min-[42rem]:text-sm">
        <text x={(origin + x(active)) / 2} y={h + 39}>{decimal(active.offset * 100)} cm</text>
        <text x={w + 48} y={(h + y(active)) / 2}>{decimal(active.height * 100)} cm</text>
      </g>
      {devices.map(m => <g key={m.id} transform={`translate(${x(m)} ${y(m)})`}
        className={cn('cursor-grab active:cursor-grabbing', m !== active && 'text-foreground')}>
        <g className="@max-[32rem]:scale-150">
          {m === active && <circle r="18" stroke="currentColor" className="fill-current" fillOpacity={0.14} />}
          <DeviceSymbol kind={m.kind} />
          <text y={y(m) < 30 ? 34 : -23} textAnchor="middle" className="fill-current font-mono text-base">{m.label}</text>
        </g>
      </g>)}
    </g>
  </svg>
}
