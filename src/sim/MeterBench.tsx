import { ChevronDown } from 'lucide-react'
import { useState, type PointerEvent } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Switch } from '@/components/ui/switch'
import { cn } from '@/lib/utils'
import { specOf, type Board, type RailModule } from '../board/model'
import type { Device } from '../plan/model'
import { leads, type Contact, type Lead } from './meter'
import { distance, type Point } from './model'

type Props = {
  device: Device
  board?: Board
  contacts: Contact[]
  probes: Record<Lead, Contact | undefined>
  active: Lead
  pinned?: Lead
  place: (lead: Lead, contact: Contact) => void
  select: (lead: Lead) => void
  power: boolean
  reading: string
  on: Partial<Record<string, boolean>>
  flip: (positions: Props['on']) => void
}

type Tip = Point & { lead: Lead; pointer: number }
const paint = { red: 'var(--color-handle-main)', black: 'var(--color-background)' }
const metal = 'var(--color-plastic-edge)'
const ink = 'var(--color-cabinet)'
const paper = 'var(--color-plastic)'

/** In the same order as the hardware model, including the three auxiliary connectors. */
function locations(kind: Device['kind'], count: number, module?: RailModule) {
  const row = (n: number, y: number, gap = 88) =>
    Array.from({ length: n }, (_, i) => ({ x: 179 + (i - (n - 1) / 2) * gap, y }))
  if (kind === 'outlet') return [{ x: 129, y: 151 }, { x: 179, y: 76 }, { x: 229, y: 151 }, ...row(3, 275)]
  if (kind === 'switch') return [...row(2, 77, 116), ...row(2, 168, 116), ...row(3, 275)]
  if (module) return [...row(count / 2, 77, 76), ...row(count / 2, 244, 76)]
  return row(count, 154, 96)
}

