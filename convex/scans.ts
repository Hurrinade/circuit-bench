import { getAuthUserId } from '@convex-dev/auth/server'
import { ConvexError, v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { internalMutation, mutation, query, type MutationCtx } from './_generated/server'

// Room scans from the iPhone app in ios/. The phone uploads through convex/http.ts.

// BACKLOG: replace the QR code connection with passkey sign-in inside the iPhone app, so the phone
// uses the same account and sign-in as the website. It needs a real domain, Apple's Associated
// Domains and a paid developer account. Until then the phone holds a key that can only add scans.

/** Starts a new phone connection and disconnects the previous phone. The browser keeps the key and sends its SHA-256. */
export const connect = mutation({
  args: { keyHash: v.string() },
  returns: v.null(),
  handler: async (ctx, { keyHash }) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new ConvexError('Sign in to connect your iPhone.')
    if (!/^[0-9a-f]{64}$/.test(keyHash)) throw new ConvexError('Could not create the code. Try again.')
    await removeScanner(ctx, userId)
    await ctx.db.insert('scanners', { userId, keyHash })
    return null
  },
})

export const disconnect = mutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new ConvexError('Sign in to change your iPhone connection.')
    await removeScanner(ctx, userId)
    return null
  },
})

async function removeScanner(ctx: MutationCtx, userId: Id<'users'>) {
  const rows = await ctx.db.query('scanners').withIndex('by_user', (q) => q.eq('userId', userId)).collect()
  for (const row of rows) await ctx.db.delete('scanners', row._id)
}

/** Whether a phone has used the current code. */
export const connected = query({
  args: {},
  returns: v.boolean(),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return false
    const row = await ctx.db.query('scanners').withIndex('by_user', (q) => q.eq('userId', userId)).unique()
    return row?.connectedAt !== undefined
  },
})

/** The caller's scans, newest first. Anyone holding a `url` can read that scan, so only its owner gets it. */
export const list = query({
  args: {},
  returns: v.array(v.object({ _id: v.id('scans'), _creationTime: v.number(), name: v.string(), url: v.union(v.string(), v.null()) })),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return []
    const rows = await ctx.db.query('scans').withIndex('by_user', (q) => q.eq('userId', userId)).order('desc').collect()
    return Promise.all(rows.map(async ({ _id, _creationTime, name, file }) => ({ _id, _creationTime, name, url: await ctx.storage.getUrl(file) })))
  },
})

export const remove = mutation({
  args: { id: v.id('scans') },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    const userId = await getAuthUserId(ctx)
    const row = await ctx.db.get('scans', id)
    if (userId === null || row?.userId !== userId) throw new ConvexError('That scan is not in your account.')
    await ctx.storage.delete(row.file)
    await ctx.db.delete('scans', id)
    return null
  },
})

/** Records that a phone uses this key. False when the key was replaced or never existed. */
export const useKey = internalMutation({
  args: { keyHash: v.string() },
  returns: v.boolean(),
  handler: async (ctx, { keyHash }) => {
    const scanner = await ctx.db.query('scanners').withIndex('by_key', (q) => q.eq('keyHash', keyHash)).unique()
    if (!scanner) return false
    if (scanner.connectedAt === undefined) await ctx.db.patch('scanners', scanner._id, { connectedAt: Date.now() })
    return true
  },
})

/** Adds an uploaded file to the key's account, once per room. False when the key no longer works. */
export const add = internalMutation({
  args: { keyHash: v.string(), room: v.string(), name: v.string(), file: v.id('_storage') },
  returns: v.boolean(),
  handler: async (ctx, { keyHash, room, name, file }) => {
    const scanner = await ctx.db.query('scanners').withIndex('by_key', (q) => q.eq('keyHash', keyHash)).unique()
    const known = scanner && await ctx.db.query('scans')
      .withIndex('by_user_room', (q) => q.eq('userId', scanner.userId).eq('room', room)).unique()
    if (!scanner || known) {
      await ctx.storage.delete(file)
      return scanner !== null
    }
    await ctx.db.insert('scans', { userId: scanner.userId, room, name, file })
    return true
  },
})
