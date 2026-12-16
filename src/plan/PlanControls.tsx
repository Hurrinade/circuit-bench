import { ChevronDown, ClipboardList, Layers, Pencil, Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { moduleTypes, moduleTypeList } from '../board/model'
import { cablesOf, kindName, placeable, roomAt, type Cable, type Floor, type Layout } from './model'
import { metres, proposedRuns } from './routes'

type FloorProps = {
  floor: Floor
  floors: Floor[]
  onSelect: (id: string) => void
  onAdd: (name: string) => void
  onRename: (name: string) => void
  onDelete: () => void
}

export function FloorMenu({ floor, floors, onSelect, onAdd, onRename, onDelete }: FloorProps) {
  const [action, setAction] = useState<'Add' | 'Rename' | 'Delete' | null>(null)
  return <>
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" className="min-w-0 px-1 text-foreground"><Layers className="size-4 shrink-0" /><span className="truncate">{floor.name}</span><ChevronDown className="size-3 shrink-0" /></Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent className="max-h-80 overflow-y-auto">
        {floors.map(f => <DropdownMenuItem key={f.id} className={f === floor ? 'text-accent' : ''} onSelect={() => onSelect(f.id)}>{f.name}</DropdownMenuItem>)}
        <DropdownMenuItem className="border-t border-border" onSelect={() => setAction('Add')}><Plus className="size-4" />Add floor</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setAction('Rename')}><Pencil className="size-4" />Rename floor</DropdownMenuItem>
        {floors.length > 1 && <DropdownMenuItem className="text-warning" onSelect={() => setAction('Delete')}><Trash2 className="size-4" />Delete floor</DropdownMenuItem>}
      </DropdownMenuContent>
    </DropdownMenu>
    <Dialog open={!!action} onOpenChange={value => !value && setAction(null)}>
      <DialogContent aria-describedby={undefined}>
        <DialogTitle>{action} floor</DialogTitle>
        {action === 'Delete' ? <>
          <p className="my-4 text-sm">Remove {floor.name} and its entire plan?</p>
          <Button onClick={() => { setAction(null); onDelete() }}>Delete floor</Button>
        </> : <form className="mt-4 grid gap-3" onSubmit={event => {
          event.preventDefault()
          const name = String(new FormData(event.currentTarget).get('name')).trim()
          if (!name) return
          if (action === 'Add') onAdd(name)
          else onRename(name)
          setAction(null)
        }}>
          <Input name="name" aria-label="Floor name" autoFocus defaultValue={action === 'Rename' ? floor.name : ''} placeholder="Floor name" required maxLength={50} />
          <Button type="submit">Save</Button>
        </form>}
      </DialogContent>
    </Dialog>
  </>
}

export function Materials({ floors, onOpen }: { floors: Floor[]; onOpen?: () => void }) {
  const devices = floors.flatMap(f => f.layout.devices)
  const modules = floors.flatMap(f => f.board?.modules ?? [])
  const length = floors.reduce((total, f) => total + metres(f.layout), 0)
  const items = [
    ...placeable.map(kind => [kindName[kind], devices.filter(d => d.kind === kind).length] as const),
    ['Distribution board', floors.filter(f => f.board).length] as const,
    ...moduleTypeList.map(type => {
      const spec = moduleTypes[type]
      return [spec.name + ' · ' + spec.rating + ' · ' + spec.top.length + 'P', modules.filter(m => m.type === type).length] as const
    }),
  ]
  return (
    <Dialog onOpenChange={value => value && onOpen?.()}>
      <DialogTrigger asChild><Button variant="ghost" className="px-2" aria-label="Materials"><ClipboardList className="size-4" /><span className="hidden xl:inline">Materials</span></Button></DialogTrigger>
      <DialogContent className="max-h-[85dvh] overflow-y-auto">
        <DialogTitle>Material estimate</DialogTitle>
        <DialogDescription>All floors · Drawn lengths only. Excludes vertical drops, slack and board wiring.</DialogDescription>
        <dl className="mt-4 grid grid-cols-[1fr_auto] gap-y-2 text-sm">
          {items.map(([name, count]) => count > 0 && <div key={name} className="contents"><dt className="capitalize">{name}</dt><dd className="text-right font-mono">{count}</dd></div>)}
          <dt className="mt-3 font-medium">Three-core cable</dt><dd className="mt-3 text-right font-mono text-accent">{length} m</dd>
          {floors.map(f => <div key={f.id} className="contents text-muted"><dt className="truncate">{f.name} · {f.layout.cables.length} runs</dt><dd className="text-right font-mono">{metres(f.layout)} m</dd></div>)}
        </dl>
      </DialogContent>
    </Dialog>
  )
}

