import { emOk } from '../../shared/emoji-answer'
import { BANK, seeded } from '../../src/gym/bank'
import { LESSONS, LEVELS, UNITS } from '../../src/gym/data'
import { highestUnlockedWorld, worldUnlocked } from '../../src/gym/world-progression'
import { CERT_WORLDS } from '../../src/gym/worlds'
import { EMOJI_IDIOMS } from '../../src/gym/emoji-idioms'
import { XWORDS } from '../../src/gym/xwords'
import { XWORDS2 } from '../../src/gym/xwords2'
import { makeCrossword } from '../../src/gym/xgen'
import { TERMO_ANSWERS } from '../../src/gym/termo-words'
import { markPractice } from '../../shared/challenge90'
import { placementLevel } from '../../shared/week'
import { brasiliaDay, isWorkoutId, workoutForDay } from '../../shared/workout'
import { missionById, creditMissionReward } from '../../shared/learning'
import { MAX_XP_GAIN_PER_DAY, utcDay } from '../perks'
import type { Doc } from '../_generated/dataModel'
import type { MutationCtx } from '../_generated/server'
import { addWeeklyXp } from '../social'

type Progress = Doc<'progress'>
type Attempt = NonNullable<Progress['practiceAttempt']>
const boardOf = (p: Progress) => p.board ?? {}
const open = (p: Progress) => highestUnlockedWorld(boardOf(p), CERT_WORLDS)
const compact = (day: string) => day.split('-').map(Number).join('-')
const valid = (ok: unknown): void => {
  if (!ok) throw new Error('INVALID_PRACTICE')
}
const quizSizes: Record<string, [number, number, number]> = {
  quiz: [3, 2, 10],
  sprint: [5, 4, 15],
  rev: [6, 4, 15],
  chefe: [10, 8, 50],
  daily: [7, 5, 40],
}

// This order mirrors worldTiles. Only the server's progress can open a tile.
export function path(w: number) {
  const ofLevel = (x: { lv: number }) => x.lv === w
  const lesson = LESSONS.filter(ofLevel),
    unit = UNITS.filter(ofLevel)
  const a = (i: number) => (lesson[i] ? 'lesson:' + lesson[i].id : 'quiz')
  const u = (i: number) => (unit[i] ? 'unit:' + unit[i].id : 'quiz')
  return [
    'start',
    a(0),
    u(0),
    'chest',
    a(1),
    a(2),
    'quiz',
    u(1),
    u(2),
    'chest',
    'rev',
    a(4),
    a(3),
    unit[3] ? u(3) : 'sprint',
    'chest',
    'chefe',
  ]
}
function accessible(p: Progress, w: number, i: number) {
  valid(LEVELS[w] && (LEVELS[w].free || worldUnlocked(boardOf(p), w)))
  const steps = path(w)
  valid(i > 0 && i < steps.length)
  for (let j = 1; j < i; j++) {
    const [kind, id] = steps[j].split(':')
    valid(kind === 'lesson' ? p.lessons[id] : kind === 'unit' ? p.units[id] : boardOf(p)['w' + w + 't' + j])
  }
  return steps[i]
}
function describe(p: Progress, target: string) {
  if (target === 'placement' || target === 'daily' || target === 'emoji')
    return { kind: target, w: open(p), key: target }
  const m = /^(board|test):(w([0-5])t([1-9]|1[0-5]))$/.exec(target)
  if (m) {
    const [, type, key, world, tile] = m,
      w = Number(world),
      i = Number(tile)
    if (type === 'test') {
      valid(i === 15 && w < CERT_WORLDS - 1 && worldUnlocked(boardOf(p), w))
      return { kind: 'chefe', w, key }
    }
    const kind = accessible(p, w, i)
    valid(kind === 'chest' || !!quizSizes[kind])
    return { kind, w, key }
  }
  const item = [...LESSONS, ...UNITS].find((x) => target === (x.q ? 'lesson:' : 'unit:') + x.id)
  valid(item)
  const w: number = item.lv
  const i = path(w).indexOf(target)
  if (i !== -1) accessible(p, w, i)
  else valid(LEVELS[w]?.free || worldUnlocked(boardOf(p), w))
  return { kind: target.split(':')[0], w, key: item.id as string }
}

