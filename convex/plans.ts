import { getAuthUserId } from '@convex-dev/auth/server'
import { ConvexError, v } from 'convex/values'
import type { Id } from './_generated/dataModel'
import { mutation, query, type MutationCtx } from './_generated/server'
import { emptyPlan, vPlan } from './schema'

// A signed-in user's places. Queries answer null or [] when signed out or for someone else's
// place; mutations throw a ConvexError instead.

/** The caller's plan row; throws when signed out or when the place is not theirs. */
async function ownPlan(ctx: MutationCtx, id: Id<'plans'>) {
  const userId = await getAuthUserId(ctx)
  if (userId === null) throw new ConvexError('Sign in to change your places.')
  const row = await ctx.db.get('plans', id)
  if (row?.userId !== userId) throw new ConvexError('That place is not in your account.')
  return row
}

/** A trimmed place name of 1 to 60 characters. */
function placeName(name: string) {
  const trimmed = name.trim()
  if (trimmed === '' || trimmed.length > 60) throw new ConvexError('Give the place a name of 1 to 60 characters.')
  return trimmed
}

/** The caller's places, newest first, without their plans. */
export const list = query({
  args: {},
  returns: v.array(v.object({ _id: v.id('plans'), name: v.string(), updatedAt: v.number() })),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return []
    const rows = await ctx.db.query('plans').withIndex('by_user', (q) => q.eq('userId', userId)).order('desc').collect()
    return rows.map(({ _id, name, updatedAt }) => ({ _id, name, updatedAt }))
  },
})

/** One of the caller's plans; null when signed out, deleted or not theirs. */
export const get = query({
  args: { id: v.id('plans') },
  returns: v.union(vPlan, v.null()),
  handler: async (ctx, { id }) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    const row = await ctx.db.get('plans', id)
    return row?.userId === userId ? row.plan : null
  },
})

/** Starts a place, empty apart from the supply unless a plan is given. Returns its id. */
export const create = mutation({
  args: { name: v.string(), plan: v.optional(vPlan) },
  returns: v.id('plans'),
  handler: async (ctx, { name, plan }) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new ConvexError('Sign in to save places to your account.')
    return ctx.db.insert('plans', { userId, name: placeName(name), updatedAt: Date.now(), plan: plan ?? emptyPlan() })
  },
})

/** Replaces a place's plan. */
export const save = mutation({
  args: { id: v.id('plans'), plan: vPlan },
  returns: v.null(),
  handler: async (ctx, { id, plan }) => {
    await ownPlan(ctx, id)
    await ctx.db.patch('plans', id, { plan, updatedAt: Date.now() })
    return null
  },
})

export const rename = mutation({
  args: { id: v.id('plans'), name: v.string() },
  returns: v.null(),
  handler: async (ctx, { id, name }) => {
    await ownPlan(ctx, id)
    await ctx.db.patch('plans', id, { name: placeName(name) })
    return null
  },
})

export const remove = mutation({
  args: { id: v.id('plans') },
  returns: v.null(),
  handler: async (ctx, { id }) => {
    await ownPlan(ctx, id)
    await ctx.db.delete('plans', id)
    return null
  },
})

/** Copy the browser's places together on signup. A retry never duplicates a completed import. */
export const importPlaces = mutation({
  args: { places: v.array(v.object({ name: v.string(), plan: vPlan })) },
  returns: v.null(),
  handler: async (ctx, { places }) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) throw new ConvexError('Sign in to copy places.')
    const existing = await ctx.db.query('plans').withIndex('by_user', q => q.eq('userId', userId)).first()
    if (existing) throw new ConvexError('This account already has places.')
    for (const { name, plan } of places.reverse()) {
      await ctx.db.insert('plans', { userId, name: placeName(name), updatedAt: Date.now(), plan })
    }
    return null
  },
})
