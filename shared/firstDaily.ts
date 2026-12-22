export const dailyStages = [
  ['daily_view', 'Viram a pergunta'],
  ['daily_start', 'Iniciaram resposta'],
  ['daily_send', 'Enviaram resposta'],
  ['daily_done', 'Viram a conquista'],
  ['daily_board', 'Abriram o tabuleiro'],
] as const
export type DailyEvent = typeof dailyStages[number][0] | 'daily_skip' | 'daily_login' | 'daily_plan' | 'daily_ai' | 'daily_example'
const names = new Set<string>([...dailyStages.map(([name]) => name), 'daily_skip', 'daily_login', 'daily_plan', 'daily_ai', 'daily_example'])
const sources = ['tabnews', 'reddit', 'youtube', 'devto', 'melhorlance', 'google', 'outros', 'direto']
export function dailySource(referrer: string, campaign: string | null) {
  if (campaign && sources.includes(campaign)) return campaign
  if (!referrer) return 'direto'
  try {
    const host = new URL(referrer).hostname
    const known = ['tabnews.com.br', 'reddit.com', 'youtube.com', 'dev.to', 'melhorlance.dev', 'google.com']
    const i = known.findIndex(domain => host === domain || host.endsWith('.' + domain))
    return i < 0 ? 'outros' : sources[i]
  } catch {
    return 'outros'
  }
}
export function validDailyEvent(name: string, props: string) {
  if (name === 'daily_landing') return sources.includes(props)
  const [id, source, ...extra] = props.split('.')
  return names.has(name) && /^[a-f0-9]{16}$/.test(id) && sources.includes(source) && extra.length === 0
}

export type DailyMetric = { anon: string; name: string; props?: string; ts: number; day: string }
export function summarizeDaily(events: DailyMetric[], since: string, now: number) {
  const landings = new Set<string>()
  const visits = new Map<string, { last: number; reached: number; actions: Set<string> }>()
  const sourcesSeen = new Map<string, number>()
  // Events can arrive out of order. Count each step at most once per attempt.
  for (const { anon, name, props, ts, day } of events.slice().sort((a,b) => a.ts - b.ts)) {
    if (!anon || !props || !validDailyEvent(name, props)) continue
    if (name === 'daily_landing') {
      if (day >= since) landings.add(anon)
      continue
    }
    const key = anon + ':' + props
    if (name === 'daily_view' && day >= since && !visits.has(key)) {
      const source = props.split('.')[1]
      sourcesSeen.set(source, (sourcesSeen.get(source) ?? 0) + 1)
      visits.set(key, { last: ts, reached: 0, actions: new Set() })
    }
    const visit = visits.get(key)
    if (!visit) continue
    visit.last = ts
    visit.actions.add(name)
    const stage = dailyStages.findIndex(([event]) => event === name)
    visit.reached = Math.max(visit.reached, stage)
  }
  const all = [...visits.values()]
  const count = (name: string) => all.filter(v => v.actions.has(name)).length
  return {
    landing: landings.size,
    stages: dailyStages.map(([, k], i) => ({
      k, n: all.filter(v => v.reached >= i).length,
      stopped: all.filter(v => i < dailyStages.length - 1 && v.reached === i && now - v.last >= 900000 &&
        !v.actions.has('daily_skip') && !v.actions.has('daily_login') && !v.actions.has('daily_plan')).length,
    })),
    skip: count('daily_skip'), login: count('daily_login'), plan: count('daily_plan'),
    ai: count('daily_ai'), example: count('daily_example'),
    sources: [...sourcesSeen].map(([k,n]) => ({ k, n })).sort((a,b) => b.n - a.n),
  }
}
