import { query, mutation, internalMutation } from './_generated/server'
import { v } from 'convex/values'
import { getAuthUserId } from '@convex-dev/auth/server'
import { logEvent } from './analytics'
import { addWeeklyXp } from './social'
import { MAX_XP_GAIN_PER_DAY, utcDay } from './perks'
import { credit, current, extraActivity, grade, lockAnswer, newRound } from './lib/practice'
import {
  activitySkill,
  creditMissionReward,
  mergeDailyMission,
  missionById,
  missionReward,
  nextEvidence,
  purposeOf,
} from '../shared/learning'
import { brasiliaDay } from '../shared/workout'
import { decrypt, encrypt } from './crypto'
import type { MutationCtx } from './_generated/server'
import type { Id } from './_generated/dataModel'
import {
  assessmentOpen,
  assessmentQuestions,
  gradeAssessment,
  journeyDay,
  markPractice,
  newChallenge,
} from '../shared/challenge90'

export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const, code: 'UNAUTHENTICATED' as const }
    const user = await ctx.db.get(userId)
    return { ok: true as const, email: user?.email ?? '', userId }
  },
})

export const get = query({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const, code: 'UNAUTHENTICATED' as const }
    const p = await ctx.db
      .query('progress')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .unique()
    return {
      ok: true as const,
      progress: p
        ? {
            verifiedBosses: p.verifiedBosses ?? [],
            xp: p.xp,
            streak: p.streak,
            last: p.last,
            units: p.units,
            lessons: p.lessons,
            goal: p.goal,
            dayXp: p.dayXp,
            dayKey: p.dayKey,
            freezes: p.freezes,
            days: p.days,
            badges: p.badges,
            lvl: p.lvl,
            chats: p.chats,
            reviews: p.reviews,
            goals: p.goals,
            board: p.board,
            diceDay: p.diceDay,
            diceVal: p.diceVal,
            termo: p.termo,
            purpose: p.purpose,
            purposeUpdatedAt: p.purposeUpdatedAt,
            dailyMission: p.dailyMission,
            missionEvidence: p.missionEvidence
              ? Object.fromEntries(
                  await Promise.all(
                    Object.entries(p.missionEvidence).map(async ([key, evidence]) => [
                      key,
                      {
                        ...evidence,
                        ...(evidence.firstAnswer ? { firstAnswer: await decrypt(evidence.firstAnswer) } : {}),
                        ...(evidence.lastAnswer ? { lastAnswer: await decrypt(evidence.lastAnswer) } : {}),
                      },
                    ]),
                  ),
                )
              : {},
          }
        : null,
    }
  },
})

async function progressFor(ctx: MutationCtx, userId: Id<'users'>) {
  const p = await ctx.db
    .query('progress')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .unique()
  if (p) return p
  if (!(await ctx.db.get(userId))) throw new Error('UNAUTHENTICATED')
  const id = await ctx.db.insert('progress', { userId, xp: 0, streak: 0, last: '', units: {}, lessons: {} })
  await logEvent(ctx, 'signup', userId)
  return (await ctx.db.get(id))!
}
async function mine(ctx: MutationCtx) {
  const id = await getAuthUserId(ctx)
  if (!id) throw new Error('UNAUTHENTICATED')
  return progressFor(ctx, id)
}

