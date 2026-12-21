import { practiceCredit } from './progress'
import { query, mutation } from "./_generated/server"
import { v } from "convex/values"
import { getAuthUserId } from "@convex-dev/auth/server"
import { decrypt, encrypt, lookupHash } from "./crypto"
import { reviewTomorrow } from "../shared/rehearsal"

const DAY = 24 * 60 * 60 * 1000
const MAX_PER_USER = 500

export const due = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const, code: "UNAUTHENTICATED" as const }
    // No Date.now() filter here: a time-bounded range would not refresh when new items arrive.
    // The client keeps only items whose `due` has passed.
    const items = await ctx.db
      .query("mistakes")
      .withIndex("by_user_due", (q) => q.eq("userId", userId))
      .take(30)
    return {
      ok: true as const,
      items: await Promise.all(
        items.map(async (m) => ({
          id: m._id,
          wrong: await decrypt(m.wrong),
          better: await decrypt(m.better),
          tip: await decrypt(m.tip),
          due: m.due,
          reps: m.reps,
          practicePrompt: m.practicePrompt ? await decrypt(m.practicePrompt) : '',
          practiceAnswer: m.practiceAnswer ? await decrypt(m.practiceAnswer) : '',
        })),
      ),
    }
  },
})

export const add = mutation({
  args: { wrong: v.string(), better: v.string(), tip: v.string(), practicePrompt: v.optional(v.string()), practiceAnswer: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const, code: "UNAUTHENTICATED" as const }
    const wrong = args.wrong.trim().slice(0, 600)
    const better = args.better.trim().slice(0, 600)
    const tip = args.tip.trim().slice(0, 300)
    if (!wrong || !better) return { ok: false as const, code: "BAD_INPUT" as const }
    const bh = await lookupHash(better)
    const existing = await ctx.db
      .query("mistakes")
      .withIndex("by_user_bh", (q) => q.eq("userId", userId).eq("bh", bh))
      .first()
    if (existing) {
      // A recurring difficulty returns to practice; it is not silently ignored as a duplicate.
      await ctx.db.patch(existing._id, {
        due: Date.now(), interval: 0, reps: 0,
        ...(args.practicePrompt?.trim() && args.practiceAnswer?.trim() ? {
          practicePrompt: await encrypt(args.practicePrompt.trim().slice(0, 600)),
          practiceAnswer: await encrypt(args.practiceAnswer.trim().slice(0, 600)),
        } : {}),
      })
      return { ok: true as const }
    }
    const count = (
      await ctx.db
        .query("mistakes")
        .withIndex("by_user_due", (q) => q.eq("userId", userId))
        .take(MAX_PER_USER)
    ).length
    if (count >= MAX_PER_USER) return { ok: false as const, code: "LIMIT" as const }
    // Reviewable right away; correct answers then push it out to 1, 2.5, 6+ days.
    await ctx.db.insert("mistakes", {
      userId,
      wrong: await encrypt(wrong),
      better: await encrypt(better),
      tip: await encrypt(tip),
      bh,
      due: Date.now(),
      interval: 0,
      reps: 0,
      ...(args.practicePrompt?.trim() && args.practiceAnswer?.trim() ? {
        practicePrompt: await encrypt(args.practicePrompt.trim().slice(0, 600)),
        practiceAnswer: await encrypt(args.practiceAnswer.trim().slice(0, 600)),
      } : {}),
    })
    return { ok: true as const }
  },
})

export const review = mutation({
  args: { id: v.id("mistakes"), ok: v.boolean() },
  handler: async (ctx, { id, ok }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const, code: "UNAUTHENTICATED" as const }
    const m = await ctx.db.get(id)
    if (!m || m.userId !== userId) return { ok: false as const, code: "NOT_FOUND" as const }
    if (m.due > Date.now()) return { ok: false as const, code: 'NOT_DUE' as const }
    await practiceCredit(ctx,userId,'reviews')
    if (ok && m.reps >= 5) {
      // Learned: right 6 times in a row, spaced out over weeks.
      await ctx.db.delete(id)
      return { ok: true as const }
    }
    const interval = ok ? Math.min(60, m.interval < 1 ? 1 : m.interval * 2.5) : 1
    await ctx.db.patch(id, {
      interval,
      reps: ok ? m.reps + 1 : 0,
      due: Date.now() + interval * DAY,
    })
    return { ok: true as const }
  },
})

// Explicitly saved conversation excerpts join the existing encrypted review queue.
// Saving a useful phrase does not retain the conversation or any recorded audio.
export const savePhrase = mutation({
  args: { wrong: v.string(), better: v.string(), tip: v.string(), practicePrompt: v.string(), practiceAnswer: v.string() },
  handler: async (ctx, args) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const, code: 'UNAUTHENTICATED' as const }
    const wrong = args.wrong.trim(), better = args.better.trim()
    const prompt = args.practicePrompt.trim(), answer = args.practiceAnswer.trim()
    if (!wrong || !better || !prompt || !answer || [wrong, better, prompt, answer].some(s => s.length > 600) || args.tip.length > 400) return { ok: false as const, code: 'BAD_INPUT' as const }
    const bh = await lookupHash(better)
    const existing = await ctx.db.query('mistakes').withIndex('by_user_bh', q => q.eq('userId', userId).eq('bh', bh)).first()
    const now = Date.now()
    const due = existing && existing.due > now ? Math.min(existing.due, reviewTomorrow(now)) : reviewTomorrow(now)
    const fields = { wrong: await encrypt(wrong), better: await encrypt(better), tip: await encrypt(args.tip.trim().slice(0, 300)), practicePrompt: await encrypt(prompt), practiceAnswer: await encrypt(answer), due, interval: 1, reps: 0 }
    if (existing) await ctx.db.patch(existing._id, fields)
    else {
      const rows = await ctx.db.query('mistakes').withIndex('by_user_due', q => q.eq('userId', userId)).take(MAX_PER_USER)
      if (rows.length >= MAX_PER_USER) return { ok: false as const, code: 'LIMIT' as const }
      await ctx.db.insert('mistakes', { userId, bh, ...fields })
    }
    return { ok: true as const, due }
  },
})
