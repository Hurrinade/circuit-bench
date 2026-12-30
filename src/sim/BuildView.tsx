import { BrickWall, DoorOpen, PanelsTopLeft, MousePointer2, ScanLine, X, type LucideIcon } from 'lucide-react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Switch } from '@/components/ui/switch'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { NoticeLine, useNotice } from '../bench/Notice'
import { Fixtures } from './Fixtures'
import { installationWiring, type Installation } from './installation'
import { installationError, routeCuts } from './routes'
import { PowerTools, type PowerTool } from './PowerTools'
import { linked } from './cuts'
import { DeviceEditor, deviceTools } from './DeviceEditor'
import { fittings, mountError, newMount, snapMount, type Mount, type MountKind } from './mounts'
import { OpeningEditor } from './OpeningEditor'
import { newOpening, openingError, withOpening, type Opening } from './openings'
import { joinWalls } from './joins'
import { samePoint, thicknesses, type Point, type Wall, type WallKind } from './model'
import { detectRooms, formatArea, type Room } from './rooms'
import { useWallDrag } from './useWallDrag'
import { Scene, type Chain, type Tool, type View } from './Scene'
import { previewScan, type ScanDraft } from './scan'
import { WallInspector } from './WallInspector'

const ScanPanel = lazy(() => import('./ScanPanel'))
const CutEditor = lazy(() => import('./CutEditor'))

const tools = [
  { id: 'select', label: 'Select', icon: MousePointer2 },
  { id: 'wall', label: 'Wall', icon: BrickWall },
  { id: 'door', label: 'Door', icon: DoorOpen },
  { id: 'window', label: 'Window', icon: PanelsTopLeft },
  ...deviceTools,
] as const satisfies readonly { id: Tool; label: string; icon: LucideIcon }[]

const views = ['2d', '3d'] as const satisfies readonly View[]
const kinds = ['exterior', 'interior'] as const satisfies readonly WallKind[]

type BuildViewProps = {
  installation: Installation
  onPower: (tool: PowerTool) => void
  walls: Wall[]
  /** Called once per placement, edit or removal, so each is one undo step. */
  onChange: (walls: Wall[]) => void
}

