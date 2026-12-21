import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from "convex/values"
import { action, internalMutation } from "./_generated/server"
import { internal } from "./_generated/api"
import { utcDay } from "./perks"

// Natural voice for lesson narration and English sentences (OpenAI text-to-speech).
// Generated audio is returned directly to the client; no persistent cache of arbitrary text.
// New generations are capped per day for the whole app to keep cost predictable.
const TTS_MODEL = process.env.OPENAI_TTS_MODEL || "gpt-4o-mini-tts"
const configured = Number(process.env.TTS_DAILY_NEW ?? 400)
const DAILY_NEW = Number.isSafeInteger(configured) && configured >= 0 ? configured : 400
const MAX_CHARS = 900

const VOICES = {
  // Lesson narration: Brazilian Portuguese explanation with English examples, one voice.
  pt: {
    voice: process.env.OPENAI_TTS_VOICE_PT || "nova",
    instructions:
      "You are a friendly, upbeat Brazilian English teacher. Speak the Portuguese parts in natural Brazilian Portuguese (São Paulo accent), warm and clear, at a relaxed pace. " +
      "Speak every English word or sentence with a natural General American accent, as a native speaker would, then continue in Portuguese. Pause briefly between examples.",
  },
  // English sentences and phrases.
  en: {
    voice: process.env.OPENAI_TTS_VOICE_EN || "nova",
    instructions: "Speak in natural, clear General American English at a calm, conversational pace, like a friendly coworker.",
  },
} as const

// Reserves one new generation for today; false when the daily cap is reached.
export const reserve = internalMutation({
  args: {userId:v.id("users")},
  handler: async (ctx,{userId}) => {
    const day = utcDay()
    const row = await ctx.db.query("ttsDaily").withIndex("by_day", (q) => q.eq("day", day)).first()
    if ((row?.count??0) >= DAILY_NEW) return false
    const usage=await ctx.db.query('aiUsage').withIndex('by_user_day',q=>q.eq('userId',userId).eq('day',day)).unique()
    if ((usage?.tts??0)>=60) return false
    if (usage) await ctx.db.patch(usage._id,{tts:(usage.tts??0)+1})
    else await ctx.db.insert('aiUsage',{userId,day,count:0,tts:1})
    if (row) await ctx.db.patch(row._id, { count: row.count + 1 })
    else await ctx.db.insert("ttsDaily", { day, count: 1 })
    return true
  },
})

export const speak = action({
  args: { text: v.string(), lang: v.union(v.literal("pt"), v.literal("en")) },
  handler: async (ctx, { text, lang }): Promise<{ ok: true; url: string } | { ok: false; code: string }> => {
    const userId=await getAuthUserId(ctx)
    if(!userId)return {ok:false,code:'UNAUTHENTICATED'}
    const input = text.replace(/\s+/g, " ").trim()
    if (!input || input.length > MAX_CHARS) return { ok: false, code: "BAD_INPUT" }
    const cfg = VOICES[lang]

    const key = process.env.OPENAI_API_KEY
    if (!key) return { ok: false, code: "NO_PROVIDER" }
    if (!(await ctx.runMutation(internal.tts.reserve, {userId}))) return { ok: false, code: "BUSY" }
    const ctrl = new AbortController()
    const timer = setTimeout(() => ctrl.abort(), 20_000)
    try {
      const res = await fetch("https://api.openai.com/v1/audio/speech", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: TTS_MODEL, voice: cfg.voice, input, instructions: cfg.instructions, response_format: "mp3" }),
        signal: ctrl.signal,
      })
      if (!res.ok) {
        console.warn(`TTS failed (${res.status})`)
        return { ok: false, code: "ERROR" }
      }
      const bytes = new Uint8Array(await res.arrayBuffer())
      // Stay below the Convex response-size limit; longer clips use the browser fallback.
      if (bytes.length > 600_000) return { ok: false, code: "ERROR" }
      let binary = ""
      for (let i=0; i<bytes.length; i+=8192) binary += String.fromCharCode(...bytes.subarray(i,i+8192))
      return { ok: true, url: "data:audio/mpeg;base64," + btoa(binary) }
    } catch {
      return { ok: false, code: "ERROR" }
    } finally {
      clearTimeout(timer)
    }
  },
})
