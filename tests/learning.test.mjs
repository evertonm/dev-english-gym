import test from 'node:test'
import assert from 'node:assert/strict'
import { MISSIONS, SKILLS, cacheableEvidence, cleanDailyMission, creditMissionReward, mergeDailyMission, mergeDailyXp, mergePurpose, missionReward, nextEvidence, parseLearningFeedback, selectMission, skillProgress, villageBuildings } from '../shared/learning.ts'

const day = '2026-12-01'
const result = (score = 80, on = day) => nextEvidence(undefined, score, on, Date.parse(on))
const valid = { clarity: 3, grammar: 3, task: 4, goalMet: true, praise: 'Você comunicou o próximo passo.', improvements: ['Use um prazo concreto.'], better: 'I will check the logs and share an update tomorrow.', reviewPrompt: 'Avise que vai verificar o banco amanhã.', reviewAnswer: 'I will check the database tomorrow.' }

test('every workplace skill has distinct curated tasks and a basic entry point', () => {
  assert.equal(new Set(MISSIONS.map(m => m.id)).size, MISSIONS.length)
  for (const skill of SKILLS) {
    const missions = MISSIONS.filter(m => m.skill === skill.id)
    assert.ok(missions.length >= 3)
    assert.ok(missions.some(m => m.minLevel === 0))
    for (const m of missions) assert.ok(m.context && m.task && m.example && m.quiz.options.length >= 3 && m.review.answer)
  }
})

test('daily suggestions respect level, objective, previously assessed tasks and the calendar', () => {
  const first = selectMission(0, 'job', {}, day)
  assert.ok(['career', 'planning'].includes(first.skill))
  assert.equal(first.minLevel, 0)
  assert.equal(selectMission(0, 'job', {}, day).id, first.id)
  assert.notEqual(selectMission(0, 'job', { [first.id]: result() }, day).id, first.id)
  assert.ok(selectMission(0, 'travel', {}, day).id.startsWith('travel-'))
  const nextDays = Array.from({ length: 12 }, (_, i) => selectMission(0, 'team', {}, `2026-12-${String(i + 1).padStart(2, '0')}`).id)
  assert.ok(new Set(nextDays).size > 1, 'days vary even without paid AI evaluations')
})

test('resuming on another device unions steps only for the same daily task', () => {
  const a = { day, missionId: 'daily-login', steps: 1 }
  const b = { ...a, steps: 2 }
  assert.deepEqual(mergeDailyMission(a, b), { ...a, steps: 3 })
  const other = { day, missionId: 'help-logs', steps: 4 }
  assert.notEqual(mergeDailyMission(a, other).steps, 5)
  assert.deepEqual(mergeDailyMission(a, other), mergeDailyMission(other, a))
  assert.equal(mergeDailyMission({ ...a, steps: 7 }, { ...a, day: '2026-12-02', steps: 0 }).steps, 0)
  assert.equal(cleanDailyMission({ ...a, missionId: 'arbitrary-task' }), undefined)
  assert.equal(cleanDailyMission({ ...a, day: '2026-02-31' }), undefined)
  assert.equal(cleanDailyMission({ ...a, steps: 255 }), undefined)
})

test('a stale device cannot overwrite a more recent learning objective', () => {
  assert.deepEqual(mergePurpose({ purpose: 'job', purposeUpdatedAt: 20 }, { purpose: 'team', purposeUpdatedAt: 10 }), { purpose: 'job', purposeUpdatedAt: 20 })
  assert.deepEqual(mergePurpose({}, { purpose: 'invalid' }), { purpose: 'team', purposeUpdatedAt: 0 })
})