export type Proposal = { room: string; source: string; group: 'Lighting' | 'Sockets' }

export function initialProposal(layout: Layout): Proposal {
  const available = layout.devices.find(d => d.kind !== 'supply' && d.kind !== 'junction'
    && roomAt(layout.rooms, d) && !cablesOf(layout, d.id).length)
  const room = available && roomAt(layout.rooms, available) || layout.rooms[0]
  const junction = layout.devices.find(d => d.kind === 'junction' && roomAt(layout.rooms, d) === room && cablesOf(layout, d.id).length < 3)
  const source = junction ?? layout.devices.find(d => d.kind === 'supply')
  return { room: room.id, source: source?.id ?? '', group: available?.kind === 'outlet' ? 'Sockets' : 'Lighting' }
}

export function previewRoutes(layout: Layout, choice: Proposal) {
  const source = layout.devices.find(d => d.id === choice.source)
  if (!source || !choice.room) return []
  const targets = layout.devices.filter(d => roomAt(layout.rooms, d)?.id === choice.room &&
    (choice.group === 'Sockets' ? d.kind === 'outlet' : d.kind === 'lamp' || d.kind === 'switch'))
  return proposedRuns(layout, source, targets)
}

type PreviewProps = {
  layout: Layout
  choice: Proposal
  preview: Cable[]
  onChange: (choice: Proposal) => void
  onCancel: () => void
  onApply: () => void
}

export function RoutePreview({ layout, choice, preview, onChange, onCancel, onApply }: PreviewProps) {
  const sources = layout.devices.filter(d => d.kind === 'junction' || d.kind === 'supply')
  return (
    <div className="flex flex-wrap items-center gap-1 border-b border-border bg-surface px-2 py-1 text-xs">
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" className="max-w-40 px-2"><span className="truncate">{layout.rooms.find(r => r.id === choice.room)?.name ?? 'Draw a room first'}</span><ChevronDown className="size-3" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent>{layout.rooms.map(room => <DropdownMenuItem key={room.id} onSelect={() => onChange({ ...choice, room: room.id })}>{room.name}</DropdownMenuItem>)}</DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="ghost" className="px-2">From {sources.find(d => d.id === choice.source)?.label}<ChevronDown className="size-3" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent>{sources.map(d => <DropdownMenuItem key={d.id} onSelect={() => onChange({ ...choice, source: d.id })}>{d.label} · {kindName[d.kind]}</DropdownMenuItem>)}</DropdownMenuContent>
      </DropdownMenu>
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline" className="px-2">{choice.group}<ChevronDown className="size-3" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent>{(['Lighting', 'Sockets'] as const).map(group => <DropdownMenuItem key={group} onSelect={() => onChange({ ...choice, group })}>{group}</DropdownMenuItem>)}</DropdownMenuContent>
      </DropdownMenu>
      <Button variant="ghost" className="ml-auto px-2" onClick={onCancel}>Cancel</Button>
      <Button className="px-2" disabled={!preview.length} onClick={onApply}>Add {preview.length} {preview.length === 1 ? 'route' : 'routes'}</Button>
    </div>
  )
}