export function MeterBench({ device, board, contacts, probes, active, pinned, place, select, power, reading, on, flip }: Props) {
  const [group, setGroup] = useState<string>()
  const [drag, setDrag] = useState<Tip>()
  const cabinet = device.kind === 'supply' && board
  const groups = cabinet ? [...cabinet.modules, { id: 'bars', label: 'N / PE bars' }] : []
  const page = groups.find(g => g.id === group) ?? groups[0]
  const module = cabinet ? cabinet.modules.find(m => m.id === page.id) : undefined
  const shown = contacts.filter(c => c.group === (page?.id ?? device.id))
  const positions = locations(device.kind, shown.length, module)
  const control = device.kind === 'switch' ? device : module
  const enabled = control ? on[control.id] ?? !!module : false
  const socket = device.kind === 'outlet'
  const connectors = socket || device.kind === 'switch'
  const hit = (point: Point) => positions.findIndex(p => distance(p, point) < 38)
  const hover = drag ? hit(drag) : -1

  function tip(e: PointerEvent<SVGGElement>, lead: Lead): Tip {
    const matrix = e.currentTarget.ownerSVGElement!.getScreenCTM()!
    const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse())
    return { x, y, lead, pointer: e.pointerId }
  }

  return <section aria-label="Meter close-up" className="relative z-10 flex min-h-0 flex-1 flex-col bg-viewport">
    {(page || control) && <div className="flex items-center justify-center gap-4 px-2">
      {page && <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline" aria-label="Board contacts" className="px-2 text-xs">
          {page.label}<ChevronDown className="size-3" />
        </Button></DropdownMenuTrigger>
        <DropdownMenuContent className="max-h-64 overflow-y-auto">{groups.map(g =>
          <DropdownMenuItem key={g.id} onSelect={() => setGroup(g.id)}>{g.label}</DropdownMenuItem>)}</DropdownMenuContent>
      </DropdownMenu>}
      {control && <label className="flex min-h-10 items-center gap-2">
        {control.label} · {enabled ? 'On' : 'Off'}
        <Switch aria-label={'Toggle ' + control.label} checked={enabled} onCheckedChange={v => flip({ ...on, [control.id]: v })} />
      </label>}
    </div>}
    <svg viewBox="0 0 680 430" className="min-h-0 w-full flex-1 touch-none font-mono select-none" textAnchor="middle">
      <defs>
        <linearGradient id="plate" x2="0.8" y2="1">
          <stop stopColor="var(--color-foreground)" /><stop offset=".52" stopColor={paper} /><stop offset="1" stopColor={metal} />
        </linearGradient>
        <linearGradient id="display" x2="0.25" y2="1">
          <stop stopColor="var(--color-success)" /><stop offset="1" stopColor={paper} />
        </linearGradient>
      </defs>
      <g fill="url(#plate)" stroke={metal} strokeWidth="3">
        {connectors ? <>
          <rect x="61" y="12" width="236" height="209" rx="14" />
          {socket ? <>
            <circle cx="179" cy="117" r="95" fill={metal} />
            <circle cx="179" cy="121" r="85" />
            <rect x="166" y="21" width="26" height="20" rx="3" />
            <rect x="166" y="192" width="26" height="17" rx="3" />
          </> : <rect x="84" y="29" width="190" height="174" rx="6" fill={ink} />}
          {positions.slice(-3).map(p => <g key={p.x}>
            <rect x={p.x - 36} y="234" width="72" height="64" rx="5" />
            <rect x={p.x - 30} y="237" width="60" height="22" rx="3" className="fill-warning" stroke="none" />
          </g>)}
        </> : module ? <>
          <rect x="25" y="22" width="308" height="257" rx="8" />
          <rect x="36" y="106" width="286" height="79" rx="4" fill={ink} />
          <rect x="122" y={enabled ? 113 : 147} width="114" height="31" rx="4" className="fill-handle-rcd" />
          <text x="179" y={enabled ? 136 : 170} fill={paper} stroke="none" fontSize="21">{module.label} {specOf(module).rating}</text>
        </> : <>
          <rect x="28" y="93" width="302" height="101" rx="10" />
          {positions.map(p => <rect key={p.x} x={p.x - 41} y="101" width="82" height="83" rx="5" className={cabinet ? 'fill-copper' : 'fill-plastic'} />)}
        </>}
      </g>
      {shown.map((c, i) => {
        const { x, y } = positions[i]
        const selected = leads.find(l => probes[l]?.node === c.node)
        const hole = socket && i < 3
        return <g key={c.node} transform={`translate(${x} ${y})`} onClick={() => place(active, c)} className="cursor-pointer">
          <circle r="34" fill="transparent" />
          <circle r="19" fill={hole ? ink : metal} stroke={hover === i ? 'var(--color-accent)' : selected ? paint[selected] : ink} strokeWidth={hover === i || selected ? 6 : 2} />
          {!hole && <path d="M-9 7L9 -7" stroke={ink} strokeWidth="4" />}
          <text y="-25" fill={device.kind === 'switch' && i < 4 ? paper : ink} fontWeight="bold" fontSize="21">{c.marking}</text>
        </g>
      })}
      <Instrument power={power} reading={drag ? '– –' : reading} />
      {leads.map(lead => {
        const index = shown.findIndex(c => c.node === probes[lead]?.node)
        const held = drag?.lead === lead
        const remote = index < 0 && probes[lead]
        const red = lead === 'red'
        const sign = red ? 1 : -1
        const { x, y } = held ? drag : positions[index] ?? { x: red ? 92 : 268, y: 317 }
        const length = Math.min(127, Math.max(70, 386 - y))
        const angle = sign * (x < 80 ? 15 : 30)
        const baseX = x - length * Math.sin(angle * Math.PI / 180)
        const baseY = y + length * Math.cos(angle * Math.PI / 180)
        const cable = `M${red ? 480 : 575} 309 C${red ? 493 : 603} 418 ${baseX} ${Math.min(438, baseY + 240)} ${baseX} ${baseY}`
        const color = paint[lead]
        if (remote && !held && pinned === lead) return <g key={lead}>
          <path d={`M${red ? 480 : 575} 309 Q520 406 175 362`} fill="none" stroke={metal} strokeWidth="10" />
          <path d={`M${red ? 480 : 575} 309 Q520 406 175 362`} fill="none" stroke={color} strokeWidth="8" />
          <rect x="61" y="338" width="200" height="48" rx="6" fill={ink} stroke={metal} />
          <circle cx="83" cy="362" r="8" fill={color} stroke={metal} />
          <text x="176" y="369" fontSize="20" fill={paper}>{remote.label.slice(0, 12)}</text>
        </g>
        return <g key={lead} opacity={remote && !held ? 0.5 : 1}>
          <path d={cable} fill="none" stroke={ink} strokeWidth="12" />
          <path d={cable} fill="none" stroke={color} strokeWidth="8" />
          <g transform={`translate(${x} ${y}) rotate(${angle}) scale(1 ${length / 127})`} fill={color}
            className={cn('cursor-grab', held && 'cursor-grabbing', pinned === lead && 'pointer-events-none')}
            onPointerDown={e => {
              if (!e.isPrimary || e.button !== 0 || drag) return
              e.currentTarget.setPointerCapture(e.pointerId)
              select(lead)
            }} onPointerMove={e => {
              if (e.currentTarget.hasPointerCapture(e.pointerId) && e.buttons) setDrag(tip(e, lead))
            }} onPointerUp={e => {
              if (!e.currentTarget.hasPointerCapture(e.pointerId)) return
              const target = shown[hit(tip(e, lead))]
              if (drag && target) place(lead, target)
              setDrag(undefined)
            }} onLostPointerCapture={e => { if (drag?.pointer === e.pointerId) setDrag(undefined) }}>
            <rect x="-24" y="21" width="48" height="113" fill="transparent" />
            <path d="M0 0V47" stroke={metal} strokeWidth="7" />
            <path d="M-1 0V43" stroke={paper} strokeWidth="2" />
            <rect x="-7" y="29" width="14" height="35" rx="4" stroke={metal} />
            <rect x="-13" y="51" width="26" height="76" rx="6" stroke={active === lead ? 'var(--color-accent)' : metal} strokeWidth="2" />
            <rect x="-21" y="48" width="42" height="9" rx="4" stroke={metal} />
            <path d="M-7 64V113" stroke={paper} strokeWidth="2" opacity=".36" />
          </g>
        </g>
      })}
    </svg>
    <div className={cn('mx-auto flex max-w-full flex-wrap justify-center gap-1 px-2 pb-2',
      shown.length >= 7 && '@max-[28rem]:grid @max-[28rem]:grid-cols-4')}>
      {shown.map((c, i) => <Button key={c.node} variant="outline" className="min-h-9 min-w-10 gap-1 px-2 font-mono text-xs"
        onClick={() => place(active, c)} aria-label={'Contact ' + c.label}>
        {leads.map(l => probes[l]?.node === c.node && <i key={l} className={cn('size-2 rounded-full bg-handle-main', l === 'black' && 'border border-muted bg-background')} />)}
        {module && (i < shown.length / 2 ? 'In ' : 'Out ')}{c.marking}
      </Button>)}
    </div>
  </section>
}

