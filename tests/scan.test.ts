import { expect, test } from 'bun:test'
import { roomId } from '../convex/http'
import { distance } from '../src/sim/model'
import { detectRooms } from '../src/sim/rooms'
import { parseScan, scanWalls } from '../src/sim/scan'

/** A 4 × 3 m room scanned at an angle, with a 1 m window starting 0.5 m from an inside corner. */
function scannedRoom() {
  const turn = 0.3
  const [cos, sin] = [Math.cos(turn), Math.sin(turn)]
  const surface = (identifier: string, x: number, y: number, along: 'x' | 'y', width: number, height: number, up: number) => {
    const [ux, uy] = along === 'x' ? [cos, sin] : [-sin, cos]
    return { identifier, dimensions: [width, height, 0], transform: [ux, 0, uy, 0, 0, 1, 0, 0, -uy, 0, ux, 0, x * cos - y * sin, up, x * sin + y * cos, 1] }
  }
  return {
    walls: [surface('n', 2, 0, 'x', 4, 2.5, 0), surface('e', 4, 1.5, 'y', 3, 2.5, 0), surface('s', 2, 3, 'x', 4, 2.5, 0), surface('w', 0, 1.5, 'y', 3, 2.5, 0)],
    windows: [surface('window', 1, 0, 'x', 1, 1.2, 0.25)],
    floors: [{
      dimensions: [4, 3, 0], polygonCorners: [[-2, -1.5, 0], [2, -1.5, 0], [2, 1.5, 0], [-2, 1.5, 0]],
      transform: [cos, 0, sin, 0, -sin, 0, cos, 0, 0, 1, 0, 0, 2 * cos - 1.5 * sin, -1.25, 2 * sin + 1.5 * cos, 1],
    }],
  }
}

test('an imported scan keeps its inside size and window position whatever wall thickness is chosen', () => {
  const scan = parseScan(scannedRoom())
  for (const outer of [0.12, 0.25]) {
    const result = scanWalls(scan, id => id === 'w' ? 0.12 : outer)
    if (!result) throw new Error('Walls overlap')
    const [room, ...others] = detectRooms(result.walls).rooms
    expect(others).toHaveLength(0)
    expect(room?.area).toBeCloseTo(12, 2)
    expect(result.skipped).toBe(0)

    const host = result.walls.find(w => w.openings?.length)
    const window = host?.openings?.[0]
    if (!host || window?.kind !== 'window') throw new Error('Window missing')
    // The west wall is 12 cm thick, so half of it lies between the wall's end and the inside corner.
    const fromWest = host.a.x < host.b.x ? window.offset : distance(host.a, host.b) - window.offset - window.width
    expect(fromWest - 0.06).toBeCloseTo(0.5, 2)
    expect(window.width).toBeCloseTo(1, 3)
    expect(window.sill).toBeCloseTo(0.9, 3)
  }
})

test('uploads without a room identifier survive retries without conflating different captures', async () => {
  const room = scannedRoom()
  const key = await roomId(JSON.stringify(room))
  expect(key).toBeTruthy()
  expect(await roomId(JSON.stringify(room))).toBe(key)
  room.walls[0].identifier = 'another-capture'
  expect(await roomId(JSON.stringify(room))).not.toBe(key)
  expect(await roomId(JSON.stringify({ ...room, identifier: 'known-room' }))).toBe('known-room')
  expect(await roomId('{"walls":[]}')).toBeNull()
})
