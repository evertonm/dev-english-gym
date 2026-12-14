import test from 'node:test'
import assert from 'node:assert/strict'
import { parsePreparation, parseIntentHelp, reviewFromFeedback, validRehearsal, validPracticeHistory, reviewTomorrow } from '../shared/rehearsal.ts'
import { aiAccess } from '../convex/perks.ts'

test('rehearsals reject empty, oversized or incomplete situations', () => {
  assert.equal(validRehearsal({ context: 'O deploy atrasou porque os testes falharam no CI.', objective: 'Explicar o impedimento e pedir ajuda.' }), true)
  for (const setup of [{ context: '', objective: 'Pedir ajuda.' }, { context: 'a'.repeat(901), objective: 'Pedir ajuda.' }, { context: 'O deploy atrasou porque os testes falharam.', objective: ' ' }]) assert.equal(validRehearsal(setup), false)
  assert.equal(validPracticeHistory([{ role: 'assistant', content: 'What happened?' }, { role: 'user', content: 'The build failed.' }], true), true)
  assert.equal(validPracticeHistory([{ role: 'assistant', content: 'What happened?' }], true), false)
  assert.equal(validPracticeHistory([{ role: 'user', content: 'one' }, { role: 'user', content: 'two' }]), false)
})

test('malformed model preparations and intent suggestions are rejected before use', () => {
  const preparation = { title: 'Explique o atraso', phrases: [{ en: 'The build failed.', pt: 'O build falhou.', use: 'Explique o impedimento.' }], opening: { reply: 'What happened?', pt: 'O que aconteceu?', hint: 'The build failed.' } }
  assert.equal(parsePreparation(JSON.stringify(preparation)).opening.reply, 'What happened?')
  assert.throws(() => parsePreparation(JSON.stringify({ ...preparation, phrases: [] })))
  assert.throws(() => parsePreparation(JSON.stringify({ ...preparation, opening: { reply: null } })))
  assert.throws(() => parseIntentHelp('{"phrase":"","pt":"x","tip":"x"}'))
  assert.throws(() => parseIntentHelp(JSON.stringify({ phrase: 'x'.repeat(601), pt: 'x', tip: 'x' })))
})

test('review excerpts must quote a real learner turn, never the assistant or an invented sentence', () => {
  const history = [{ role: 'assistant', content: 'What will you do?' }, { role: 'user', content: 'I will fixed the bug.' }]
  const feedback = { better: 'I will fix the bug.', improvements: ['Depois de will, use a forma base.'], praise: 'Você explicou seu próximo passo.', reviewPrompt: 'Diga que vai revisar o PR amanhã.', reviewAnswer: 'I will review the PR tomorrow.' }
  const review = reviewFromFeedback('{"original":"I will fixed the bug."}', feedback, history)
  assert.equal(review.wrong, history[1].content)
  assert.equal(review.practicePrompt, feedback.reviewPrompt)
  assert.equal(reviewFromFeedback('{"original":"I am a senior engineer."}', feedback, history), undefined)
  assert.equal(reviewFromFeedback('{"original":"What will you do?"}', feedback, history), undefined)
  assert.equal(reviewFromFeedback('{}', feedback, history), undefined)
  assert.equal(reviewTomorrow(Date.UTC(2026, 11, 14, 2)), Date.UTC(2026, 11, 15, 2))
})

test('Premium expires on the server and never removes existing rank benefits', () => {
  const now = Date.UTC(2026, 11, 14)
  assert.deepEqual(aiAccess(0, undefined, 100, now), { plan: 'free', limit: 10, premiumUntil: null })
  assert.deepEqual(aiAccess(3600, now - 1, 100, now), { plan: 'free', limit: 40, premiumUntil: null })
  assert.deepEqual(aiAccess(0, now + 1000, 100, now), { plan: 'premium', limit: 100, premiumUntil: now + 1000 })
  assert.equal(aiAccess(3600, now + 1000, 10, now).limit, 40)
  assert.equal(aiAccess(0, now, 100, now).plan, 'free')
  assert.equal(aiAccess(0, Infinity, 100, now).plan, 'free')
  assert.equal(aiAccess(0, now + 1000, NaN, now).limit, 100)
})
