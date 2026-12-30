import { expect, test } from 'bun:test'
import { emptyPlan } from '../convex/schema'
import { asPlan, floorsOf, toSaved, type Layout, type Plan } from '../src/plan/model'
import { metres } from '../src/plan/routes'
import { boxAt, continuity, runLength, wireBox } from '../src/sim/cables'
import { joinWalls } from '../src/sim/joins'
import { detectRooms } from '../src/sim/rooms'
import { resizeWall } from '../src/sim/model'
import { newBoard, terminalId } from '../src/board/model'
import { circuitPlan, installationWiring, saveWiring, type Installation } from '../src/sim/installation'
import { installationError, measureRoute } from '../src/sim/routes'
import { acVolts, contactsFor, continuityNet } from '../src/sim/meter'
import { runCircuit, traceModule } from '../src/plan/circuit'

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

test('adding a floor preserves walls and earlier wiring, and restores both simulated branches after saving', () => {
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
    walls: [{ id: 'w', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.25 }],
  }
  const upstairsWalls = [{ id: 'u', a: { x: 0, y: 0 }, b: { x: 0, y: 3 }, thickness: 0.12, height: 3.1 }]
  const floors = floorsOf(original)
  floors.push({ ...emptyPlan(), id: 'up', name: 'Upstairs', boxes: { unused: { loose: undefined } }, walls: upstairsWalls })
  const saved = toSaved(asPlan(floors))
  expect(saved.floors?.[0].boxes.unused).toEqual({})
  const [ground, upstairs] = floorsOf(saved)
  expect(ground.layout).toEqual(layout)
  expect(upstairs.layout.cables).toHaveLength(0)
  expect(upstairs.name).toBe('Upstairs')
  expect(ground.walls).toEqual(original.walls)
  expect(upstairs.walls).toEqual(upstairsWalls)
  const lit = { kind: 'lamp', lit: true, earthed: true }
  expect(runCircuit(ground, {}).states).toEqual({ a: lit, b: lit })
  const j = { ...ground.boxes.j, 'second:L': undefined }
  const opened = runCircuit({ ...ground, boxes: { ...ground.boxes, j } }, {})
  expect(opened.states).toEqual({ a: lit, b: { ...lit, lit: false } })
})

test('resizing a shared wall keeps both joins intact and rejects a collapsed neighbour', () => {
  const wall = { id: 'middle', a: { x: 0, y: 0 }, b: { x: 4, y: 0 }, thickness: 0.25 }
  const walls = [
    wall,
    { ...wall, id: 'left', a: { x: 0, y: 3 }, b: { ...wall.a } },
    { ...wall, id: 'right', a: { ...wall.b }, b: { x: 6, y: 0 } },
  ]
  const edit = { length: 6, radians: 0, height: 3.1, thickness: 0.18 }
  const resized = resizeWall(walls, wall, 'centre', edit)
  expect(resized).toEqual([
    { ...wall, a: { x: -1, y: 0 }, b: { x: 5, y: 0 }, height: 3.1, thickness: 0.18 },
    { ...walls[1], b: { x: -1, y: 0 } },
    { ...walls[2], a: { x: 5, y: 0 } },
  ])
  expect(resizeWall(walls, wall, 'start', edit)).toBeNull()
  expect(wall.b.x).toBe(4)
})

test('one stroke through a crossing and a T preserves every branch and its dimensions', () => {
  const branch = { id: 'branch', a: { x: 2, y: 1 }, b: { x: 2, y: 3 }, thickness: 0.12 }
  const crossing = { ...branch, id: 'cross', a: { x: 5, y: 0 }, b: { x: 5, y: 4 } }
  const stroke = { id: 'new', a: { x: 7, y: 1 }, b: { x: 0, y: 1 }, thickness: 0.25, height: 3.1 }
  const before = [branch, crossing]
  const walls = joinWalls([...before, stroke], before)
  if (!walls) throw new Error('Expected two joins')
  const junction = { x: 5, y: 1 }
  expect(walls).toEqual([
    branch,
    { ...crossing, b: junction }, { ...crossing, id: expect.any(String), a: junction },
    { ...stroke, b: junction }, { ...stroke, id: expect.any(String), a: junction, b: branch.a },
    { ...stroke, id: expect.any(String), a: branch.a },
  ])
  expect(new Set(walls.map(w => w.id)).size).toBe(walls.length)
  expect(joinWalls(walls)).toEqual(walls)
  expect(joinWalls([...walls, { ...stroke, id: 'duplicate' }], walls)).toBeNull()
})

