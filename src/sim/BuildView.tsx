import { BrickWall, DoorOpen, PanelsTopLeft, MousePointer2, X, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { NoticeLine, useNotice } from '../bench/Notice'
import { OpeningEditor } from './OpeningEditor'
import { newOpening, openingError, withOpening, type Opening } from './openings'
import { joinWalls } from './joins'
import { samePoint, thicknesses, type Point, type Wall, type WallKind } from './model'
import { detectRooms, formatArea, type Room } from './rooms'
import { useWallDrag } from './useWallDrag'
import { Scene, type Chain, type Tool, type View } from './Scene'
import { WallInspector } from './WallInspector'

const tools = [
  { id: 'select', label: 'Select', icon: MousePointer2 },
  { id: 'wall', label: 'Wall', icon: BrickWall },
  { id: 'door', label: 'Door', icon: DoorOpen },
  { id: 'window', label: 'Window', icon: PanelsTopLeft },
] as const satisfies readonly { id: Tool; label: string; icon: LucideIcon }[]

const views = ['2d', '3d'] as const satisfies readonly View[]
const kinds = ['exterior', 'interior'] as const satisfies readonly WallKind[]

type BuildViewProps = {
  walls: Wall[]
  /** Called once per placement, edit or removal, so each is one undo step. */
  onChange: (walls: Wall[]) => void
}

/** Draws a floor's walls and shows them in 2D or 3D. */
export function BuildView({ walls: saved, onChange }: BuildViewProps) {
  // Older plans can have unsplit crossings. Only persist them with an explicit edit.
  const walls = useMemo(() => joinWalls(saved) ?? saved, [saved])
  const { notice, notify, clearNotice } = useNotice()
  const [view, setView] = useState<View>('2d')
  const [tool, setTool] = useState<Tool>(walls.length ? 'select' : 'wall')
  const [kind, setKind] = useState<WallKind>('exterior')
  const [drawing, setChain] = useState<(Chain & { wallCount: number }) | null>(null)
  // Undoing a segment removes the corner the next segment would start from.
  const chain = drawing?.wallCount === walls.length ? drawing : null
  const [showAreas, setShowAreas] = useState(true)
  const [cutaway, setCutaway] = useState(false)
  const [selected, setSelected] = useState<string | Room | null>(null)
  // Undo can remove the selected wall, so look it up rather than keep it.
  const picked = walls.find((wall) => wall.id === selected)

  const host = walls.find(w => w.openings?.some(o => o.id === selected))
  const opening = host?.openings?.find(o => o.id === selected)
  const [elevationId, setElevationId] = useState<string>()
  const elevation = walls.find(w => w.id === elevationId)
  const placing = tool === 'door' || tool === 'window'

  function commit(edit: Wall[] | null) {
    if (!edit) {
      notify('This would collapse a wall.')
      return
    }
    const next = joinWalls(edit, walls)
    if (!next) {
      notify(edit.some(w => w.openings?.length) ? 'Check for overlapping walls or a blocked opening.' : 'Walls cannot overlap along the same line.')
      return
    }
    clearNotice()
    onChange(next)
    return next
  }

  function saveOpening(wall: Wall, item: Opening) {
    const error = openingError(item, wall, walls)
    if (error) return notify(error)
    if (commit(withOpening(walls, wall, item))) {
      setTool('select')
      setSelected(item.id)
    }
  }

  function deleteOpening(wall: Wall, item: Opening) {
    setElevationId(undefined)
    onChange(walls.map(w => w === wall ? { ...w, openings: w.openings?.filter(o => o.id !== item.id) } : w))
    setSelected(null)
  }

  const drag = useWallDrag(walls, view === '2d' ? picked ?? host : undefined, commit, opening)
  const preview = opening ? undefined : drag.preview?.next
  const floor = useMemo(() => detectRooms(preview ? joinWalls(preview, walls) ?? walls : walls), [walls, preview])
  const { rooms, ends, total } = floor
  const inspected = rooms.find(room => room === selected)

  function choose(next: Tool) {
    clearNotice()
    setTool(next)
    setChain(null)
    setSelected(null)
  }

  /** Starts a chain, adds a wall to it, or ends it on its last corner or by closing the loop. */
  function place(point: Point) {
    if (!chain) return setChain({ first: point, last: point, length: '', wallCount: walls.length })
    if (samePoint(point, chain.last)) return setChain(null)
    const next = commit([...walls, { id: crypto.randomUUID(), a: chain.last, b: point, thickness: thicknesses[kind] }])
    if (!next) return
    setChain(samePoint(point, chain.first) ? null : { ...chain, last: point, length: '', wallCount: next.length })
  }

  function remove() {
    if (host && opening) return deleteOpening(host, opening)
    if (!picked) return
    onChange(walls.filter((wall) => wall !== picked))
    setSelected(null)
  }

  const displayToggle = (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
      <Switch checked={view === '2d' ? showAreas : cutaway} onCheckedChange={view === '2d' ? setShowAreas : setCutaway}
        className="data-[state=checked]:bg-accent" />
      {view === '2d' ? 'Areas' : 'Cutaway'}
    </label>
  )
  const compact = view === '2d' && tool !== 'wall'

  const hint = tool === 'wall'
    ? chain
      ? <><span className="pointer-coarse:hidden">Tap a corner or type a length and press Enter.</span><span className="hidden pointer-coarse:inline">Tap a corner or enter length, then tap to aim.</span></>
      : 'Tap the grid or a wall to start.'
    : placing ? 'Tap a wall to place a ' + tool + '.'
    : opening ? view === '2d' ? 'Drag along the wall.' : 'Edit the opening or view the wall elevation.'
    : picked ? view === '2d' ? 'Drag a dot or the wall.' : 'The hollow dot marks the start.'
    : rooms.length ? 'Tap a wall or floor to inspect it.'
    : walls.length ? 'Tap a wall to select it.' : 'Choose Wall and tap the grid to start.'

  return (
    <div className="@container relative h-full">
      {elevation && <div className="absolute inset-0 z-30 bg-viewport">
        <OpeningEditor elevation wall={elevation} walls={walls} initial={opening ?? elevation.openings?.[0]}
          onClose={() => setElevationId(undefined)}
          onSave={item => saveOpening(elevation, item)} onDelete={item => deleteOpening(elevation, item)} />
      </div>}
      <div aria-hidden={!!elevation} inert={!!elevation} className="relative flex h-full flex-col" onKeyDown={event => {
        if (event.key === 'Escape') { setChain(null); setSelected(null); if (placing) choose('select') }
        if (event.target instanceof HTMLInputElement) return
        if (event.key === 'Delete' || event.key === 'Backspace') remove()
      }}>
        <NoticeLine notice={notice} className="absolute inset-x-1 top-24 z-20 [&_span]:rounded [&_span]:bg-background [&_span]:px-2 [&_span]:py-1" />
        <div role="toolbar" aria-label="Build tools" className="flex flex-wrap items-center gap-0.5 border-b border-border bg-surface p-1">
          {tools.filter(t => view === '2d' || t.id === 'wall' || t.id === 'select').map(({ id, label, icon: Icon }) => (
            <Button key={id} variant="ghost" aria-pressed={tool === id} onClick={() => choose(id)}
              className={cn('min-h-12 w-10 @min-[22rem]:w-13 flex-col gap-0.5 px-0 text-[11px]', tool === id && 'bg-accent/15 text-accent')}>
              <Icon className="size-5" />{label}
            </Button>
          ))}
          {tool === 'wall' && (
            <Tabs value={kind} onValueChange={(value) => setKind(kinds.find((k) => k === value) ?? kind)} className="px-1 text-xs @max-[44rem]:order-1 @max-[44rem]:basis-1/2 @min-[22rem]:px-3 @min-[22rem]:text-sm">
              <TabsList>
                <TabsTrigger value="exterior" aria-label="Exterior 25 cm"><span className="hidden @min-[44rem]:inline">Exterior</span>25 cm</TabsTrigger>
                <TabsTrigger value="interior" aria-label="Interior 12 cm"><span className="hidden @min-[44rem]:inline">Interior</span>12 cm</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          <div className={cn('ml-auto flex min-h-9 items-center px-2', compact && '@max-[28rem]:hidden', tool === 'wall' && '@max-[44rem]:order-last')}>
            {displayToggle}
          </div>
          <Tabs value={view} onValueChange={value => {
            if (placing) choose('select')
            setView(views.find(v => v === value) ?? view)
          }} className={cn('px-1 @min-[22rem]:px-3', compact && '@max-[28rem]:ml-auto', tool === 'wall' && '@max-[44rem]:ml-auto')}>
            <TabsList className="@max-[22rem]:gap-2">
              <TabsTrigger value="2d">2D</TabsTrigger>
              <TabsTrigger value="3d">3D</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-muted">
          <span className="min-w-0 flex-1">{hint}</span>
          {compact && <div className="@min-[28rem]:hidden">{displayToggle}</div>}
          <span className="hidden @min-[44rem]:inline">{view === '2d' ? 'Drag to pan · Scroll to zoom' : 'Drag to orbit · Right-drag to pan'}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col @min-[42rem]:flex-row">
          <Scene view={view} walls={walls} tool={tool} kind={kind} chain={chain} selected={selected}
            onOpening={(wall, center) => {
              if (!wall || !placing) return notify('Choose a wall for the opening.')
              saveOpening(wall, newOpening(tool, wall, walls, center))
            }}
            floor={floor} drag={drag} cutaway={view === '3d' && cutaway} showAreas={showAreas} onPlace={place} onSelect={setSelected} onFinish={() => setChain(null)}
            onLength={length => chain && setChain({ ...chain, length })} />
          {picked && <WallInspector key={picked.id} wall={picked} walls={walls}
            onElevation={() => setElevationId(picked.id)} onChange={commit} onDelete={remove} onClose={() => setSelected(null)} />}
          {host && opening && <OpeningEditor key={opening.id} initial={opening} elevation={false} wall={host} walls={walls}
            onElevation={() => setElevationId(host.id)} onClose={() => setSelected(null)}
            onSave={item => saveOpening(host, item)} onDelete={item => deleteOpening(host, item)} />}
          {inspected && <aside aria-label="Room properties" className="grid shrink-0 grid-cols-2 gap-3 border-t bg-surface p-3 text-xs @min-[42rem]:w-52 @min-[42rem]:grid-cols-1 @min-[42rem]:content-start @min-[42rem]:gap-4 @min-[42rem]:border-t-0 @min-[42rem]:border-l @min-[42rem]:p-4">
            <div className="col-span-full flex items-center justify-between">
              <h2 className="text-sm font-semibold">Room {rooms.indexOf(inspected) + 1}</h2>
              <Button size="icon" variant="ghost" aria-label="Close room properties" className="-my-2 -mr-2 size-8" onClick={() => setSelected(null)}><X className="size-4" /></Button>
            </div>
            <div className="grid gap-1 @min-[42rem]:flex @min-[42rem]:justify-between">
              <span className="text-muted">Floor area</span><span className="font-mono">{formatArea(inspected.area)}</span>
            </div>
            <div className="grid gap-1 @min-[42rem]:flex @min-[42rem]:justify-between">
              <span className="text-muted">Perimeter</span><span className="font-mono">{inspected.perimeter.toFixed(2)} m</span>
            </div>
          </aside>}
        </div>
        <footer className="flex flex-wrap items-center gap-x-3 border-t bg-surface px-3 py-2 text-xs text-muted">
          <span>{rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}</span>
          {ends.length > 0 && <span className="text-warning">{ends.length} open {ends.length === 1 ? 'end' : 'ends'}</span>}
          <span className="ml-auto text-foreground"><span className="hidden @min-[24rem]:inline">Usable floor area </span><span className="@min-[24rem]:hidden">Total </span>
            <span className="font-mono text-accent">{formatArea(total)}</span>
          </span>
        </footer>
      </div>
    </div>
  )
}