// The old snapshot writer is intentionally removed. Preferences have no award fields.
export const preferences = mutation({
  args: {
    goal: v.number(),
    purpose: v.string(),
    mission: v.optional(v.object({ id: v.string(), steps: v.number() })),
  },
  handler: async (ctx, { goal, purpose, mission }) => {
    if (![30, 50, 100].includes(goal) || purposeOf(purpose) !== purpose) throw new Error('INVALID_PREFERENCE')
    const p = await mine(ctx),
      day = brasiliaDay(Date.now())
    const dailyMission =
      mission && missionById(mission.id) && [0, 1, 3].includes(mission.steps)
        ? mergeDailyMission(p.dailyMission, { day, missionId: mission.id, steps: mission.steps })
        : p.dailyMission
    await ctx.db.patch(p._id, { purpose, goal, dailyMission, purposeUpdatedAt: Date.now() })
  },
})
export const begin = mutation({
  args: { target: v.string() },
  handler: async (ctx, { target }) => {
    if (target.length > 64) throw new Error('INVALID_ACTIVITY')
    const p = await mine(ctx),
      now = Date.now(),
      day = brasiliaDay(now)
    const count = p.attemptDay === day ? (p.attemptCount ?? 0) : 0
    if (count >= 200) throw new Error('PRACTICE_LIMIT')
    const { attempt, publicRound } = newRound(p, target, now)
    await ctx.db.patch(p._id, { practiceAttempt: attempt, attemptDay: day, attemptCount: count + 1 })
    return publicRound
  },
})
export const answer = mutation({
  args: { id: v.string(), index: v.number(), choice: v.string() },
  handler: async (ctx, { id, index, choice }) => {
    const p = await mine(ctx),
      a = current(p, id, Date.now())
    const feedback = lockAnswer(a, index, choice)
    await ctx.db.patch(p._id, { practiceAttempt: a })
    return feedback
  },
})
export const finish = mutation({
  args: { id: v.string(), answers: v.array(v.string()) },
  handler: async (ctx, { id, answers }) => {
    const p = await mine(ctx),
      now = Date.now(),
      a = current(p, id, now)
    const { right, base, patch, passed } = grade(p, a, answers)
    patch.practiceAttempt = undefined
    const xp = await credit(ctx, p, a.target, base, patch)
    return { right, passed, xp }
  },
})
export const activity = mutation({
  args: { target: v.string(), answers: v.array(v.string()) },
  handler: async (ctx, { target, answers }) => {
    if (target.length > 64) throw new Error('INVALID_ACTIVITY')
    return extraActivity(ctx, await mine(ctx), target, answers)
  },
})

// An actual chat response or a due review is required. Neither accepts a client score.
export async function practiceCredit(ctx: MutationCtx, userId: Id<'users'>, kind: 'chats' | 'reviews') {
  const p = await progressFor(ctx, userId),
    count = (p[kind] ?? 0) + 1
  if (kind === 'reviews') {
    await ctx.db.patch(p._id, { reviews: count })
    return 0
  }
  const today = brasiliaDay(Date.now())
  const earned = p.rewardDay === today ? (p.rewards?.[kind] ?? 0) : 0
  return credit(ctx, p, kind, Math.min(earned + 5, 200), { [kind]: count })
}
export const chatCredit = internalMutation({
  args: { userId: v.id('users') },
  handler: (ctx, { userId }) => practiceCredit(ctx, userId, 'chats'),
})