const shell = [
  { id: 'north', a: { x: 0, y: 0 }, b: { x: 5, y: 0 }, thickness: 0.25 },
  { id: 'east', a: { x: 5, y: 0 }, b: { x: 5, y: 5 }, thickness: 0.25 },
  { id: 'south', a: { x: 5, y: 5 }, b: { x: 0, y: 5 }, thickness: 0.25 },
  { id: 'west', a: { x: 0, y: 5 }, b: { x: 0, y: 0 }, thickness: 0.25 },
]

test('a short gap leaves the floor open even if the thick wall meshes touch', () => {
  const open = detectRooms([...shell.slice(0, 3), { ...shell[3], b: { x: 0, y: 0.05 } }])
  expect(open.ends).toHaveLength(2)
  expect(open.rooms).toHaveLength(0)
  expect(detectRooms(shell).total).toBeCloseTo(4.75 ** 2)
})

test('an L-shaped partition deducts the material exactly once from usable floor area', () => {
  const walls = joinWalls([...shell,
    { id: 'vertical', a: { x: 3, y: 0 }, b: { x: 3, y: 3 }, thickness: 0.12 },
    { id: 'horizontal', a: { x: 5, y: 3 }, b: { x: 3, y: 3 }, thickness: 0.12 },
  ])
  if (!walls) throw new Error('Expected the partition to join both outer walls')
  const { rooms, total } = detectRooms(walls)
  expect(rooms).toHaveLength(2)
  // The larger room loses the top-right rectangle, including both partition legs.
  const [small, large] = rooms.map(room => room.area).sort((a, b) => a - b)
  expect(small).toBeCloseTo(1.815 * 2.815, 5)
  expect(large).toBeCloseTo(4.75 ** 2 - 1.935 * 2.935, 5)
  expect(rooms.find(room => room.area === large)?.perimeter).toBeCloseTo(19)
  expect(total).toBeCloseTo(4.75 ** 2 - 4.75 * 0.12, 5)
})

test('splitting a wall preserves cuts, devices and openings at their original positions after saving', () => {
  const door = { id: 'door', kind: 'door', offset: 0.5, width: 0.9, height: 2.1, hinge: 'right', flipped: true } as const
  const window = { id: 'window', kind: 'window', offset: 3, width: 1.4, height: 1.2, sill: 0.9 } as const
  const socket = { id: 'outlet', label: 'O1', kind: 'outlet', face: -1, offset: 3.5, height: 0.3 } as const
  const box = { id: 'box', label: 'J1', kind: 'junction', face: -1, offset: 2.5, height: 2.2,
    recess: { diameter: 0.068, depth: 0.05 } } as const
  const cable = {
    section: 2.5 as const,
    from: { tail: 0.2, stripped: true, seats: { L: { terminal: 'A', entry: 0, clamped: true } } },
    to: { tail: 0.35, stripped: true, seats: { L: { terminal: 'L', entry: 1, clamped: true } } },
  }
  const channel = { id: 'cut', from: 'box', to: 'outlet', via: [{ x: 2.5, y: 0.3 }], width: 0.025, depth: 0.02, cable }
  const original = { ...shell[0], openings: [door, window], mounts: [socket, box], channels: [channel] }
  const crossing = (x: number) => ({ id: 'divider', a: { x, y: 0 }, b: { x, y: 3 }, thickness: 0.12 })
  const walls = joinWalls([original, crossing(2)], [original])
  if (!walls) throw new Error('Expected a split between openings')
  const saved = toSaved({ ...emptyPlan(), walls })
  const [ground] = floorsOf(saved)
  expect(ground.walls?.flatMap(w => w.openings ?? [])).toEqual([door, { ...window, offset: 1 }])
  expect(ground.walls?.flatMap(w => w.mounts ?? [])).toEqual([{ ...socket, offset: 1.5 }, { ...box, offset: 0.5 }])
  expect(ground.walls?.flatMap(w => w.channels ?? [])).toEqual([{ ...channel, via: [{ x: 0.5, y: 0.3 }] }])
  const host = ground.walls?.find(w => w.channels?.length)
  const run = host?.channels?.[0]
  if (!host || !run?.cable) throw new Error('Missing installed cable')
  expect(runLength(host, run, run.cable)).toBeCloseTo(3.45)
  expect(continuity(host, run).filter(c => c.closed).map(c => c.core)).toEqual(['L'])
  expect(joinWalls([original, crossing(2.75)], [original])).toBeNull()
  const acrossWindow = { ...channel, via: [{ x: 2.5, y: 1.2 }, { x: 3.5, y: 1.2 }] }
  expect(joinWalls([{ ...original, channels: [acrossWindow] }], [original])).toBeNull()
  expect(joinWalls([{ ...original, openings: [] }, crossing(3.5)], [original])).toBeNull()
  expect(joinWalls([{ ...original, openings: [door, { ...window, sill: 0.3 }] }], [original])).toBeNull()
  expect(joinWalls([original, crossing(3.2)], [original])).toBeNull()
  expect(joinWalls([{ ...original, height: 2 }], [original])).toBeNull()
  expect(joinWalls([{ ...original, openings: [door, { ...window, offset: 1 }] }], [original])).toBeNull()
})

