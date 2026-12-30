import { ArrowLeft, ChevronDown, Pin, RotateCcw, Volume2, VolumeX } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'
import type { CircuitResult } from '../plan/circuit'
import { kindName, type Plan } from '../plan/model'
import type { Fixture, Installation } from './installation'
import { acVolts, contactsFor, continuityNet, leads, type Contact, type Lead } from './meter'
import { MeterBench } from './MeterBench'
import type { Wall } from './model'
import { PowerScene } from './PowerScene'
import { detectRooms } from './rooms'

type Props = {
  walls: Wall[]
  installation: Installation
  circuit: Plan
  devices: Fixture[]
  power: boolean
  result?: CircuitResult
  on: Partial<Record<string, boolean>>
  flip: (positions: Props['on']) => void
  onClose: () => void
  fault?: string
}

/** One short tone on contact, including when a switch closes under stationary probes. */
function useContinuityTone(closed: boolean) {
  useEffect(() => {
    if (!closed || !window.AudioContext) return
    const context = new AudioContext()
    const tone = context.createOscillator()
    const gain = context.createGain()
    const t = context.currentTime
    tone.frequency.value = 1200
    gain.gain.setValueAtTime(0.06, t)
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.17)
    tone.connect(gain).connect(context.destination)
    tone.onended = () => void context.close()
    tone.start()
    tone.stop(t + 0.18)
    return () => {
      tone.onended = null
      if (context.state !== 'closed') void context.close()
    }
  }, [closed])
}