// Authentication and the rubric are checked by the AI action before this internal-only write.
export const recordMission = internalMutation({
  args: { userId: v.id('users'), activity: v.string(), score: v.number(), answer: v.optional(v.string()) },
  handler: async (ctx, { userId, activity, score, answer }) => {
    if (!activitySkill(activity) || !Number.isInteger(score) || score < 0 || score > 100)
      throw new Error('Invalid mission result')
    const now = Date.now(),
      day = brasiliaDay(now)
    let p = await ctx.db
      .query('progress')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .unique()
    if (!p) {
      const id = await ctx.db.insert('progress', {
        userId,
        xp: 0,
        streak: 0,
        last: '',
        units: {},
        lessons: {},
      })
      p = (await ctx.db.get(id))!
    }
    const previous = p.missionEvidence?.[activity]
    const result = nextEvidence(previous, score, day, now)
    // Two writing samples per task, not a transcript or a growing answer history.
    // As with saved mistakes, text is encrypted before entering the database.
    if (answer?.trim()) {
      result.firstAnswer = previous?.firstAnswer || (await encrypt(answer.trim().slice(0, 1200)))
      result.lastAnswer = await encrypt(answer.trim().slice(0, 1200))
    }
    // Retrying the same task on the same day improves evidence but cannot farm rewards.
    const serverDay = utcDay(),
      gainToday = p.srvDay === serverDay ? (p.srvGain ?? 0) : 0
    const base = missionReward(score, previous?.awardedDay, day, gainToday, MAX_XP_GAIN_PER_DAY)
    const credit = creditMissionReward(
      p.goalDay === day ? { ...p, goal: Infinity } : p,
      base,
      day,
      Math.max(0, MAX_XP_GAIN_PER_DAY - gainToday),
    )
    const { xp } = credit
    if (score >= 70) result.awardedDay = day
    await ctx.db.patch(p._id, {
      missionEvidence: { ...(p.missionEvidence ?? {}), [activity]: result },
      xp: p.xp + xp,
      srvDay: serverDay,
      srvGain: gainToday + xp,
      goalDay: credit.goals > (p.goals ?? 0) ? day : p.goalDay,
      dayKey: credit.dayKey,
      dayXp: credit.dayXp,
      goals: credit.goals,
    })
    if (xp) await addWeeklyXp(ctx, userId, xp)
    await logEvent(ctx, 'mission_assessed', userId, '', activity)
    return {
      ...credit,
      totalXp: p.xp + xp,
      evidence: {
        ...result,
        ...(result.firstAnswer ? { firstAnswer: await decrypt(result.firstAnswer) } : {}),
        ...(result.lastAnswer ? { lastAnswer: await decrypt(result.lastAnswer) } : {}),
      },
    }
  },
})

// Personal 90-day challenge: no XP awards, no extra AI calls, no client-provided timestamps.
export const challengeStatus = query({
  args: { refreshDay: v.string() },
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    const today = journeyDay()
    if (!userId) return { today, challenge: null }
    const p = await ctx.db
      .query('progress')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .unique()
    return { today, challenge: p?.challenge90 ?? null }
  },
})
export const startChallenge = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (!userId || !(await ctx.db.get(userId))) throw new Error('UNAUTHENTICATED')
    const p = await ctx.db
      .query('progress')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .unique()
    if (p?.challenge90) return p.challenge90
    const challenge = newChallenge(journeyDay())
    if (p) await ctx.db.patch(p._id, { challenge90: challenge })
    else
      await ctx.db.insert('progress', {
        userId,
        xp: 0,
        streak: 0,
        last: '',
        units: {},
        lessons: {},
        challenge90: challenge,
      })
    return challenge
  },
})
async function notePractice(ctx: MutationCtx, userId: Id<'users'>) {
  const p = await ctx.db
    .query('progress')
    .withIndex('by_user', (q) => q.eq('userId', userId))
    .unique()
  if (!p?.challenge90) return false
  const next = markPractice(p.challenge90, journeyDay())
  if (next !== p.challenge90) await ctx.db.patch(p._id, { challenge90: next })
  return true
}
export const challengePracticeInternal = internalMutation({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => notePractice(ctx, userId),
})
export const submitChallengeAssessment = mutation({
  args: { id: v.string(), answers: v.array(v.number()) },
  handler: async (ctx, { id, answers }) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) throw new Error('UNAUTHENTICATED')
    if (!assessmentQuestions(id)) throw new Error('INVALID_ASSESSMENT')
    const p = await ctx.db
      .query('progress')
      .withIndex('by_user', (q) => q.eq('userId', userId))
      .unique()
    const current = p?.challenge90
    if (!p || !current) throw new Error('NOT_ENROLLED')
    // Idempotent: network retries and concurrent devices return the original result.
    if (current.results[id]) return current.results[id]
    const today = journeyDay()
    if (!assessmentOpen(current, id, today)) throw new Error('LOCKED')
    const result = gradeAssessment(id, answers, today)
    if (!result) throw new Error('INVALID_ANSWERS')
    const practice = id.startsWith('week-') ? markPractice(current, today) : current
    await ctx.db.patch(p._id, { challenge90: { ...practice, results: { ...current.results, [id]: result } } })
    return result
  },
})