function Instrument({ power, reading }: { power: boolean; reading: string }) {
  return <g transform="translate(417 23)">
    <rect x="3" y="6" width="218" height="303" rx="25" className="fill-background" />
    <rect width="218" height="303" rx="24" className="fill-test-button" />
    <rect x="10" y="8" width="198" height="287" rx="18" className="fill-cabinet stroke-background" strokeWidth="4" />
    <rect x="28" y="26" width="162" height="73" rx="4" fill="url(#display)" className="stroke-background" strokeWidth="6" />
    <text x="109" y="49" fontSize="15" fontWeight="bold">{power ? 'AC VOLTS' : 'CONTINUITY'}</text>
    <text x="109" y="87" fontSize={reading.length > 6 ? 28 : 38} fontWeight="bold">{reading}</text>
    <circle cx="109" cy="179" r="57" className="fill-background stroke-border" strokeWidth="4" />
    {Array.from({ length: 19 }, (_, i) => <path key={i} d="M109 119v-5" transform={`rotate(${(i - 9) * 13} 109 179)`} stroke={metal} strokeWidth="2" />)}
    <text x="39" y="153" fontSize="19" className={power ? 'fill-accent' : 'fill-plastic'}>V~</text>
    <text x="177" y="153" fontSize="19" className={!power ? 'fill-accent' : 'fill-plastic'}>Ω</text>
    <g transform={`rotate(${power ? -60 : 60} 109 179)`}>
      <circle cx="109" cy="179" r="42" fill={ink} />
      <rect x="96" y="132" width="26" height="94" rx="8" className="fill-background stroke-muted" />
      <rect x="106" y="137" width="6" height="18" rx="2" className="fill-accent" />
    </g>
    {['V Ω', 'COM'].map((s, i) => <g key={s} transform={`translate(${63 + 95 * i} 286)`}>
      <text y="-20" fontSize="17" fill={paper}>{s}</text>
      <circle r="13" fill={ink} stroke={i ? metal : paint.red} strokeWidth="4" />
    </g>)}
  </g>
}
