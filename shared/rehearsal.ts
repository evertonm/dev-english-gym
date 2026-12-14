import type { LearningFeedback } from './learning'

export type PracticeMessage = { role: 'user' | 'assistant'; content: string }
export type RehearsalContext = { context: string; objective: string }
export type Preparation = {
  title: string
  phrases: { en: string; pt: string; use: string }[]
  opening: { reply: string; pt: string; hint: string }
}
export type IntentHelp = { phrase: string; pt: string; tip: string }
export type ReviewPhrase = { wrong: string; better: string; tip: string; practicePrompt: string; practiceAnswer: string }
export type ConversationFeedback = LearningFeedback & { review?: ReviewPhrase }

export const REHEARSAL_LIMITS = { context: 900, objective: 240, intention: 400, turns: 41 } as const

export function validRehearsal(value: RehearsalContext): boolean {
  return typeof value?.context === 'string' && value.context.trim().length >= 20 && value.context.length <= REHEARSAL_LIMITS.context &&
    typeof value?.objective === 'string' && value.objective.trim().length >= 8 && value.objective.length <= REHEARSAL_LIMITS.objective
}

export function validPracticeHistory(history: PracticeMessage[], requireReply = false): boolean {
  if (!Array.isArray(history) || history.length > REHEARSAL_LIMITS.turns) return false
  if (requireReply && (!history.length || history[history.length - 1]?.role !== 'user')) return false
  return history.every((message, index) =>
    (message.role === 'user' || message.role === 'assistant') && typeof message.content === 'string' &&
    message.content.trim().length > 0 && message.content.length <= 1200 &&
    (index === 0 || message.role !== history[index - 1].role))
}

function objectFrom(text: string): Record<string, unknown> {
  const value = JSON.parse(text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, ''))
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Error('Invalid AI response')
  return value
}
function textField(value: unknown, max: number): string {
  if (typeof value !== 'string' || !value.trim() || value.length > max) throw new Error('Invalid AI text')
  return value.trim()
}

export function parsePreparation(text: string): Preparation {
  const value = objectFrom(text)
  if (!Array.isArray(value.phrases) || value.phrases.length < 1 || value.phrases.length > 4) throw new Error('Invalid phrases')
  const opening = value.opening as Record<string, unknown> | undefined
  if (!opening || typeof opening !== 'object') throw new Error('Invalid opening')
  return {
    title: textField(value.title, 120),
    phrases: value.phrases.map(phrase => ({ en: textField(phrase.en, 400), pt: textField(phrase.pt, 400), use: textField(phrase.use, 200) })),
    opening: { reply: textField(opening.reply, 900), pt: textField(opening.pt, 900), hint: textField(opening.hint, 600) },
  }
}

export function parseIntentHelp(text: string): IntentHelp {
  const value = objectFrom(text)
  return { phrase: textField(value.phrase, 600), pt: textField(value.pt, 600), tip: textField(value.tip, 300) }
}

// A model can suggest a rewrite, but cannot invent a sentence the learner supposedly said.
export function reviewFromFeedback(text: string, feedback: LearningFeedback, history: PracticeMessage[]): ReviewPhrase | undefined {
  const value = objectFrom(text)
  const original = typeof value.original === 'string' ? value.original.trim() : ''
  if (!original || original.length > 600 || !history.some(m => m.role === 'user' && m.content.trim() === original)) return undefined
  if (original === feedback.better || feedback.better.length > 600) return undefined
  return { wrong: original, better: feedback.better, tip: (feedback.improvements[0] || feedback.praise).slice(0, 300), practicePrompt: feedback.reviewPrompt.slice(0, 600), practiceAnswer: feedback.reviewAnswer.slice(0, 600) }
}

export const reviewTomorrow = (now: number) => now + 86_400_000
