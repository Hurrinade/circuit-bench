import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import { components } from './_generated/api'
import { internalMutation, query } from './_generated/server'

/** Called by the passkey sign-up to create the app user. */
export const create = internalMutation({
  args: { method: v.object({ name: v.literal('usernamePasskey'), profile: v.object({}) }) },
  returns: v.id('users'),
  handler: (ctx) => ctx.db.insert('users', {}),
})

/** The signed-in user's username, or null when signed out. */
export const me = query({
  args: {},
  returns: v.union(v.object({ username: v.union(v.string(), v.null()) }), v.null()),
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (userId === null) return null
    return { username: await ctx.runQuery(components.authUsername.public.getUsername, { userId }) }
  },
})
