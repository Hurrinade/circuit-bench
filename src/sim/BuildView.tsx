import { BrickWall, MousePointer2, X, type LucideIcon } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { NoticeLine, useNotice } from '../bench/Notice'
import { joinWalls } from './joins'
import { samePoint, thicknesses, type Point, type Wall, type WallKind } from './model'
import { detectRooms, formatArea, type Room } from './rooms'
import { useWallDrag } from './useWallDrag'
import { Scene, type Chain, type Tool, type View } from './Scene'
import { WallInspector } from './WallInspector'

const tools = [
  { id: 'select', label: 'Select', icon: MousePointer2 },
  { id: 'wall', label: 'Wall', icon: BrickWall },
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

  function commit(edit: Wall[] | null) {
    if (!edit) {
      notify('This would collapse a wall.')
      return
    }
    const next = joinWalls(edit, walls)
    if (!next) {
      notify('Walls cannot overlap along the same line.')
      return
    }
    clearNotice()
    onChange(next)
    return next
  }

  const drag = useWallDrag(walls, view === '2d' ? picked : undefined, commit)
  const preview = drag.preview?.next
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
    if (!picked) return
    onChange(walls.filter((wall) => wall !== picked))
    setSelected(null)
  }

  const hint = tool === 'wall'
    ? chain
      ? <><span className="pointer-coarse:hidden">Tap a corner or type a length and press Enter.</span><span className="hidden pointer-coarse:inline">Tap a corner or enter length, then tap to aim.</span></>
      : 'Tap the grid or a wall to start.'
    : picked ? view === '2d' ? 'Drag a dot or the wall to move it.' : 'The hollow dot marks the start.'
    : rooms.length ? 'Tap a wall or floor to inspect it.'
    : walls.length ? 'Tap a wall to select it.' : 'Choose Wall and tap the grid to start.'

  return (
    <div className="@container relative flex h-full flex-col" onKeyDown={event => {
      if (event.key === 'Escape') { setChain(null); setSelected(null) }
      if (event.target instanceof HTMLInputElement) return
      if (event.key === 'Delete' || event.key === 'Backspace') remove()
    }}>
      <NoticeLine notice={notice} className="absolute inset-x-1 top-24 z-20 [&_span]:rounded [&_span]:bg-background [&_span]:px-2 [&_span]:py-1" />
      <div role="toolbar" aria-label="Build tools" className="flex flex-wrap items-center gap-0.5 border-b border-border bg-surface p-1">
        {tools.map(({ id, label, icon: Icon }) => (
          <Button key={id} variant="ghost" aria-pressed={tool === id} onClick={() => choose(id)}
            className={cn('min-h-12 w-11 @min-[22rem]:w-13 flex-col gap-0.5 px-0 text-[11px]', tool === id && 'bg-accent/15 text-accent')}>
            <Icon className="size-5" />{label}
          </Button>
        ))}
        {tool === 'wall' && (
          <Tabs value={kind} onValueChange={(value) => setKind(kinds.find((k) => k === value) ?? kind)} className="px-1 text-xs @max-[36rem]:order-1 @max-[36rem]:basis-1/2 @min-[22rem]:px-3 @min-[22rem]:text-sm">
            <TabsList>
              <TabsTrigger value="exterior" aria-label="Exterior 25 cm"><span className="hidden @min-[36rem]:inline">Exterior</span>25 cm</TabsTrigger>
              <TabsTrigger value="interior" aria-label="Interior 12 cm"><span className="hidden @min-[36rem]:inline">Interior</span>12 cm</TabsTrigger>
            </TabsList>
          </Tabs>
        )}
        <label className={cn('ml-auto flex min-h-9 cursor-pointer items-center gap-2 px-2 text-xs text-muted',
          tool === 'wall' && '@max-[36rem]:order-last')}>
          <Switch checked={view === '2d' ? showAreas : cutaway} onCheckedChange={view === '2d' ? setShowAreas : setCutaway}
            className="data-[state=checked]:bg-accent" />
          {view === '2d' ? 'Areas' : 'Cutaway'}
        </label>
        <Tabs value={view} onValueChange={(value) => setView(views.find((v) => v === value) ?? view)} className={cn('px-1 @min-[22rem]:px-3', tool === 'wall' && '@max-[36rem]:ml-auto')}>
          <TabsList>
            <TabsTrigger value="2d">2D</TabsTrigger>
            <TabsTrigger value="3d">3D</TabsTrigger>
          </TabsList>
        </Tabs>
      </div>
      <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-muted">
        <span className="min-w-0 flex-1">{hint}</span>
        <span className="hidden @min-[44rem]:inline">{view === '2d' ? 'Drag to pan · Scroll to zoom' : 'Drag to orbit · Right-drag to pan'}</span>
      </div>
      <div className="flex min-h-0 flex-1 flex-col @min-[42rem]:flex-row">
        <Scene view={view} walls={walls} tool={tool} kind={kind} chain={chain} selected={selected}
          floor={floor} drag={drag} cutaway={view === '3d' && cutaway} showAreas={showAreas} onPlace={place} onSelect={setSelected} onFinish={() => setChain(null)}
          onLength={length => chain && setChain({ ...chain, length })} />
        {picked && <WallInspector key={picked.id} wall={picked} walls={walls}
          onChange={commit} onDelete={remove} onClose={() => setSelected(null)} />}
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
  )
}