function sample(n: number, count: number, rnd: () => number = Math.random) {
  return Array.from({ length: n }, (_, i) => ({ i, order: rnd() }))
    .sort((a, b) => a.order - b.order)
    .slice(0, count)
    .map((x) => x.i)
}
const allQuestions = BANK.flat()
const poolFor = (w: number) => BANK.slice(0, w + 1).flat()
export function newRound(p: Progress, target: string, now: number) {
  const { kind, w } = describe(p, target)
  const day = brasiliaDay(now)
  if (kind === 'chest') throw new Error('INVALID_ROUND')
  let indices: number[] = []
  if (kind === 'unit') indices = sample(8, 8)
  if (kind === 'emoji') indices = sample(EMOJI_IDIOMS.length, 5)
  if (kind === 'placement' || quizSizes[kind]) {
    for (const level of kind === 'placement' ? Array.from({ length: CERT_WORLDS }, (_, i) => i) : [w]) {
      const pool = kind === 'daily' ? poolFor(w) : BANK[level]
      const chosen = sample(
        pool.length,
        kind === 'placement' ? 3 : quizSizes[kind][0],
        kind === 'daily' ? seeded('daily' + compact(day)) : Math.random,
      )
      indices.push(...chosen.map((i) => allQuestions.indexOf(pool[i])))
    }
  }
  const attempt: Attempt = {
    target,
    id: Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join(
      '',
    ),
    started: now,
    day,
    indices,
    picks: [],
  }
  // Never return the answer index or the explanations before a choice is locked.
  const questions =
    kind === 'placement' || quizSizes[kind]
      ? indices.map((idx) => {
          const [prompt, opts] = allQuestions[idx]
          return {
            prompt: prompt as string,
            options: sample(opts.length, opts.length).map((i) => opts[i] as string),
          }
        })
      : []
  return { attempt, publicRound: { id: attempt.id, questions, order: questions.length ? [] : indices } }
}
export function current(p: Progress, id: string, now: number) {
  const a = p.practiceAttempt
  if (!a || a.id !== id || a.day !== brasiliaDay(now) || now - a.started > 90 * 60_000)
    throw new Error('ROUND_EXPIRED')
  return a
}
export function lockAnswer(a: Attempt, index: number, choice: string) {
  valid(a.target === 'placement' || a.target === 'daily' || /^(board|test):/.test(a.target))
  valid(Number.isInteger(index) && index >= 0 && index < a.indices.length && index <= a.picks.length)
  const q = allQuestions[a.indices[index]]
  const pick = q[1].indexOf(choice)
  valid(pick >= 0 && (a.picks[index] === undefined || a.picks[index] === pick))
  if (index === a.picks.length) a.picks.push(pick)
  return { correct: q[1][0] as string, why: (q.why ?? '') as string }
}
type Outcome = { base: number; right: number; passed: boolean; patch: Partial<Progress> }
export function grade(p: Progress, a: Attempt, answers: string[]): Outcome {
  const { kind, w, key } = describe(p, a.target)
  const patch: Partial<Progress> = {}
  const board = { ...p.board }
  let base = 0,
    right = 0,
    passed = true
  valid(answers.length <= 15 && answers.every((s) => s.length <= 600))
  if (kind === 'lesson' || kind === 'unit') {
    let expected: string[]
    if (kind === 'lesson') {
      expected = LESSONS.find((x) => x.id === key).q.map((q: any) => q[1][0])
    } else {
      const phrases = UNITS.find((x) => x.id === key).p
      expected = [...a.indices, ...a.indices.slice(0, 2)].map((i, n) => {
        const [en, pt, gap] = phrases[i]
        const type = n === 8 ? 2 : n === 9 ? 0 : n % 4
        return [pt, gap.replace(/[.,?!]/g, ''), en.replace(/[.?!]$/, ''), en][type]
      })
    }
    valid(expected.length === answers.length && expected.length > 0)
    right = expected.filter((v, i) => v === answers[i]).length
    const field = kind === 'lesson' ? 'lessons' : 'units'
    const ratio = right / expected.length
    passed = ratio >= (kind === 'lesson' ? 0.6 : 0.7)
    if (passed)
      patch[field] = {
        ...p[field],
        [key]: Math.max(p[field][key] ?? 0, ratio >= (kind === 'lesson' ? 1 : 0.9) ? 3 : 2),
      }
    base = right * 10
  } else if (kind === 'emoji') {
    valid(answers.length === 5)
    right = answers.filter((s, i) => emOk(s, EMOJI_IDIOMS[a.indices[i]][1])).length
    passed = right >= 3
    const k = 'emoji:' + compact(a.day)
    base = right * 9 + (passed && !board[k] ? 25 : 0)
    if (passed) patch.board = { ...board, [k]: 1 }
  } else {
    valid(answers.length === 0 && a.picks.length === a.indices.length && a.picks.length > 0)
    right = a.picks.filter((x) => x === 0).length
    if (kind === 'placement') {
      const counts = Array.from(
        { length: CERT_WORLDS },
        (_, i) => a.picks.slice(3 * i, 3 * i + 3).filter((x) => x === 0).length,
      )
      const level = placementLevel(counts, CERT_WORLDS - 1)
      for (let i = 0; i < level; i++) board['w' + i + 't15'] = 1
      patch.board = board
      patch.lvl = Math.max(p.lvl ?? 0, level)
      base = right * 2
    } else {
      const [n, need, bonus] = quizSizes[kind]
      valid(a.picks.length === n)
      passed = right >= need
      const k = kind === 'daily' ? 'daily:' + compact(a.day) : key
      base = right * 5 + (passed && !board[k] ? bonus : 0)
      if (passed) {
        patch.board = { ...board, [k]: 1 }
        if (kind === 'chefe' && w < CERT_WORLDS) {
          patch.lvl = Math.max(p.lvl ?? 0, Math.min(w + 1, CERT_WORLDS - 1))
          if (a.target.startsWith('board:'))
            patch.verifiedBosses = [...new Set([...(p.verifiedBosses ?? []), w])]
        }
      }
    }
  }
  return { base, right, passed, patch }
}