export default function Multimeter({ walls, installation, devices, circuit, power, result, on, flip, onClose, fault }: Props) {
  const [focus, setFocus] = useState<string>()
  const [points, setPoints] = useState<Partial<Record<Lead, string>>>({})
  const [active, setActive] = useState<Lead>('red')
  const [pinned, setPinned] = useState<Lead>()
  const [sound, setSound] = useState(true)
  const floor = useMemo(() => detectRooms(walls), [walls])
  const contacts = useMemo(() => devices.flatMap(d => contactsFor(d, circuit.board)), [devices, circuit.board])
  const device = devices.find(d => d.id === focus)
  const red = contacts.find(c => c.node === points.red)
  const black = contacts.find(c => c.node === points.black)
  const probes = { red, black }
  const lock = pinned && probes[pinned] ? pinned : undefined
  const both = !!red && !!black
  const connected = !power && both && continuityNet(circuit, on).same(red.node, black.node)
  const volts = power && both && result?.network ? acVolts(result.network, red.node, black.node) : undefined
  const reading = !both ? '– –' : !power ? connected ? 'Closed' : 'OL' : typeof volts === 'number' ? volts + ' V' : 'Floating'
  useContinuityTone(connected && sound)

  function place(lead: Lead, contact: Contact) {
    if (lead === lock) return
    setPoints({ ...points, [lead]: contact.node })
    const other = lead === 'red' ? 'black' : 'red'
    setActive(probes[other] ? lead : other)
  }

  const controls = [
    ...devices.filter(d => d.kind === 'switch').map(d => ({ id: d.id, label: d.label, enabled: !!on[d.id] })),
    ...(circuit.board?.modules ?? []).map(m => ({ id: m.id, label: m.label, enabled: on[m.id] ?? true })),
  ]
  const hint = !devices.length ? 'Place a device in Build first.' : !device ? 'Tap a device to see its contacts.'
    : 'Drag a probe or tap a contact for ' + active + '.'
  const mode = power ? 'AC volts' : 'Continuity'
  const listClass = 'max-h-[min(22rem,var(--radix-dropdown-menu-content-available-height))] max-w-64 overflow-y-auto'
  return <div className="flex h-full flex-col overflow-y-auto text-xs">
    <div className="flex flex-wrap items-center gap-x-1 border-b bg-surface p-1">
      <Button variant="ghost" className="gap-1 px-2 text-xs" onClick={() => device ? setFocus(undefined) : onClose()}>
        <ArrowLeft className="size-4" />{device ? 'Room' : 'Test'}
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" disabled={!devices.length} aria-label="Choose device" className="min-w-0 max-w-40 gap-1 px-2 text-xs text-accent">
            <span className="truncate">{device ? device.label + ' · ' + kindName[device.kind] : 'Device'}</span><ChevronDown className="size-3 shrink-0" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent className={listClass}>
          {devices.map(d => <DropdownMenuItem key={d.id} onSelect={() => setFocus(d.id)}>
            <span className="truncate">{d.label} · {kindName[d.kind]}</span>
          </DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>
      {!!controls.length && <DropdownMenu>
        <DropdownMenuTrigger asChild><Button variant="outline" className="ml-auto gap-1 px-2 text-xs">Switches<ChevronDown className="size-3" /></Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end" className={listClass}>
          {controls.map(c => <DropdownMenuItem key={c.id} onSelect={() => flip({ ...on, [c.id]: !c.enabled })}>
            <span className="truncate">{c.label}</span><span className={cn('ml-auto', c.enabled ? 'text-success' : 'text-muted')}>{c.enabled ? 'On' : 'Off'}</span>
          </DropdownMenuItem>)}
        </DropdownMenuContent>
      </DropdownMenu>}
    </div>
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2 text-muted">
      <span>{hint}</span>{fault && <span className="text-warning">{fault}</span>}
    </div>
    <div className="relative isolate flex min-h-60 flex-1 flex-col overflow-hidden">
      <div className="absolute inset-0 flex" inert={!!device} aria-hidden={!!device}>
        <PowerScene walls={walls} floor={floor} devices={devices} installation={installation} plan={false} live={power}
          states={result?.states ?? {}} probes={probes} select={setFocus} highlighted={[]} draft={[]} tap={() => {}} />
      </div>
      {device && <MeterBench key={device.id} device={device} board={circuit.board} contacts={contacts.filter(c => c.device === device.id)}
        probes={probes} pinned={lock} active={active} place={place} select={setActive} power={power} reading={reading}
        on={on} flip={flip} />}
    </div>
    <footer className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t bg-surface p-3">
      <div className="flex items-center justify-between gap-2 @max-[38rem]:w-full @min-[38rem]:min-w-36">
        <div>
          <span className="text-muted">{mode}{reading === 'OL' && ' · Open'}</span>
          <output aria-label="Meter reading" className={cn('block font-mono text-2xl', both && 'text-success',
            (reading === 'Floating' || reading === 'OL') && 'text-warning')}>{reading}</output>
        </div>
        {!power && <Button size="icon" variant="ghost" className="size-8" aria-label="Continuity sound" aria-pressed={sound}
          onClick={() => setSound(!sound)}>{sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}</Button>}
        <Button size="icon" variant="ghost" aria-label="Lift probes" title="Lift probes" disabled={!red && !black}
          onClick={() => { setPoints({}); setPinned(undefined); setActive('red') }}><RotateCcw className="size-4" /></Button>
      </div>
      {leads.map(lead => {
        const contact = probes[lead]
        const fixed = lock === lead
        return <div key={lead} className={cn('flex min-w-0 flex-1 items-center border-b border-transparent', active === lead && 'border-accent')}>
          <Button variant="ghost" className="min-w-0 flex-1 justify-start gap-1.5 px-1 text-xs disabled:opacity-100 @max-[22rem]:gap-1 @max-[22rem]:px-0" aria-pressed={lead === active}
            aria-label={'Select ' + lead + ' probe'} disabled={fixed} onClick={() => setActive(lead)}>
            <span className={cn('size-3 shrink-0 rounded-full bg-handle-main', lead === 'black' && 'border border-muted bg-background')} />
            <span className="min-w-0 text-left"><span className="capitalize">{lead}</span>{fixed && <span className="text-accent @max-[22rem]:hidden"> · Pinned</span>}
              <span className="block break-words font-mono text-foreground @max-[22rem]:text-[11px]" title={contact?.label}>{contact?.label ?? 'Loose'}</span>
            </span>
          </Button>
          <Button size="icon" variant="ghost" disabled={!contact} aria-label={(fixed ? 'Unpin ' : 'Pin ') + lead + ' probe'}
            className={cn('w-8 shrink-0', fixed && 'text-accent')} onClick={() => {
              setPinned(fixed ? undefined : lead)
              if (!fixed) setActive(lead === 'red' ? 'black' : 'red')
            }}><Pin className={cn('size-4', fixed && 'fill-accent')} /></Button>
        </div>
      })}
    </footer>
  </div>
}