/** Draws a floor's walls and shows them in 2D or 3D. */
export function BuildView({ walls: saved, installation, onPower, onChange }: BuildViewProps) {
  // Older plans can have unsplit crossings. Only persist them with an explicit edit.
  const walls = useMemo(() => joinWalls(saved) ?? saved, [saved])
  const { notice, notify, clearNotice } = useNotice()
  const [view, setView] = useState<View>('2d')
  const [tool, setTool] = useState<Tool | 'scan'>(walls.length ? 'select' : 'wall')
  const scanning = tool === 'scan'
  const [draft, setDraft] = useState<ScanDraft>()
  const scan = useMemo(() => draft && previewScan(draft, walls), [draft, walls])
  const [kind, setKind] = useState<WallKind>('exterior')
  const [drawing, setChain] = useState<(Chain & { wallCount: number }) | null>(null)
  // Undoing a segment removes the corner the next segment would start from.
  const chain = drawing?.wallCount === walls.length ? drawing : null
  const [showAreas, setShowAreas] = useState(true)
  const [cutaway, setCutaway] = useState(false)
  const [selected, setSelected] = useState<string | Room | null>(null)
  // Undo can remove the selected wall, so look it up rather than keep it.
  const picked = walls.find((wall) => wall.id === selected)

  const mountedOn = walls.find(w => w.mounts?.some(m => m.id === selected))
  const mount = mountedOn?.mounts?.find(m => m.id === selected)
  const [panel, setPanel] = useState<'openings' | 'devices' | 'cuts' | 'cable'>('openings')
  const [repeat, setRepeat] = useState(false)
  const [heights, setHeights] = useState<Partial<Record<MountKind, number>>>({})
  const deviceTool = deviceTools.find(t => t.id === tool)?.id
  const host = walls.find(w => w.openings?.some(o => o.id === selected))
  const opening = host?.openings?.find(o => o.id === selected)
  const [elevationId, setElevationId] = useState<string>()
  // Redoing a split can move a selected device or opening onto a different segment.
  const elevation = elevationId ? mountedOn ?? host ?? walls.find(w => w.id === elevationId) : undefined
  const placing = tool === 'door' || tool === 'window'

  function commit(edit: Wall[] | null) {
    if (!edit) {
      notify('This would collapse a wall.')
      return
    }
    const next = joinWalls(edit, walls)
    if (!next) {
      notify(edit.some(w => w.mounts?.length || w.openings?.length)
        ? 'Check for overlapping walls, devices, openings or cuts.'
        : 'Walls cannot overlap along the same line.')
      return
    }
    const problem = installationError(next, installation, walls)
    if (problem) {
      notify(problem)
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

  function saveMount(wall: Wall, item: Mount) {
    const error = mountError(item, wall, walls)
    if (error) return notify(error)
    const mounts = [...(wall.mounts ?? []).filter(m => m.id !== item.id), item]
    if (commit(walls.map(w => w === wall ? { ...w, mounts } : w))) {
      setHeights({ ...heights, [item.kind]: item.height })
      setTool(!elevation && repeat && view === '2d' ? item.kind : 'select')
      setSelected(item.id)
    }
  }

  function deleteMount(wall: Wall, item: Mount) {
    if (linked(wall, item)) return notify('Remove the connected channels in Cuts first.')
    if (!commit(walls.map(w => w === wall ? { ...w, mounts: w.mounts?.filter(m => m.id !== item.id) } : w))) return
    setElevationId(undefined)
    choose('select')
  }

  function showElevation(wall: Wall, next: typeof panel = 'openings') {
    clearNotice()
    setPanel(next)
    setElevationId(wall.id)
  }

  const drag = useWallDrag(walls, view === '2d' ? picked ?? host : undefined, commit, opening)
  const preview = opening ? undefined : drag.preview?.next
  const floor = useMemo(() => detectRooms(scan?.walls ?? (preview ? joinWalls(preview, walls) ?? walls : walls)), [walls, preview, scan])
  const { rooms, ends, total } = floor
  const strokes = useMemo(() => routeCuts(walls, installation, rooms), [walls, installation, rooms])
  const inspected = rooms.find(room => room === selected)

  function toggleThickness(selection: string | Room | null) {
    if (!draft || !scan || typeof selection !== 'string') return
    const wall = scan.walls.find(w => w.id === selection || w.openings?.some(o => o.id === selection))
    const source = wall && scan.sources.get(wall.id)
    if (!wall || !source) return
    const overrides = new Map(draft.overrides)
    overrides.set(source, wall.thickness === thicknesses.exterior ? thicknesses.interior : thicknesses.exterior)
    setDraft({ ...draft, overrides })
  }

  function choose(next: Tool | 'scan') {
    setDraft(undefined)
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
    if (mountedOn && mount) return deleteMount(mountedOn, mount)
    if (host && opening) return deleteOpening(host, opening)
    if (!picked) return
    if (picked.channels?.some(c => c.cable)) return notify('Remove the installed cables before deleting this wall.')
    if (!commit(walls.filter(wall => wall !== picked))) return
    setSelected(null)
  }

  const displayToggle = (
    <label className="flex cursor-pointer items-center gap-2 text-xs text-muted">
      <Switch checked={view === '2d' ? showAreas : cutaway} onCheckedChange={view === '2d' ? setShowAreas : setCutaway}
        className="data-[state=checked]:bg-accent" />
      {view === '2d' ? 'Areas' : 'Cutaway'}
    </label>
  )
  const compact = scanning || (view === '2d' && tool !== 'wall')

  const hint = scanning ? draft ? 'Tap a scanned wall to change its thickness.' : 'Choose a scan to preview on this floor.'
    : tool === 'wall'
    ? chain
      ? <><span className="pointer-coarse:hidden">Tap a corner or type a length and press Enter.</span><span className="hidden pointer-coarse:inline">Tap a corner or enter length, then tap to aim.</span></>
      : 'Tap the grid or a wall to start.'
    : deviceTool ? 'Tap the room side of a wall.'
    : mount ? 'Edit the device or open its wall elevation.'
    : placing ? 'Tap a wall to place a ' + tool + '.'
    : opening ? view === '2d' ? 'Drag along the wall.' : 'Edit the opening or view the wall elevation.'
    : picked ? view === '2d' ? 'Drag a dot or the wall.' : 'The hollow dot marks the start.'
    : rooms.length ? 'Tap a wall or floor to inspect it.'
    : walls.length ? 'Tap a wall to select it.' : 'Choose Wall and tap the grid to start.'

  return (
    <div className="@container relative h-full">
      {elevation && <div className="absolute inset-0 z-30 bg-viewport">
        <NoticeLine notice={notice} className="absolute inset-x-1 top-24 z-20 bg-background/90" />
        {panel === 'cuts' || panel === 'cable' ? <Suspense fallback={<p className="p-3 text-xs text-muted">Loading tools…</p>}>
          <CutEditor key={elevation.id} wall={elevation} walls={walls} rooms={rooms} initial={mount}
            startCable={panel === 'cable'} start3d={view === '3d'} onClose={() => setElevationId(undefined)} onDevices={() => setPanel('devices')}
            onSave={next => commit(walls.map(w => w === elevation ? next : w))} />
        </Suspense>
        : panel === 'devices' ? <DeviceEditor onCuts={(device, cable) => {
          setSelected(device?.id ?? elevation.id)
          showElevation(elevation, cable ? 'cable' : 'cuts')
        }} elevation wall={elevation} walls={walls} rooms={rooms} initial={mount ?? elevation.mounts?.[0]}
          onClose={() => setElevationId(undefined)} onToggle={() => setPanel('openings')}
          onSave={item => saveMount(elevation, item)} onDelete={item => deleteMount(elevation, item)} />
        : <OpeningEditor elevation wall={elevation} onDevices={() => setPanel('devices')} onCuts={() => showElevation(elevation, 'cuts')} walls={walls} initial={opening ?? elevation.openings?.[0]}
          onClose={() => setElevationId(undefined)}
          onSave={item => saveOpening(elevation, item)} onDelete={item => deleteOpening(elevation, item)} />}
      </div>}
      <div aria-hidden={!!elevation} inert={!!elevation} className="relative flex h-full flex-col" onKeyDown={event => {
        if (event.key === 'Escape') { setChain(null); setSelected(null); if (scanning || placing || deviceTool) choose('select') }
        if (event.target instanceof HTMLInputElement) return
        if (event.key === 'Delete' || event.key === 'Backspace') remove()
      }}>
        <NoticeLine notice={notice} className="absolute inset-x-1 top-24 z-20 [&_span]:rounded [&_span]:bg-background [&_span]:px-2 [&_span]:py-1" />
        <div role="toolbar" aria-label="Build tools" className="flex flex-wrap items-center gap-0.5 border-b border-border bg-surface p-1">
          {tools.filter(t => t.id === 'wall' || t.id === 'select' || (view === '2d' && (!scanning || !(t.id in fittings)))).map(({ id, label, icon: Icon }) => (
            <Button key={id} variant="ghost" aria-pressed={tool === id} onClick={() => choose(id)}
              aria-label={id === 'junction' ? 'Junction box' : label}
              className={cn('min-h-12 flex-col gap-0.5 px-0 text-[11px]',
                id in fittings ? '@max-[29rem]:order-2 @max-[29rem]:basis-[31%] @max-[29rem]:grow @max-[29rem]:min-h-9 @max-[29rem]:flex-row @max-[29rem]:gap-1 @max-[29rem]:px-2 @min-[29rem]:w-13' : 'w-10 @min-[22rem]:w-13', tool === id && 'bg-accent/15 text-accent')}>
              <Icon className="size-5 shrink-0" />{label}
            </Button>
          ))}
          <Button variant="ghost" aria-pressed={scanning} onClick={() => choose(scanning ? 'select' : 'scan')}
            className="min-h-12 w-10 flex-col gap-0.5 px-0 text-[11px] aria-pressed:bg-accent/15 aria-pressed:text-accent @min-[22rem]:w-13">
            <ScanLine className="size-5" />Scan
          </Button>
          {!scanning && tool !== 'wall' && <PowerTools choose={onPower} />}
          {view === '2d' && !scanning && <span className="order-1 basis-full @min-[29rem]:hidden" />}
          {tool === 'wall' && (
            <Tabs value={kind} onValueChange={(value) => setKind(kinds.find((k) => k === value) ?? kind)} className="px-1 text-xs @max-[54rem]:order-3 @max-[54rem]:basis-1/2 @min-[22rem]:px-3 @min-[22rem]:text-sm">
              <TabsList>
                <TabsTrigger value="exterior" aria-label="Exterior 25 cm"><span className="hidden @min-[54rem]:inline">Exterior</span>25 cm</TabsTrigger>
                <TabsTrigger value="interior" aria-label="Interior 12 cm"><span className="hidden @min-[54rem]:inline">Interior</span>12 cm</TabsTrigger>
              </TabsList>
            </Tabs>
          )}
          <div className={cn('ml-auto flex min-h-9 items-center px-2', compact && '@max-[38rem]:hidden', tool === 'wall' && '@max-[54rem]:order-last')}>
            {displayToggle}
          </div>
          <Tabs value={view} onValueChange={value => {
            if (placing || deviceTool) setTool('select')
            setView(views.find(v => v === value) ?? view)
          }} className={cn('px-1 @min-[22rem]:px-3', compact && '@max-[38rem]:ml-auto', tool === 'wall' && '@max-[54rem]:ml-auto')}>
            <TabsList className="@max-[22rem]:gap-2">
              <TabsTrigger value="2d">2D</TabsTrigger>
              <TabsTrigger value="3d">3D</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
        <div className="flex items-center gap-2 px-3 py-1.5 text-xs text-muted">
          <span className={cn('min-w-0 flex-1', compact && (deviceTool || mount) && '@max-[30rem]:hidden')}>{hint}</span>
          {deviceTool && <span className="flex-1 @min-[30rem]:hidden">Tap wall</span>}
          {compact && <div className="@min-[38rem]:hidden">{displayToggle}</div>}
          {view === '2d' && (mount || deviceTool) && <label className="flex items-center gap-1.5">
            <Switch checked={repeat} className="data-[state=checked]:bg-accent" onCheckedChange={value => {
              setRepeat(value)
              if (mount) setTool(value ? mount.kind : 'select')
            }} />Keep placing
          </label>}
          <span className="hidden @min-[54rem]:inline">{view === '2d' ? 'Drag to pan · Scroll to zoom' : 'Drag to orbit · Right-drag to pan'}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col @min-[42rem]:flex-row">
          <Scene frame={draft?.id} highlighted={scan?.highlighted} strokes={strokes} view={view} walls={scan?.walls ?? walls} tool={scanning ? 'select' : tool} kind={kind} chain={chain} selected={selected}
            onMount={(wall, along, face) => {
              if (!wall || !deviceTool) return notify('Tap the room side of a wall.')
              const item = newMount(deviceTool, walls, face, along, heights[deviceTool])
              const aligned = snapMount(item, wall, walls, 0.05)
              saveMount(wall, { ...aligned, height: item.height })
            }}
            onOpening={(wall, center) => {
              if (!wall || !placing) return notify('Choose a wall for the opening.')
              saveOpening(wall, newOpening(tool, wall, walls, center))
            }}
            floor={floor} drag={drag} cutaway={view === '3d' && cutaway} showAreas={showAreas} onPlace={place} onSelect={scanning ? toggleThickness : setSelected} onFinish={() => setChain(null)}
            onLength={length => chain && setChain({ ...chain, length })}>
            <Fixtures devices={installationWiring(walls, installation).devices} installation={installation} plan={view === '2d'}
              onSelect={tool === 'select' ? id => onPower(id === installation.supply?.id ? 'board' : 'lamp') : undefined} />
          </Scene>
          {scanning && <Suspense fallback={<p className="p-3 text-xs">Loading scans…</p>}>
            <ScanPanel draft={draft} skipped={scan?.skipped} onDraft={setDraft} onClose={() => choose('select')}
              onAdd={() => { if (scan && commit(scan.walls)) choose('select') }} />
          </Suspense>}
          {picked && <WallInspector key={picked.id} onCable={() => showElevation(picked, 'cable')} onCuts={() => showElevation(picked, 'cuts')} wall={picked} walls={walls}
            onElevation={() => showElevation(picked)} onChange={commit} onDelete={remove} onClose={() => setSelected(null)} />}
          {host && opening && <OpeningEditor key={opening.id} initial={opening} elevation={false} wall={host} walls={walls}
            onElevation={() => showElevation(host)} onClose={() => setSelected(null)}
            onSave={item => saveOpening(host, item)} onDelete={item => deleteOpening(host, item)} />}
          {mountedOn && mount && <DeviceEditor key={mount.id} onCuts={(_, cable) => showElevation(mountedOn, cable ? 'cable' : 'cuts')} initial={mount} wall={mountedOn} walls={walls} rooms={rooms}
            onClose={() => choose('select')} onToggle={() => showElevation(mountedOn, 'devices')}
            onSave={item => saveMount(mountedOn, item)} onDelete={item => deleteMount(mountedOn, item)} />}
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
