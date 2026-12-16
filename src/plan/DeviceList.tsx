import { Input } from '@/components/ui/input'
import { Trash2 } from 'lucide-react'
import { boxProgress } from './box'
import type { CircuitResult, DeviceState } from './circuit'
import { cablesOf, kindName, otherEnd, roomAt, type Boxes, type Device, type Layout, type Room } from './model'

type DeviceListProps = {
  layout: Layout
  boxes: Boxes
  /** Live device states while the power is on; null while it is off. */
  live: CircuitResult['states'] | null
  onPress: (device: Device) => void
  onHover: (deviceId: string | null) => void
  onRemove: (device: Device) => void
  onRename: (room: Room, name: string) => void
}

/** What a device is doing with the power on. */
function liveText(state: DeviceState) {
  if (state.kind === 'switch') return { text: state.on ? 'on' : 'off', tone: state.on ? 'text-lit' : 'text-muted' }
  if (state.kind === 'lamp') {
    if (!state.lit) return { text: 'dark', tone: 'text-muted' }
    return state.earthed ? { text: 'lit', tone: 'text-lit' } : { text: 'lit · NO PE', tone: 'text-warning' }
  }
  return { text: state.readout.text, tone: state.readout.ok ? 'text-success' : 'text-warning' }
}

/**
 * Devices grouped by the room they stand in. With the power off each row shows wiring progress
 * and what the device is cabled to; with it on, what the device is doing. Room names edit in place.
 */
export function DeviceList({ layout, boxes, live, onPress, onHover, onRemove, onRename }: DeviceListProps) {
  const devices = layout.devices.filter((device) => device.kind !== 'supply')
  const groups = [
    ...layout.rooms.map((room) => ({ room, devices: devices.filter((device) => roomAt(layout.rooms, device) === room) })),
    { room: null, devices: devices.filter((device) => !roomAt(layout.rooms, device)) },
  ].filter(({ room, devices: members }) => room || members.length > 0)

  if (groups.length === 0) return <p className="text-xs text-muted">Rooms and devices will appear here.</p>

  function status(device: Device) {
    const state = live?.[device.id]
    if (state) return liveText(state)
    const links = cablesOf(layout, device.id).map((cable) => otherEnd(layout, cable, device.id)?.label ?? '?')
    return links.length > 0 ? { text: links.join(' '), tone: 'text-muted' } : { text: 'no cable', tone: 'text-warning' }
  }

  function dot(device: Device) {
    const { done, total } = boxProgress(device, layout, boxes)
    if (total === 0) return 'border border-muted'
    return done === total ? 'bg-success' : 'bg-warning'
  }

  return (
    <div className="grid content-start gap-4 text-sm">
      {groups.map(({ room, devices: members }) => (
        <section key={room?.id ?? 'outside'} aria-label={room?.name ?? 'Outside rooms'}>
          {room ? (
            <Input
              key={room.name}
              maxLength={50}
              readOnly={!!live}
              defaultValue={room.name}
              aria-label="Room name"
              className="-mx-1.5 mb-1 min-h-8 w-[calc(100%+0.75rem)] rounded border-0 bg-transparent px-1.5 py-0.5 text-xs font-semibold hover:bg-raised focus:bg-raised focus:outline-none"
              onBlur={(event) => {
                const name = event.currentTarget.value.trim()
                if (name && name !== room.name) onRename(room, name)
                else event.currentTarget.value = room.name
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') event.currentTarget.blur()
              }}
            />
          ) : (
            <h3 className="mb-1 text-xs font-semibold">Outside rooms</h3>
          )}
          <ul className="grid">
            {members.map((device) => {
              const { text, tone } = status(device)
              return (
                <li key={device.id} className="group -mx-1.5 flex items-center rounded hover:bg-raised">
                  <button
                    type="button"
                    className="flex min-h-8 min-w-0 flex-1 items-center gap-2 px-1.5 text-left focus-visible:outline-2 focus-visible:outline-accent"
                    onClick={() => onPress(device)}
                    onPointerEnter={() => onHover(device.id)}
                    onPointerLeave={() => onHover(null)}
                    onFocus={() => onHover(device.id)}
                    onBlur={() => onHover(null)}
                  >
                    {!live && <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${dot(device)}`} />}
                    <span className="flex-1 truncate">{device.label} {kindName[device.kind]}</span>
                    <span className={`truncate font-mono text-xs ${tone}`}>{text}</span>
                  </button>
                  {!live && (
                    <button
                      type="button"
                      aria-label={`Remove ${device.label}`}
                      className="flex size-8 shrink-0 items-center justify-center text-muted hover:text-foreground focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100"
                      onClick={() => onRemove(device)}
                    >
                      <Trash2 className="size-3.5" aria-hidden="true" />
                    </button>
                  )}
                </li>
              )
            })}
          </ul>
        </section>
      ))}
    </div>
  )
}