test('rewiring a shared box updates both cable ends on that clamp and exposes a remote bridge', () => {
  const seat = (terminal: string, entry: number) => ({ terminal, entry, clamped: true })
  const cable = (entry: number) => ({
    section: 1.5 as const,
    from: { tail: 0.2, stripped: true, seats: { L: seat('A', entry), N: seat('B', entry) } },
    to: { tail: 0.2, stripped: true, seats: { L: seat('L', 0), N: seat('N', 0) } },
  })
  const a = { id: 'a', from: 'box', to: 'first', width: 0.025, depth: 0.02, via: [], cable: cable(0) }
  const b = { ...a, id: 'b', to: 'second', cable: cable(1) }
  const walls = [{ ...shell[0], channels: [a] }]
  const installation = { lamps: [], routes: [{ ...b, ceiling: true }] }
  const original = installationWiring(walls, installation)
  const crossed = wireBox(original, 'second', { 'b:L': seat('L', 0), 'b:N': seat('L', 1) })
  expect(continuity(crossed, a).find(c => c.core === 'L')?.bridge).toBe('N')
  const wiring = boxAt(crossed, 'box').connections
  const opened = wireBox(crossed, 'box', {
    ...wiring, 'a:L': { ...seat('A', 0), clamped: false }, 'b:L': { ...seat('A', 1), clamped: false },
  })
  const saved = toSaved({ ...emptyPlan(), ...saveWiring(walls, installation, opened) })
  const restored = installationWiring(saved.walls!, saved.installation!)
  expect(restored.channels).toHaveLength(2)
  for (const run of restored.channels) {
    const result = continuity(restored, run)
    expect(result.find(c => c.core === 'L')?.closed).toBe(false)
    expect(result.find(c => c.core === 'N')?.closed).toBe(true)
  }
  const disconnected = wireBox(restored, 'box', { ...boxAt(restored, 'box').connections, 'b:L': undefined })
  expect(boxAt(disconnected, 'box').connections['b:L']).toBeUndefined()
  expect(boxAt(disconnected, 'box').connections['a:L']).toEqual({ ...seat('A', 0), clamped: false })
})

