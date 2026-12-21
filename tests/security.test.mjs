import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, mkdtemp, rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import session from '../api/session.js'

await mkdir('test-results', { recursive: true })
const dir = await mkdtemp('test-results/security-')
after(() => rm(dir, { recursive: true, force: true }))
const outfile = dir + '/checks.mjs'
await build({
  stdin: {
    contents: `
  export * as progress from './convex/progress'
  export * as rules from './convex/lib/practice'
  export * as data from './src/gym/data'
  export * as social from './convex/social'
  export * as admin from './convex/admin'
  export * as tts from './convex/tts'
  export * as push from './convex/push'
  export * as auth from './convex/auth'
`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  packages: 'external',
  platform: 'node',
  format: 'esm',
  outfile,
})
const { progress, rules, data, social, admin, tts, push, auth } = await import(pathToFileURL(outfile))
function fixture(uid = 'learner') {
  const p = { _id: 'p', userId: uid, xp: 0, streak: 0, last: '', units: {}, lessons: {}, board: {} }
  const ctx = {
    auth: { getUserIdentity: async () => (uid ? { subject: uid } : null) },
    db: {
      get: async (id) => (id === uid ? { leaguePrivate: true } : null),
      query: (table) => ({
        withIndex: () => ({ unique: async () => (table === 'progress' ? structuredClone(p) : null) }),
      }),
      patch: async (id, patch) => {
        assert.equal(id, p._id)
        Object.assign(p, structuredClone(patch))
      },
    },
  }
  return {
    ctx,
    p,
    begin: (target) => progress.begin._handler(ctx, { target }),
    finish: (id, answers = []) => progress.finish._handler(ctx, { id, answers }),
  }
}
test('progress is server-owned and paid audio requires a session', async () => {
  const { ctx, begin } = fixture(null)
  assert.equal(progress.save, undefined)
  assert.equal(progress.challengePractice, undefined)
  await assert.rejects(begin('daily'), /UNAUTHENTICATED/)
  assert.equal((await tts.speak._handler(ctx, { text: 'hello', lang: 'en' })).code, 'UNAUTHENTICATED')
  assert.equal(
    await tts.reserve._handler(
      {
        db: {
          query: (name) => ({
            withIndex: () => ({
              first: async () => null,
              unique: async () => (name === 'aiUsage' ? { tts: 60 } : null),
            }),
          }),
        },
      },
      { userId: 'learner' },
    ),
    false,
  )
})
test('preferences cannot write progress or finish a mission', async () => {
  const { ctx, p } = fixture()
  const prefs = { goal: 30, purpose: 'team', mission: { id: 'daily-login', steps: 7 } }
  await progress.preferences._handler(ctx, { ...prefs, xp: 100, streak: 12, board: { w0t15: 1 } })
  assert.equal(p.goal, 30)
  assert.equal(p.dailyMission, undefined)
  assert.equal(p.xp, 0)
  assert.equal(p.streak, 0)
  assert.deepEqual(p.board, {})
  await assert.rejects(progress.preferences._handler(ctx, { ...prefs, goal: -1 }), /INVALID_PREFERENCE/)
})
test('account-bound attempts expire, cannot be replaced by an old attempt or closed twice', async () => {
  const { begin, finish, p, ctx } = fixture()
  const first = await begin('daily')
  assert.equal(first.questions.length, 7)
  assert.deepEqual(Object.keys(first.questions[0]).sort(), ['options', 'prompt'])
  const view = await progress.get._handler(ctx, {})
  assert.equal(view.progress.practiceAttempt, undefined)
  await assert.rejects(fixture('second').finish(first.id), /ROUND_EXPIRED/)
  const { id, questions } = await begin('daily')
  await assert.rejects(finish(first.id), /ROUND_EXPIRED/)
  await assert.rejects(finish(id), /INVALID_PRACTICE/)
  const answer = (index, choice) => progress.answer._handler(ctx, { id, index, choice })
  await assert.rejects(answer(1, questions[1].options[0]), /INVALID_PRACTICE/)
  await answer(0, questions[0].options[0])
  const other = questions[0].options.find((s) => s !== questions[0].options[0])
  await assert.rejects(answer(0, other), /INVALID_PRACTICE/)
  for (let i = 1; i < questions.length; i++) await answer(i, questions[i].options[0])
  await finish(id)
  await assert.rejects(finish(id), /ROUND_EXPIRED/)
  const old = await begin('daily')
  p.practiceAttempt.started -= 91 * 60000
  await assert.rejects(finish(old.id), /ROUND_EXPIRED/)
  p.attemptCount = 200
  await assert.rejects(begin('daily'), /PRACTICE_LIMIT/)
})
test('board ordering, server scoring, streak and repeat rewards', async () => {
  const { p, begin, finish, ctx } = fixture()
  const target = rules.path(0)[1]
  await assert.rejects(begin('board:w0t15'), /INVALID_PRACTICE/)
  await assert.rejects(begin('unit:standup'), /INVALID_PRACTICE/)
  const lesson = data.LESSONS.find((l) => 'lesson:' + l.id === target)
  const correct = lesson.q.map((q) => q[1][0])
  const bad = await finish(
    (await begin(target)).id,
    correct.map(() => ''),
  )
  assert.equal(bad.passed, false)
  assert.equal(p.xp, 0)
  assert.equal(p.lessons[lesson.id], undefined)
  const good = await finish((await begin(target)).id, correct)
  assert.equal(good.passed, true)
  assert.equal(p.lessons[lesson.id], 3)
  assert.ok(good.xp > 0)
  assert.equal((await finish((await begin(target)).id, correct)).xp, 0)
  assert.equal(p.streak, 1)
  const round = await begin('unit:standup')
  const u = data.UNITS.find((u) => u.id === 'standup')
  const answers = round.order.map((n, i) => {
    const [en, pt, gap] = u.p[n]
    return [pt, gap.replace(/[.,?!]/g, ''), en.replace(/[.?!]$/, ''), en][i % 4]
  })
  answers.push(u.p[round.order[0]][0].replace(/[.?!]$/, ''), u.p[round.order[1]][1])
  assert.equal((await finish(round.id, answers)).right, 10)
  const claim = () => progress.activity._handler(ctx, { target: 'board:w0t3', answers: [] })
  assert.ok((await claim()).xp > 0)
  await assert.rejects(claim(), /INVALID_PRACTICE/)
})
test('only a passed board boss can establish new certificate proof', async () => {
  const { ctx, p } = fixture()
  const round = rules.newRound(p, 'test:w0t15', Date.now()).attempt
  const passed = { ...round, picks: Array(10).fill(0) }
  Object.assign(p, rules.grade(p, passed, []).patch)
  assert.equal(p.board.w0t15, 1)
  assert.equal(p.verifiedBosses, undefined)
  assert.equal(
    (await social.issueCertificate._handler(ctx, { world: 0, name: 'Example Name' })).code,
    'NOT_DONE',
  )
  for (const [i, key] of rules.path(0).entries()) {
    const [type, id] = key.split(':')
    if (type === 'lesson') p.lessons[id] = 3
    else if (type === 'unit') p.units[id] = 3
    else if (i < 15) p.board['w0t' + i] = 1
  }
  const boss = { ...passed, target: 'board:w0t15' }
  assert.equal(rules.grade(p, { ...boss, picks: Array(10).fill(1) }, []).patch.verifiedBosses, undefined)
  assert.deepEqual(rules.grade(p, boss, []).patch.verifiedBosses, [0])
})
test('unverified addresses cannot link a social identity or become admins', async () => {
  const email = 'staff@example.test'
  process.env.ADMIN_EMAILS = email
  const ctx = { db: { get: async () => ({ email }) } }
  assert.equal(await admin.isAdmin(ctx, 'staff'), false)
  await assert.rejects(
    auth.linkUser(ctx, { existingUserId: null, profile: { email }, provider: { type: 'oidc' } }),
    /UNVERIFIED_EMAIL/,
  )
  assert.equal(
    await admin.isAdmin({ db: { get: async () => ({ email, emailVerificationTime: 123 }) } }, 'staff'),
    true,
  )
})
test('push accepts only approved origins and respects ownership', async () => {
  const endpoint = 'https://fcm.googleapis.com/fcm/send/example'
  assert.ok(push.allowedPushEndpoint(endpoint))
  assert.equal(push.allowedPushEndpoint('https://example.test/'), false)
  const { ctx } = fixture()
  ctx.db.query = () => ({ withIndex: () => ({ first: async () => ({ _id: 'other', userId: 'other' }) }) })
  ctx.db.delete = () => assert.fail('cannot remove another subscription')
  await push.unsubscribe._handler(ctx, { endpoint })
})
async function request(body, headers = {}) {
  const response = {
    headers: {},
    setHeader(k, v) {
      this.headers[k] = v
    },
    end(value) {
      this.body = JSON.parse(value)
    },
  }
  await session(
    {
      method: 'POST',
      headers: {
        host: 'dev-english.com',
        origin: 'https://dev-english.com',
        'content-type': 'application/json',
        'x-dev-english': 'session',
        ...headers,
      },
      body,
    },
    response,
  )
  return response
}
test('session gateway checks origin and keeps refresh and OAuth secrets in HttpOnly cookies', async (t) => {
  process.env.VITE_CONVEX_URL = 'https://example.convex.cloud'
  let result = { tokens: { token: 'memory', refreshToken: 'private-refresh' } }
  let sent
  t.mock.method(globalThis, 'fetch', async (url, opts) => {
    sent = JSON.parse(opts.body)
    return Response.json({ status: 'success', value: result })
  })
  const login = {
    action: 'login',
    provider: 'password',
    params: { flow: 'signIn', email: 'u@example.test', password: 'local-test-only' },
  }
  assert.equal((await request(login, { origin: 'https://example.test' })).statusCode, 403)
  assert.equal((await request(login, { 'x-dev-english': '' })).statusCode, 403)
  assert.equal(
    (await request({ action: 'login', provider: 'google', params: { redirectTo: 'https://example.test/' } }))
      .statusCode,
    400,
  )
  assert.equal(sent, undefined)
  const res = await request(login)
  assert.deepEqual(res.body, { token: 'memory' })
  assert.equal(res.headers['Cache-Control'], 'private, no-store')
  const [cookie] = res.headers['Set-Cookie']
  assert.match(cookie, /^__Host-dev-refresh=private-refresh; Path=\/; HttpOnly; SameSite=Lax; Secure;/)
  assert.deepEqual((await request({ action: 'refresh', refreshToken: 'ignore' })).body, { token: null })
  await request({ action: 'refresh' }, { cookie: cookie.split(';')[0] })
  assert.equal(sent.args[0].refreshToken, 'private-refresh')
  result = { redirect: 'https://example.convex.site/api/auth/signin/google', verifier: 'private-verifier' }
  const social = await request({
    action: 'login',
    provider: 'google',
    params: { redirectTo: 'https://dev-english.com/app' },
  })
  assert.deepEqual(social.body, { redirect: result.redirect })
  assert.match(social.headers['Set-Cookie'][0], /^__Host-dev-verifier=private-verifier;.*HttpOnly/)
  assert.equal((await request({ action: 'callback', code: 'test' })).statusCode, 400)
  assert.ok((await request({ action: 'logout' })).headers['Set-Cookie'].every((c) => c.includes('Max-Age=0')))
})
