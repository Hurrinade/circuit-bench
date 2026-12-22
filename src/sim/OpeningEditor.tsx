import { ArrowLeft, FlipVertical2, Trash2, X } from 'lucide-react'
import { useRef, useState, type PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { cutError } from './cuts'
import { decimal, distance, formatLength, parseDecimal, wallHeight, type Wall } from './model'
import { overlapsOpening } from './mounts'
import { withOpening, limits, newOpening, openingError, sill, type Opening } from './openings'

const fields = [
  { id: 'width', label: 'Width' }, { id: 'height', label: 'Height' },
  { id: 'sill', label: 'Sill height' }, { id: 'offset', label: 'From wall start' },
] as const

function values(item: Opening) {
  return {
    width: decimal(item.width * 100), height: decimal(item.height * 100),
    offset: decimal(item.offset * 100), sill: decimal(sill(item) * 100),
  }
}

type Props = {
  wall: Wall
  walls: Wall[]
  initial?: Opening
  elevation: boolean
  onElevation?: () => void
  onDevices?: () => void
  onCuts?: () => void
  onClose: () => void
  onSave: (item: Opening) => void
  onDelete: (item: Opening) => void
}

/** Both views keep edits local until Apply. Undo and plan dragging replace the source wall. */
export function OpeningEditor({ wall, walls, initial, elevation, onElevation, onDevices, onCuts, onClose, onSave, onDelete }: Props) {
  const length = distance(wall.a, wall.b)
  function draft(source = initial ?? newOpening('door', wall, walls)) {
    return { wall, source, fields: values(source) }
  }
  const [edit, setEdit] = useState(() => draft())
  if (edit.wall !== wall) setEdit(draft())
  const { source, fields: input } = edit
  const original = wall.openings?.find(o => o.id === source.id)
  const base = values(source)
  function metres(id: keyof typeof input) {
    if (input[id] === base[id]) return id === 'sill' ? sill(source) : source[id]
    return parseDecimal(input[id]) / 100
  }
  const dimensions = { width: metres('width'), height: metres('height'), offset: metres('offset') }
  const item: Opening = source.kind === 'door' ? { ...source, ...dimensions } : { ...source, ...dimensions, sill: metres('sill') }
  const blocked = wall.mounts?.find(m => overlapsOpening(m, item))
  const error = openingError(item, wall, walls) ?? (blocked && 'The opening overlaps ' + blocked.label + '.')
    ?? cutError(withOpening([wall], wall, item)[0], walls)
  const unchanged = original && original.width === item.width && original.height === item.height && original.offset === item.offset &&
    (original.kind === 'door' ? item.kind === 'door' && item.hinge === original.hinge && item.flipped === original.flipped
      : item.kind === 'window' && original.sill === item.sill)
  const title = item.kind === 'door' ? 'Door' : 'Window'
  const controls = (
    <form aria-label={title + ' properties'} className={cn('flex shrink-0 flex-col gap-3 overflow-y-auto border-t bg-surface p-3 text-xs',
      elevation ? 'max-h-[55%] @min-[42rem]:flex-row @min-[42rem]:flex-wrap @min-[42rem]:items-end'
        : 'max-h-[60%] @min-[42rem]:max-h-full @min-[42rem]:w-60 @min-[42rem]:border-t-0 @min-[42rem]:border-l')}
      onSubmit={event => {
        event.preventDefault()
        if (!error && !unchanged) onSave(item)
      }}>
      {!elevation && <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{title}</h2>
        <Button variant="ghost" className="-my-2 px-2 text-xs text-accent" onClick={onElevation}>Wall elevation</Button>
        <Button size="icon" variant="ghost" aria-label="Close opening properties" className="-my-2 -mr-2 size-8" onClick={onClose}><X className="size-4" /></Button>
      </div>}
      <div className={cn('grid grid-cols-2 gap-2', elevation && '@min-[42rem]:flex-1 @min-[42rem]:grid-cols-4')}>
        {fields.map(({ id, label }) => id === 'sill' && item.kind === 'door' ? (
          <div key={id} className="grid gap-1">
            <span className="text-muted">Hinge</span>
            <Tabs value={item.hinge} onValueChange={value => {
              if (source.kind === 'door' && (value === 'left' || value === 'right')) setEdit({ ...edit, source: { ...source, hinge: value } })
            }}>
              <TabsList aria-label="Hinge" className="min-h-10 justify-around gap-1">
                <TabsTrigger value="left">Left</TabsTrigger><TabsTrigger value="right">Right</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>
        ) : (
          <label key={id} className="grid gap-1 text-muted">{label}
            <span className="relative">
              <Input aria-label={label} inputMode="decimal" value={input[id]} onFocus={event => event.target.select()}
                onChange={event => setEdit({ ...edit, fields: { ...input, [id]: event.target.value } })}
                className="px-2 pr-7 font-mono text-base @min-[42rem]:text-sm" />
              <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center">cm</span>
            </span>
          </label>
        ))}
      </div>
      {error && <p role="alert" className="text-warning @min-[42rem]:order-last @min-[42rem]:basis-full">{error}</p>}
      <div className="flex flex-wrap items-center gap-1">
        {item.kind === 'door' && <Button variant="outline" aria-pressed={item.flipped} className="gap-1 px-2 text-xs aria-pressed:text-accent"
          onClick={() => source.kind === 'door' && setEdit({ ...edit, source: { ...source, flipped: !source.flipped } })}><FlipVertical2 className="size-4" />Flip swing</Button>}
        <Button type="submit" className="flex-1 px-3" disabled={!!error || unchanged}>{original ? 'Apply' : 'Place ' + item.kind}</Button>
        {original && <Button size="icon" variant="ghost" aria-label={'Delete ' + item.kind} className="text-warning" onClick={() => onDelete(original)}><Trash2 className="size-4" /></Button>}
      </div>
    </form>
  )
  if (!elevation) return controls

  return <div className="flex h-full flex-col" onKeyDown={event => {
    if (event.key === 'Escape') onClose()
  }}>
    <div className="flex flex-wrap items-center justify-between gap-1 border-b bg-surface px-2 py-1 text-xs">
      <Button autoFocus variant="ghost" className="gap-1 px-1 text-xs" onClick={onClose}><ArrowLeft className="size-4" />Back<span className="hidden @min-[26rem]:inline"> to plan</span></Button>
      <span className="hidden font-mono text-muted @min-[38rem]:inline">{formatLength(length)} × {formatLength(wall.height ?? wallHeight)}</span>
      <div className="flex gap-0.5">{(['door','window'] as const).map(kind => <Button key={kind} variant="ghost"
        className="px-1 text-xs capitalize aria-pressed:bg-accent/15 aria-pressed:text-accent" aria-pressed={!original && item.kind === kind}
        onClick={() => setEdit(draft(newOpening(kind, wall, walls)))}>+ {kind}</Button>)}
        <Button variant="ghost" className="px-1 text-xs text-accent" onClick={onDevices}>Devices</Button>
        <Button variant="ghost" className="-my-2 px-1 text-xs text-accent" onClick={onCuts}>Cuts</Button>
      </div>
    </div>
    <p className="px-3 py-1.5 text-xs text-muted">Tap an opening to edit it. Drag to position.</p>
    <Elevation wall={wall} item={error ? source : item} onEdit={o => setEdit(draft(o))} walls={walls} />
    {controls}
  </div>
}

type ElevationProps = {
  wall: Wall
  walls: Wall[]
  item: Opening
  onEdit: (item: Opening) => void
}

function Elevation({ wall, walls, item, onEdit }: ElevationProps) {
  const drag = useRef<{ item: Opening; start: DOMPoint } | null>(null)
  const length = distance(wall.a, wall.b)
  const height = wall.height ?? wallHeight
  const scale = 520 / Math.max(length, height * 1.55)
  const w = length * scale
  const h = height * scale
  const x = item.offset * scale
  const y = h - (sill(item) + item.height) * scale
  const openings = [...(wall.openings ?? []).filter(o => o.id !== item.id), item]
  function point(event: PointerEvent<SVGSVGElement>) {
    return new DOMPoint(event.clientX, event.clientY).matrixTransform(event.currentTarget.getScreenCTM()!.inverse())
  }
  return <svg role="img" aria-label="Wall elevation" viewBox={`-60 -55 ${w + 140} ${h + 92}`}
    className="min-h-0 flex-1 touch-none select-none"
    onPointerDown={event => {
      if (event.button !== 0 || !event.isPrimary) return
      const start = point(event)
      const hit = openings.find(o => start.x >= o.offset * scale && start.x <= (o.offset + o.width) * scale
        && start.y >= h - (sill(o) + o.height) * scale && start.y <= h - sill(o) * scale)
      if (!hit) return
      if (hit !== item) onEdit(hit)
      event.currentTarget.setPointerCapture(event.pointerId)
      drag.current = { item: hit, start }
    }}
    onPointerMove={event => {
      if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
      const { item: start, start: from } = drag.current
      const to = point(event)
      const { start: min, end } = limits(wall, walls)
      const offset = Math.max(min, Math.min(end - start.width, Math.round((start.offset + (to.x - from.x) / scale) * 100) / 100))
      if (start.kind === 'door') return onEdit({ ...start, offset })
      const bottom = Math.max(0, Math.min(height - start.height, Math.round((start.sill + (from.y - to.y) / scale) * 100) / 100))
      onEdit({ ...start, offset, sill: bottom })
    }}
    onLostPointerCapture={() => { drag.current = null }}>
    <WallDrawing width={w} height={h} scale={scale} length={length} openings={openings} active={item} />
    <path d={`M0 ${y}H${w}M${x} 0V${h}`} className="stroke-accent" strokeDasharray="5 4" />
    <g className="fill-accent font-mono text-lg @min-[42rem]:text-sm" textAnchor="middle">
      <text x={x + item.width * scale / 2} y={h + 24}>{decimal(item.width * 100)} cm</text>
      <text x={w + 40} y={y + item.height * scale / 2}>{decimal(item.height * 100)} cm</text>
      {sill(item) > 0 && <text x={w + 40} y={h - sill(item) * scale / 2}>{decimal(sill(item) * 100)} cm</text>}
    </g>
  </svg>
}

type DrawingProps = {
  width: number
  height: number
  scale: number
  length: number
  openings: Opening[]
  reverse?: boolean
  active?: Opening
}

export function WallDrawing({ width: w, height: h, scale, length, openings, active, reverse }: DrawingProps) {
  return <>
    <rect width={w} height={h} className="fill-muted/20 stroke-muted" />
    <text x={w / 2} y={-30} textAnchor="middle" className="fill-foreground font-mono text-lg @min-[42rem]:text-sm">{formatLength(length)}</text>
    {openings.map(o => {
      const width = o.width * scale
      const size = o.height * scale
      return <g key={o.id} transform={`translate(${reverse ? w - o.offset * scale : o.offset * scale} ${h - size - sill(o) * scale}) scale(${reverse ? -1 : 1} 1)`}
        className={cn(active && 'cursor-grab active:cursor-grabbing', o === active ? 'stroke-accent' : 'stroke-plastic')} strokeWidth={3}>
        <rect width={width} height={size} className="fill-background" />
        {o.kind === 'window' ? <>
          <rect width={width} height={size} className="fill-accent/20" />
          <path d={`M${width / 2} 0V${size}M-4 ${size}h${width + 8}`} />
        </> : <path d={`M${width * (o.hinge === 'left' ? 0.9 : 0.1)} ${size * 0.53}h${width * (o.hinge === 'left' ? -0.15 : 0.15)}`} />}
      </g>
    })}
  </>
}
