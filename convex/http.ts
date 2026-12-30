import { httpRouter } from 'convex/server'
import { internal } from './_generated/api'
import { httpAction } from './_generated/server'

// The iPhone app's two endpoints. Both take `Authorization: Bearer <key from the QR code>`.
// 401 means the phone must connect again.

/** Real rooms are well under 1 MB. */
const maxLength = 10_000_000

function hashKey(request: Request) {
  const key = request.headers.get('Authorization')?.match(/^Bearer (\S+)$/)?.[1] ?? ''
  return sha256(key)
}

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/** Some CapturedRoom files only identify individual surfaces. The phone retries the same bytes. */
export async function roomId(body: string) {
  try {
    const room: unknown = JSON.parse(body)
    if (!room || typeof room !== 'object' || !('walls' in room) || !Array.isArray(room.walls) || !room.walls.length) return null
    if ('identifier' in room && typeof room.identifier === 'string' && room.identifier) return room.identifier
    if (!room.walls.every((wall: unknown) => wall && typeof wall === 'object' &&
      'identifier' in wall && typeof wall.identifier === 'string')) return null
    return 'file:' + await sha256(body)
  } catch {
    return null
  }
}

const http = httpRouter()

http.route({
  path: '/scanner/connect',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const known = await ctx.runMutation(internal.scans.useKey, { keyHash: await hashKey(request) })
    return new Response(null, { status: known ? 204 : 401 })
  }),
})

/** Body: the scan's JSON. `?name=` is its label in the web app. Uploading the same room again is harmless. */
http.route({
  path: '/scanner/scans',
  method: 'POST',
  handler: httpAction(async (ctx, request) => {
    const keyHash = await hashKey(request)
    if (!await ctx.runMutation(internal.scans.useKey, { keyHash })) return new Response(null, { status: 401 })
    // A request body can only be read once, so check the text and store a new blob of it.
    const text = await request.text()
    if (text.length > maxLength) return new Response(null, { status: 413 })
    const room = await roomId(text)
    if (room === null) return new Response(null, { status: 400 })
    const name = new URL(request.url).searchParams.get('name')?.trim().slice(0, 60) || 'Room'
    const file = await ctx.storage.store(new Blob([text], { type: 'application/json' }))
    const added = await ctx.runMutation(internal.scans.add, { keyHash, room, name, file })
    return new Response(null, { status: added ? 204 : 401 })
  }),
})

export default http
