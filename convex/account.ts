import { getAuthUserId } from "@convex-dev/auth/server"
import { internalMutation, mutation, query } from "./_generated/server"
import type { MutationCtx } from './_generated/server'
import type { Id } from './_generated/dataModel'
import { components } from './_generated/api'
import { v } from 'convex/values'
import { logEvent } from './analytics'

export const premiumStatus = query({
  args: {},
  handler: async ctx => {
    const userId = await getAuthUserId(ctx)
    const user = userId ? await ctx.db.get(userId) : null
    return { interested: !!user?.premiumInterestAt, checkoutAvailable: false as const }
  },
})

export const joinPremiumInterest = mutation({
  args: {},
  handler: async ctx => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const }
    const user = await ctx.db.get(userId)
    if (!user) return { ok: false as const }
    if (!user.premiumInterestAt) {
      await ctx.db.patch(userId, { premiumInterestAt: Date.now() })
      await logEvent(ctx, 'premium_interest', userId)
    }
    return { ok: true as const }
  },
})

// Which social sign-in buttons the app should show.
export const providers = query({
  args: {},
  handler: async () => ({
    google: !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
    linkedin: !!(process.env.AUTH_LINKEDIN_ID && process.env.AUTH_LINKEDIN_SECRET),
  }),
})

// LGPD: the learner can erase their account and everything tied to it.
export const deleteAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const }
    // Old clients cannot erase a local account while Stripe could still renew it.
    const customer = await ctx.runQuery(components.stripe.public.getCustomerByUserId, { userId })
    if (customer && !customer.deleted) return { ok: false as const, code: 'USE_BILLING_DELETION' }
    return await eraseUser(ctx, userId)
  },
})

export const eraseAccountData = internalMutation({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => eraseUser(ctx, userId),
})

async function eraseUser(ctx: MutationCtx, userId: Id<'users'>) {
    for (const row of await ctx.db.query('billingPeriods').withIndex('by_user', q => q.eq('userId', userId)).collect()) await ctx.db.delete(row._id)
    for (const row of await ctx.db.query('billingAttempts').withIndex('by_user', q => q.eq('userId', userId)).collect()) await ctx.db.delete(row._id)
    for (const p of await ctx.db.query("progress").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(p._id)
    for (const m of await ctx.db.query("mistakes").withIndex("by_user_due", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(m._id)
    for (const u of await ctx.db.query("aiUsage").withIndex("by_user_day", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(u._id)
    for (const e of await ctx.db.query("events").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(e._id)
    for (const profile of await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(profile._id)
    for (const entry of await ctx.db.query("league").withIndex("by_user_week", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(entry._id)
    for (const certificate of await ctx.db.query("certificates").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(certificate._id)
    for (const interview of await ctx.db.query("interviews").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(interview._id)
    for (const s of await ctx.db.query("authSessions").withIndex("userId", (q) => q.eq("userId", userId)).collect()) {
      for (const t of await ctx.db.query("authRefreshTokens").withIndex("sessionId", (q) => q.eq("sessionId", s._id)).collect())
        await ctx.db.delete(t._id)
      await ctx.db.delete(s._id)
    }
    for (const a of await ctx.db.query("authAccounts").withIndex("userIdAndProvider", (q) => q.eq("userId", userId)).collect()) {
      for (const c of await ctx.db.query("authVerificationCodes").withIndex("accountId", (q) => q.eq("accountId", a._id)).collect())
        await ctx.db.delete(c._id)
      await ctx.db.delete(a._id)
    }
    for (const sub of await ctx.db.query("pushSubs").withIndex("by_user", q => q.eq("userId", userId)).collect()) await ctx.db.delete(sub._id)
    for (const p of await ctx.db.query("profiles").withIndex("by_ref", q => q.eq("refBy", userId)).collect()) await ctx.db.patch(p._id, { refBy: undefined, refClaimed: true })
    await ctx.db.delete(userId)
    return { ok: true as const }
}
