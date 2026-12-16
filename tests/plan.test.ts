import { expect, test } from 'bun:test'
import { emptyPlan } from '../convex/schema'
import { asPlan, floorsOf, toSaved, type Layout, type Plan } from '../src/plan/model'
import { metres } from '../src/plan/routes'
import { runCircuit } from '../src/plan/circuit'

const layout: Layout = {
  rooms: [],
  devices: [
    { id: 'supply', kind: 'supply', x: 2, y: 2, label: 'DB' },
    { id: 'j', kind: 'junction', x: 6, y: 4, label: 'J1' },
    { id: 'a', kind: 'lamp', x: 8, y: 4, label: 'L1' },
    { id: 'b', kind: 'lamp', x: 6, y: 8, label: 'L2' },
  ],
  cables: [
    { id: 'in', from: 'supply', to: 'j', via: [{ x: 1, y: 6.5 }, { x: 5, y: 6.5 }] },
    { id: 'first', from: 'j', to: 'a' },
    { id: 'second', from: 'j', to: 'b' },
  ],
}

test('estimates include each leg of a detour and count each branch once', () => {
  // 13 cells on the feed (1 + 4.5 + 4 + 1 + 2.5), then 2 and 4 cells on the two branches.
  expect(metres(layout)).toBe(9.5)
  expect(metres(layout, layout.cables.slice(1))).toBe(3)
})

test('adding a floor preserves earlier wiring and restores both simulated branches after saving', () => {
  const seat = (terminal: string, entry = 0) => ({ terminal, entry, clamped: true })
  const lamp = (id: string) => ({
    [id + ':L']: seat('lamp-L'), [id + ':N']: seat('lamp-N'), [id + ':PE']: seat('lamp-PE'),
  })
  const original: Plan = {
    layout, boxes: {
      j: Object.fromEntries(layout.cables.flatMap(({ id }, index) => [
        [id + ':L', seat('A', index)], [id + ':N', seat('B', index)], [id + ':PE', seat('C', index)],
      ])),
      a: lamp('first'), b: lamp('second'),
    },
  }
  const floors = floorsOf(original)
  floors.push({ ...emptyPlan(), id: 'up', name: 'Upstairs', boxes: { unused: { loose: undefined } } })
  const saved = toSaved(asPlan(floors))
  expect(saved.floors?.[0].boxes.unused).toEqual({})
  const [ground, upstairs] = floorsOf(saved)
  expect(ground.layout).toEqual(layout)
  expect(upstairs.layout.cables).toHaveLength(0)
  expect(upstairs.name).toBe('Upstairs')
  const lit = { kind: 'lamp', lit: true, earthed: true }
  expect(runCircuit(ground, {}).states).toEqual({ a: lit, b: lit })
  const j = { ...ground.boxes.j, 'second:L': undefined }
  const opened = runCircuit({ ...ground, boxes: { ...ground.boxes, j } }, {})
  expect(opened.states).toEqual({ a: lit, b: { ...lit, lit: false } })
})
