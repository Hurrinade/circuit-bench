import { ArrowLeft, ChevronDown, Scissors, Trash2 } from 'lucide-react'
import { use, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { cn } from '@/lib/utils'
import { BoxWorkspace } from '../plan/BoxBench'
import { cores, hasBox, wireId } from '../plan/box'
import { kindName } from '../plan/model'
import { boxAt, continuity, ends, endSeat, terminalLabel, wireBox, withCable, type Cable, type End } from './cables'
import type { Channel } from './cuts'
import { WiringContext } from './WiringContext'
import { decimal, formatLength } from './model'

type Props = {
  length: number
  channel: Channel
  cable: Cable
  initial: End
  onBack: () => void
}

const pages = ['Prepare', 'Wire', 'Check'] as const

export function CableBench({ length, channel, cable, initial, onBack }: Props) {
  const { wiring: network, save: onSave, openBoard } = use(WiringContext)!
  const [end, setEnd] = useState(initial)
  const [page, setPage] = useState<typeof pages[number]>(cable[initial].stripped ? 'Wire' : 'Prepare')
  const label = (side: End) => network.devices.find(m => m.id === channel[side])?.label
  const side = cable[end]
  const { device, connections, layout } = boxAt(network, channel[end])
  if (!device) return null
  const locked = cores.filter(({ core }) => endSeat(network, channel, end, core)?.clamped).length
  const seated = ends.some(key => cores.some(({ core }) => endSeat(network, channel, key, core)))
  const testing = page === 'Check'
  const preparing = page === 'Prepare' || !side.stripped
  function strip() {
    onSave(withCable(network, channel, { ...cable, [end]: { ...side, stripped: true } }))
    setPage('Wire')
  }

  return <div className="flex h-full flex-col overflow-y-auto text-xs">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-surface px-2 py-1">
      <Button variant="ghost" className="gap-1 px-1 text-xs" onClick={onBack}><ArrowLeft className="size-4" />Cable</Button>
      <span className="hidden max-w-52 truncate font-mono @min-[32rem]:inline">{label('from')} → {label('to')}</span>
      <Tabs value={page} onValueChange={v => setPage(pages.find(p => p === v) ?? page)}>
        <TabsList aria-label="Cable work" className="gap-3 px-1">
          {pages.map(p => <TabsTrigger key={p} value={p} className="data-[state=active]:text-accent">{p}</TabsTrigger>)}
        </TabsList>
      </Tabs>
    </div>
    {!testing && <div className="flex min-h-11 shrink-0 items-center justify-between gap-2 border-b px-3">
      <Tabs value={end} onValueChange={v => setEnd(v === 'to' ? 'to' : 'from')}>
        <TabsList aria-label="Cable end">
          {ends.map(key => <TabsTrigger key={key} value={key} className="data-[state=active]:text-accent">
            <span className="max-w-16 truncate @min-[32rem]:max-w-40">{label(key)}</span>
          </TabsTrigger>)}
        </TabsList>
      </Tabs>
      <span className="truncate text-muted">{kindName[device.kind]}</span>
      <span className={cn('shrink-0 font-mono', locked === 3 ? 'text-success' : 'text-warning')}>{locked}/3 locked</span>
    </div>}
    {testing ? <div className="m-auto w-full max-w-xl p-3 @min-[32rem]:p-6">
      <h2 className="mb-1 text-base font-semibold">Continuity</h2>
      <p className="mb-4 text-muted">Each core needs a locked connection at both ends. Check the terminal names separately.</p>
      <div className="grid grid-cols-4 items-center gap-y-4 font-mono">
        <span className="text-muted">Core</span>
        {ends.map(key => <span className="truncate" key={key}>{label(key)}</span>)}
        <span className="text-right text-muted">Path</span>
        {continuity(network, channel).map(({ core, name, bridge, closed }) =>
          <div key={core} className="contents">
            <span title={name}>{core}</span>
            {ends.map(key => {
              const seat = endSeat(network, channel, key, core)
              return <Button key={key} variant="ghost" className="justify-start px-0 text-xs text-accent"
                onClick={() => { setEnd(key); setPage('Wire') }}>
                {!cable[key].stripped ? 'Strip' : !seat ? 'Loose' : terminalLabel(network, seat.terminal) + (seat.clamped ? '' : ' open')}
              </Button>
            })}
            <span className={cn('text-right', !bridge && closed ? 'text-success' : 'text-warning')}>
              {bridge ? 'Joins ' + bridge : closed ? 'Closed' : 'Open'}
            </span>
          </div>)}
      </div>
      <p className="mt-4 border-t pt-3 text-muted">Tap an end to work on it. A joined pair shares a path through the box terminals.</p>
    </div> : preparing ? <div className="m-auto w-full max-w-lg p-4">
      <div className="flex items-center justify-between gap-2">
        <strong className="truncate text-base">{label(end)} · {decimal(side.tail * 100)} cm tail</strong>
        <span className="shrink-0 font-mono text-muted">3 × {cable.section} mm²</span>
      </div>
      <svg viewBox="0 0 360 170" className="my-4 w-full" aria-label={side.stripped ? 'Exposed conductors' : 'Unstripped cable'}>
        {side.stripped && cores.map(({ core, color }, i) => {
          const y = 33 + i * 52
          const d = 'M120 ' + (76 + i*9) + ' C200 ' + (76 + i*9) + ' 180 ' + y + ' 265 ' + y
          return <g key={core}>
            <path d={'M263 ' + y + 'h27'} className="stroke-copper" strokeWidth="6" />
            <path d={d} fill="none" stroke={color} strokeWidth="11" />
            {core === 'PE' && <path d={d} fill="none" stroke="#c7c049" strokeWidth="4" />}
            <text x="308" y={y+5} className="fill-foreground font-mono text-sm">{core}</text>
          </g>
        })}
        <rect x="10" y="65" width={side.stripped ? 132 : 292} height="40" rx="4" className="fill-plastic-edge" />
        <path d={side.stripped ? 'M10 77H142' : 'M10 77H302'} className="stroke-plastic" strokeWidth="14" />
        {!side.stripped && <path d="M142 54V116" className="stroke-accent" strokeDasharray="4 3" strokeWidth="2" />}
      </svg>
      <Button className="w-full" onClick={side.stripped ? () => setPage('Wire') : strip}>
        {!side.stripped && <Scissors className="size-4" />}{side.stripped ? 'Wire ' : 'Strip jacket at '}{label(end)}
      </Button>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-1 border-t pt-2 text-muted">
        <span>{formatLength(length)} installed</span>
        <Button variant="ghost" className="px-1 text-xs text-warning" disabled={seated} onClick={() => {
          onSave(withCable(network, channel))
          onBack()
        }}><Trash2 className="size-4" />Remove cable</Button>
        {seated && <p className="basis-full">Disconnect both ends before removing the cable.</p>}
      </div>
    </div> : !hasBox(device) ? <div className="m-auto grid gap-4 p-4">
      <strong className="text-base">DB1 · Distribution board</strong>
      <p>Connect the stripped cores in the main board.</p>
      <Button onClick={openBoard}>Open board</Button>
    </div> : <div className="flex min-h-80 flex-1 flex-col @min-[40rem]:flex-row">
      <BoxWorkspace key={device.id} device={device} layout={layout} connections={connections}
        onChange={next => onSave(wireBox(network, device.id, next))}
        controls={(lesson, wiring) => <aside className="shrink-0 border-t bg-surface p-2 @min-[40rem]:w-56 @min-[40rem]:self-stretch @min-[40rem]:border-t-0 @min-[40rem]:border-l">
          <p className="mb-1 px-1 text-muted">To {label(end === 'from' ? 'to' : 'from')} · Tap a wire or entry</p>
          {cores.map(({ core, name }) => {
            const id = wireId(channel.id, core)
            const seat = connections[id]
            return <div key={core} className="flex items-center gap-1">
              <Button variant="ghost" className="min-w-0 flex-1 justify-start px-1 text-xs aria-pressed:text-accent"
                aria-pressed={wiring.selected === id} onClick={() => wiring.select(id)}>{core === 'PE' ? 'Earth' : name}</Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="ghost" disabled={seat?.clamped} aria-label={name + ' entry'} className="gap-1 px-1 text-xs text-accent">
                    {seat?.terminal ?? 'Loose'}<ChevronDown className="size-3" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                  {seat && <DropdownMenuItem onSelect={() => wiring.disconnect(id)}>Disconnect</DropdownMenuItem>}
                  {Object.values(lesson.terminals).map(t => {
                    const used = Object.values(connections).filter(c => c?.terminal === t.id)
                    const slot = t.entries.findIndex((_, i) => !used.some(c => c?.entry === i))
                    const closed = used.some(c => c?.clamped)
                    return <DropdownMenuItem key={t.id} disabled={closed || slot < 0 || seat?.terminal === t.id}
                      onSelect={() => wiring.connect(id, t.id, slot)}>
                      {t.id}<span className="ml-auto text-muted">{closed ? 'Locked' : used.length + '/' + t.entries.length}</span>
                    </DropdownMenuItem>
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
              <Button variant="ghost" disabled={!seat} aria-label={(seat?.clamped ? 'Unlock ' : 'Lock ') + name}
                className={cn('w-16 px-1 text-xs', seat?.clamped ? 'text-success' : 'text-warning')}
                onClick={() => seat && wiring.toggleClamp(seat.terminal)}>{seat?.clamped ? 'Unlock' : 'Lock'}</Button>
            </div>
          })}
          <Button variant="outline" className="mt-2 w-full text-xs" onClick={() => setPage('Check')}>Check continuity</Button>
        </aside>} />
    </div>}
  </div>
}
