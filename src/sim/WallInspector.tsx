import { Trash2, X } from 'lucide-react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { angle, decimal, degrees, distance, lengthRange, parseDecimal, resizeWall, wallHeight, type Anchor, type Wall } from './model'

const anchors = ['start', 'centre', 'end'] as const satisfies readonly Anchor[]
const fields = [
  { id: 'length', label: 'Length', unit: 'm', ...lengthRange },
  { id: 'thickness', label: 'Thickness', unit: 'cm', min: 0.1, max: 1000 },
  { id: 'height', label: 'Height', unit: 'm', min: 0.001, max: 40 },
  { id: 'angle', label: 'Angle', unit: '°', min: -360, max: 360 },
] as const

type Props = {
  wall: Wall
  walls: Wall[]
  onChange: (walls: Wall[]) => void
  onElevation: () => void
  onDelete: () => void
  onCuts: () => void
  onCable: () => void
  onClose: () => void
}

export function WallInspector({ wall, walls, onChange, onElevation, onDelete, onCuts, onCable, onClose }: Props) {
  const [fixed, setFixed] = useState<Anchor>('start')
  const length = distance(wall.a, wall.b)
  const radians = angle(wall.a, wall.b)
  const initial = {
    length: decimal(length), thickness: decimal(wall.thickness * 100),
    height: decimal(wall.height ?? wallHeight), angle: decimal(degrees(radians)),
  }
  const [draft, setDraft] = useState<{ wall: Wall; values: typeof initial } | null>(null)
  const values = draft?.wall === wall ? draft.values : initial
  const number = (id: keyof typeof values) => parseDecimal(values[id])
  const invalid = fields.find(({ id, min, max }) => !(number(id) >= min && number(id) <= max))
  const changed = fields.some(({ id }) => values[id] !== initial[id])
  // Editing only thickness or height must leave diagonal endpoints at full precision.
  const next = changed && !invalid ? resizeWall(walls, wall, fixed, {
    length: values.length === initial.length ? length : number('length'),
    radians: values.angle === initial.angle ? radians : number('angle') * Math.PI / 180,
    thickness: values.thickness === initial.thickness ? wall.thickness : number('thickness') / 100,
    height: values.height === initial.height ? wall.height ?? wallHeight : number('height'),
  }) : null

  return (
    <form aria-label="Wall properties" onSubmit={event => {
      event.preventDefault()
      if (!next) return
      setDraft(null)
      onChange(next)
    }} className="flex max-h-[65%] shrink-0 flex-col gap-3 overflow-y-auto border-t bg-surface p-3 text-xs @min-[42rem]:max-h-full @min-[42rem]:w-56 @min-[42rem]:border-t-0 @min-[42rem]:border-l @min-[42rem]:p-4">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">Wall</h2>
        <Button variant="ghost" className="-my-2 px-1 text-xs text-accent" onClick={onElevation}>Wall elevation</Button>
        <Button variant="ghost" className="-my-2 px-1 text-xs text-accent" onClick={onCuts}>Cuts</Button>
        <Button size="icon" variant="ghost" aria-label="Close wall properties" className="-my-2 -mr-2 size-8" onClick={onClose}><X className="size-4" /></Button>
      </div>
      <div className="grid grid-cols-2 gap-2 @min-[42rem]:grid-cols-1 @min-[42rem]:gap-3">
        {fields.map(({ id, label, unit }) => (
          <label key={id} className="grid gap-1 text-muted">
            {label}
            <span className="relative">
              <Input aria-label={label} inputMode="decimal" value={values[id]} aria-invalid={invalid?.id === id}
                onFocus={event => event.target.select()} onChange={event => setDraft({ wall, values: { ...values, [id]: event.target.value } })}
                className="px-2 pr-8 font-mono text-base aria-invalid:border-warning @min-[42rem]:text-sm" />
              <span className="pointer-events-none absolute inset-y-0 right-2 flex items-center">{unit}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 @min-[42rem]:grid @min-[42rem]:gap-3">
        <span className="text-muted">Keep fixed</span>
        <Tabs value={fixed} onValueChange={value => setFixed(anchors.find(a => a === value) ?? fixed)}>
          <TabsList aria-label="Keep fixed" className="gap-4">
            {anchors.map(a => <TabsTrigger key={a} value={a} className="capitalize">{a}</TabsTrigger>)}
          </TabsList>
        </Tabs>
      </div>
      {!!wall.channels?.length && <Button variant="outline" className="text-xs" onClick={onCable}>Cable</Button>}
      {changed && !next && <p role="alert" className="text-warning">{invalid
        ? `${invalid.label} must be between ${invalid.min} and ${invalid.max} ${invalid.unit}.`
        : 'This would collapse a joined wall.'}</p>}
      <div className="mt-1 flex gap-2 @min-[42rem]:mt-3 @min-[42rem]:flex-col">
        <Button type="submit" className="flex-1" disabled={!next}>Apply</Button>
        <Button variant="ghost" onClick={onDelete} className="text-warning"><Trash2 className="size-4" />Delete wall</Button>
      </div>
    </form>
  )
}