test('malformed model feedback is rejected and an unmet objective cannot pass', () => {
  assert.equal(parseLearningFeedback(JSON.stringify(valid)).score, 83)
  assert.equal(parseLearningFeedback(JSON.stringify({ ...valid, clarity: 4, grammar: 4, goalMet: false })).score, 59)
  for (const patch of [{ clarity: 99 }, { task: '4' }, { grammar: -1 }, { goalMet: 'true' }, { improvements: ['a', 'b', 'c'] }, { better: '' }]) {
    assert.throws(() => parseLearningFeedback(JSON.stringify({ ...valid, ...patch })))
  }
  assert.throws(() => parseLearningFeedback('Your score is 100'))
})

test('ability requires separate successful tasks across separate days, not retries or XP', () => {
  const one = { 'daily-login': result() }
  const status = evidence => skillProgress(evidence).find(s => s.id === 'standup')
  assert.equal(status({}).status, 'A praticar')
  assert.equal(status(one).demonstrated, false)
  assert.equal(status({ ...one, 'daily-api': result() }).demonstrated, false)
  assert.equal(status({ ...one, 'daily-api': result(80, '2026-12-02') }).demonstrated, true)
  assert.equal(status({ ...one, 'daily-api': result(59, '2026-12-02') }).demonstrated, false)
  const retried = nextEvidence(one['daily-login'], 95, '2026-12-02', Date.now())
  assert.equal(status({ 'daily-login': retried }).demonstrated, false)
  assert.equal(villageBuildings({ ...one, 'daily-api': result(80, '2026-12-02') }).find(b => b.id === 'square').restored, true)
  assert.equal(villageBuildings({}).some(b => b.restored), false)
})

test('reward is granted once per successful task/day and respects the server daily XP cap', () => {
  assert.equal(missionReward(80, undefined, day, 0, 100), 20)
  assert.equal(missionReward(100, day, day, 0, 100), 0)
  assert.equal(missionReward(69, undefined, day, 0, 100), 0)
  assert.equal(missionReward(80, '2026-11-30', day, 95, 100), 5)
  assert.equal(missionReward(80, undefined, day, 100, 100), 0)
  const previous = { ...result(95), awardedDay: day }
  const retried = nextEvidence(previous, 50, day, Date.now())
  assert.equal(retried.best, 95)
  assert.equal(retried.last, 50)
  assert.equal(retried.awardedDay, day)
  assert.equal(retried.attempts, 2)
})

test('writing examples stay in memory for comparison but never enter the device cache', () => {
  const evidence = { 'daily-login': { ...result(), firstAnswer: 'My first answer.', lastAnswer: 'My latest answer.' } }
  const cached = cacheableEvidence(evidence)
  assert.equal(cached['daily-login'].best, 80)
  assert.equal(cached['daily-login'].firstAnswer, undefined)
  assert.equal(cached['daily-login'].lastAnswer, undefined)
  assert.equal(evidence['daily-login'].firstAnswer, 'My first answer.')
  assert.doesNotMatch(JSON.stringify(cached), /My (first|latest) answer/)
})

test('server rewards contribute to the daily goal once and an old device cannot erase them', () => {
  const credit = creditMissionReward({ dayKey: '2026-12-1', dayXp: 40, goal: 50, goals: 3 }, 20, day, 100)
  assert.deepEqual(credit, { xp: 30, dayXp: 70, dayKey: '2026-12-1', goals: 4 })
  assert.equal(creditMissionReward({ ...credit, goal: 50 }, 0, day, 100).goals, 4)
  assert.equal(creditMissionReward({ dayKey: '2026-11-30', dayXp: 100, goal: 50 }, 20, day, 100).dayXp, 20)
  assert.equal(creditMissionReward({ dayKey: day, dayXp: 40, goal: 50 }, 20, day, 25).xp, 25)
  assert.deepEqual(mergeDailyXp(credit, { dayKey: day, dayXp: 20, goals: 3 }), { dayKey: '2026-12-1', dayXp: 70, goals: 4 })
  assert.equal(mergeDailyXp(credit, { dayKey: '2026-12-2', dayXp: 5 }).dayXp, 5)
})