export async function credit(
  ctx: MutationCtx,
  p: Progress,
  key: string,
  points: number,
  patch: Partial<Progress>,
  practice = true,
) {
  const now = Date.now(),
    day = brasiliaDay(now),
    today = compact(day)
  const rewards = p.rewardDay === day ? { ...p.rewards } : {}
  const base = Math.max(0, points - (rewards[key] ?? 0))
  rewards[key] = Math.max(points, rewards[key] ?? 0)
  let streak = p.streak,
    freezes = p.freezes ?? 0,
    extra = 0
  if (practice && points > 0) {
    if (p.last !== today) {
      const previous = p.last
        .split('-')
        .map((x, i) => (i ? x.padStart(2, '0') : x))
        .join('-')
      const gap = Math.round((Date.parse(day) - Date.parse(previous)) / 86400000) - 1
      if (gap >= 0 && gap <= freezes) {
        freezes -= gap
        streak++
      } else streak = 1
      if (streak % 7 === 0) freezes = Math.min(2, freezes + 1)
      if ([3, 7, 14, 30, 50, 100, 200, 365].includes(streak)) extra = streak * 5
      Object.assign(patch, { streak, freezes, last: today, days: [...(p.days ?? []), today].slice(-60) })
    }
    if (p.challenge90) patch.challenge90 = markPractice(p.challenge90, day)
  }
  const mult = streak >= 30 ? 2 : streak >= 14 ? 1.5 : streak >= 7 ? 1.25 : streak >= 3 ? 1.1 : 1
  const srvDay = utcDay(),
    spent = p.srvDay === srvDay ? (p.srvGain ?? 0) : 0,
    room = Math.max(0, MAX_XP_GAIN_PER_DAY - spent)
  const reward = creditMissionReward(
    p.goalDay === day ? { ...p, goal: Infinity } : p,
    Math.min(room, Math.round(base * mult) + extra),
    day,
    room,
  )
  const { xp, dayKey, dayXp, goals } = reward
  if (goals > (p.goals ?? 0)) patch.goalDay = day
  if (patch.board)
    for (const k of Object.keys(patch.board)) {
      if (/^(emoji|xword|termo|daily):/.test(k) && k.split(':')[1] !== today) delete patch.board[k]
    }
  await ctx.db.patch(p._id, {
    ...patch,
    rewards,
    rewardDay: day,
    xp: p.xp + xp,
    dayKey,
    dayXp,
    goals,
    srvDay,
    srvGain: spent + xp,
  })
  if (xp) await addWeeklyXp(ctx, p.userId, xp)
  return xp
}