test('a saved socket short trips and traces only its breaker while the ceiling light still switches', () => {
  const hardware = newBoard(1, ['b10', 'b16'])
  const [lighting, sockets] = hardware.modules
  const input = (id: string) => terminalId(id, 'top', 0)
  const output = (id: string) => terminalId(id, 'bottom', 0)
  hardware.combs = [{ id: 'bus', modules: [lighting.id, sockets.id] }]
  const seats = {
    'grid:L': input(lighting.id), 'grid:N': 'N.0', 'grid:PE': 'PE.0',
    'feed:L': output(lighting.id), 'feed:N': 'N.1', 'feed:PE': 'PE.1',
    'fault:L': output(sockets.id), 'fault:N': 'N.2', 'fault:PE': 'PE.2',
  }
  hardware.seats = Object.fromEntries(Object.entries(seats).map(([id, terminal]) => [id, { terminal, entry: 0 }]))
  hardware.tight = [...Object.values(seats), input(sockets.id)]
  const seat = (terminal: string, entry = 0) => ({ terminal, entry, clamped: true })
  const tail = { stripped: true, tail: 0.2, seats: {} }
  const route = { width: 0.025, depth: 0.02, via: [], ceiling: false }
  const feed = { ...route, id: 'feed', from: 'db', to: 's', via: [{ x: 0.125, y: 0.125 }],
    cable: { section: 1.5 as const, from: tail, to: { ...tail, seats: { L: seat('L'), N: seat('A'), PE: seat('B') } } } }
  const light = { ...route, id: 'light', from: 's', to: 'lamp', ceiling: true, cable: { section: 1.5 as const,
    from: { ...tail, seats: { L: seat('2'), N: seat('A', 1), PE: seat('B', 1) } },
    to: { ...tail, seats: { L: seat('lamp-L'), N: seat('lamp-N'), PE: seat('lamp-PE') } } } }
  const fault = { ...route, id: 'fault', from: 'db', to: 'o',
    cable: { section: 2.5 as const, from: tail, to: { ...tail, seats: { L: seat('L'), N: seat('L', 1), PE: seat('PE') } } } }
  const installation: Installation = {
    supply: { id: 'db', wallId: 'west', face: 1, offset: 3, hardware },
    lamps: [{ id: 'lamp', label: 'L1', x: 2, y: 2 }], routes: [feed, light, fault],
  }
  const walls = [
    { ...shell[0], mounts: [{ id: 's', label: 'S1', kind: 'switch', offset: 2, height: 1.1, face: 1 }] },
    shell[1], shell[2],
    { ...shell[3], mounts: [{ id: 'o', label: 'O1', kind: 'outlet', offset: 1, height: 0.3, face: 1 }] },
  ] satisfies NonNullable<Plan['walls']>
  expect(installationError(walls, installation)).toBeUndefined()
  const saved = toSaved(asPlan(floorsOf({ ...emptyPlan(), walls, installation })))
  const wiring = installationWiring(saved.walls!, saved.installation!)
  const path = measureRoute(feed, wiring.devices, walls, detectRooms(walls).rooms)
  if (typeof path === 'string') throw new Error(path)
  expect(path.length).toBeCloseTo(1.875 + 0.4 + 1.875)
  const plan = circuitPlan(wiring)
  const result = runCircuit(plan, { s: true })
  expect(result.tripped.map(t => t.id)).toEqual([sockets.id])
  expect(result.states.lamp).toEqual({ kind: 'lamp', lit: true, earthed: true })
  expect(traceModule(plan, { s: true, [sockets.id]: false }, sockets.id).map(c => c.id)).toEqual(['fault'])
  expect(runCircuit(plan, {}).states.lamp).toMatchObject({ lit: false })
  const loose = wireBox(wiring, 's', { ...boxAt(wiring, 's').connections, 'light:L': undefined })
  const changed = saveWiring(walls, installation, loose)
  const edited = circuitPlan(installationWiring(changed.walls, changed.installation))
  expect(runCircuit(edited, { s: true }).states.lamp).toMatchObject({ lit: false })

  // The trip isolates F2. Power-off continuity still follows the physical short.
  const contacts = wiring.devices.flatMap(d => contactsFor(d, hardware))
  const point = (label: string) => contacts.find(c => c.label === label)!.node
  expect(acVolts(result.network!, point('F2 · 2 out'), point('DB1 · N'))).toBe(0)
  expect(acVolts(result.network!, point('S1 · 2'), point('L1 · N'))).toBe(230)
  expect(acVolts(runCircuit(edited, { s: true }).network!, point('L1 · L'), point('L1 · N'))).toBe('Floating')
  expect(continuityNet(plan, {}).same(point('F2 · 2 out'), point('DB1 · N'))).toBe(true)
  expect(continuityNet(plan, {}).same(point('O1 · L'), point('O1 · N'))).toBe(false)
  expect(continuityNet(plan, {}).same(point('S1 · L'), point('L1 · L'))).toBe(false)
  expect(continuityNet(plan, { s: true }).same(point('S1 · L'), point('L1 · L'))).toBe(true)
})