export async function extraActivity(ctx: MutationCtx, p: Progress, target: string, answers: string[]) {
  const day = brasiliaDay(Date.now()),
    today = compact(day),
    date = Number(day.replaceAll('-', ''))
  const board = { ...p.board }
  const patch: Partial<Progress> = { board }
  let base = 0,
    value = 0,
    practice = true
  valid(answers.length <= 11 && answers.every((s) => s.length <= 1200))
  if (target === 'dice') {
    valid(p.diceDay !== today)
    value = 1 + Math.floor(Math.random() * 6)
    patch.diceVal = value
    patch.diceDay = today
    base = value * 5
    practice = false
  } else if (target.startsWith('board:')) {
    const { key, kind } = describe(p, target)
    valid(kind === 'chest' && !board[key])
    board[key] = 1
    base = (key.endsWith('t14') ? 20 : 10) + Math.floor(Math.random() * 21)
    practice = false
  } else if (target === 'termo') {
    const guesses = p.termo?.day === today ? [...p.termo.guesses] : []
    const k = 'termo:' + today
    valid(!board[k] && answers.length === 1 && /^[a-z]{5}$/.test(answers[0]) && guesses.length < 6)
    guesses.push(answers[0])
    patch.termo = { day: today, guesses }
    const n = Math.max(0, Math.round((Date.parse(day) - Date.UTC(2026, 10, 23)) / 86400000))
    const [word] =
      TERMO_ANSWERS[
        sample(TERMO_ANSWERS.length, TERMO_ANSWERS.length, seeded('termo-order'))[n % TERMO_ANSWERS.length]
      ]
    if (word === answers[0]) {
      board[k] = 1
      base = 30 + (6 - guesses.length) * 5
    } else if (guesses.length === 6) board[k] = 2
  } else if (target === 'xword') {
    const k = 'xword:' + today
    valid(!board[k])
    if (!answers.length) board[k] = 2
    else {
      const puzzle = makeCrossword([...XWORDS, ...XWORDS2], seeded('xword' + today), 7, 11)
      valid(answers.length === puzzle.entries.length && puzzle.entries.every((e, i) => e.word === answers[i]))
      board[k] = 1
      base = 40 + answers.length * 5
    }
  } else if (target.startsWith('mission:')) {
    const id = target.slice(8),
      mission = missionById(id)
    if (!mission) throw new Error('INVALID_MISSION')
    valid(mission.minLevel <= open(p) && board[target] !== date)
    valid(answers.length === 2 && answers[0].trim().length >= 8)
    board[target] = date
    // Only the graded question or a successful assessment may earn points.
    if (answers[1] === mission.quiz.options[0] || p.missionEvidence?.[id]?.awardedDay === day) base = 5
    if (p.dailyMission?.day === day && p.dailyMission.missionId === id)
      patch.dailyMission = { ...p.dailyMission, steps: 7 }
  } else if (isWorkoutId(target)) {
    valid(
      !board[target] &&
        workoutForDay(board, date) === target &&
        answers.length === 1 &&
        answers[0].trim().length > 0,
    )
    // Self-assessment can mark completion, never grant ranked XP.
    board[target] = date
  } else throw new Error('INVALID_ACTIVITY')
  const xp = await credit(ctx, p, target, base, patch, practice)
  return { xp, value }
}
