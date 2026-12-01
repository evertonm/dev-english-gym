/** Curated workplace tasks. The model coaches answers; it never chooses XP or unlock rules. */
export const PURPOSES = {
  job: 'Conseguir uma vaga internacional',
  team: 'Conversar melhor com o time',
  travel: 'Viajar ou morar fora',
  grow: 'Melhorar meu inglês',
} as const
export type LearningPurpose = keyof typeof PURPOSES

export const SKILLS = [
  { id: 'standup', title: 'Participar da daily', canDo: 'Consigo explicar meu progresso e meus impedimentos.', building: 'square' },
  { id: 'help', title: 'Pedir ajuda', canDo: 'Consigo pedir ajuda e esclarecer uma dúvida.', building: 'workshop' },
  { id: 'review', title: 'Conversar sobre um PR', canDo: 'Consigo responder a um review com um próximo passo.', building: 'library' },
  { id: 'incident', title: 'Explicar um problema', canDo: 'Consigo comunicar impacto, ações e próximos passos.', building: 'workshop' },
  { id: 'career', title: 'Falar sobre minha experiência', canDo: 'Consigo apresentar minha experiência com exemplos.', building: 'square' },
  { id: 'planning', title: 'Combinar prazos e decisões', canDo: 'Consigo propor um prazo ou explicar uma decisão.', building: 'library' },
] as const
export type SkillId = (typeof SKILLS)[number]['id']

export type Mission = {
  id: string; skill: SkillId; minLevel: number; title: string; context: string; task: string
  example: string; focus: string; phrase: { en: string; pt: string }
  quiz: { ask: string; options: readonly string[]; why: string }
  review: { prompt: string; answer: string }
  purposes?: readonly LearningPurpose[]
}

type Task = [string, SkillId, number, string, string, string, string]
const TASKS: Task[] = [
  ['daily-login', 'standup', 0, 'Atualize o time sobre o login', 'Ontem você corrigiu o login. Hoje vai escrever testes. Ainda precisa de um review.', 'Conte o que fez, o próximo passo e o impedimento em duas ou três frases.', "Yesterday I fixed the login bug. Today I’m going to write tests. I’m waiting for a review."] ,
  ['daily-api', 'standup', 0, 'Avise sobre os testes da API', 'Você terminou os testes da API, vai conferir o CI e está sem impedimentos.', 'Dê uma atualização curta incluindo o que terminou, o que fará e se precisa de ajuda.', "I finished the API tests. I’ll check CI next. No blockers on my side."],
  ['daily-blocker', 'standup', 1, 'Explique um impedimento', 'A tela de pagamento está pronta, mas falta uma credencial do ambiente de testes.', 'Explique seu progresso, a dependência e quem poderia ajudar a destravar a entrega.', 'The payment screen is ready, but I’m blocked by a missing test credential. Could someone from the platform team help me get access?'],
  ['help-logs', 'help', 0, 'Peça ajuda com um erro', 'O build falhou. Você já leu o log e não entendeu uma mensagem.', 'Peça ajuda com educação, diga o que já tentou e faça uma pergunta específica.', 'Could you help me with this build error? I checked the logs, but I don’t understand this message. Do you have a minute to look at it?'],
  ['help-repeat', 'help', 0, 'Peça para esclarecer uma tarefa', 'Um colega explicou uma tarefa muito rápido. Você entendeu o prazo, mas não o comportamento esperado.', 'Peça para repetir a explicação e confirme qual parte você não entendeu.', 'Could you explain the expected behavior again, please? I understand the deadline, but I’m not sure what should happen after login.'],
  ['help-pair', 'help', 1, 'Combine uma sessão de pair', 'Você reproduziu um bug, mas não achou a causa. Precisa de 15 minutos com um colega.', 'Conte o que verificou, peça uma sessão de pair e proponha um horário.', 'I reproduced the bug and checked the logs, but I haven’t found the cause yet. Could we pair for fifteen minutes after lunch?'],
  ['review-test', 'review', 0, 'Responda a um pedido de teste', 'No seu PR, um colega pediu um teste para a situação em que a API fica indisponível.', 'Reconheça o comentário e diga o que fará antes do merge.', 'Good catch. I’ll add a test for the API failure and share the result before we merge.'],
  ['review-name', 'review', 0, 'Sugira um nome mais claro', 'Você está revisando uma função chamada processData que, na verdade, calcula o total de um pedido.', 'Sugira um nome mais claro com educação e explique por quê.', 'Could we rename this function to calculateOrderTotal? That would make its purpose clearer.'],
  ['review-disagree', 'review', 2, 'Discorde de um comentário no PR', 'Um colega sugeriu adicionar um cache. Você acredita que a invalidação aumentaria o risco e quer medir a consulta primeiro.', 'Reconheça a sugestão, explique sua preocupação e proponha uma alternativa verificável.', 'I see the benefit of caching, but I’m concerned about invalidation. Could we measure the query first and add a cache only if the latency is still too high?'],
  ['incident-login', 'incident', 0, 'Avise sobre um bug em produção', 'Alguns usuários não conseguem entrar no app depois da última atualização. O time está investigando.', 'Diga qual é o problema, quem é afetado e o que o time está fazendo, sem inventar uma causa.', 'Some users can’t log in after the latest update. We’re checking the logs to understand what happened. I’ll share another update in thirty minutes.'],
  ['incident-rollback', 'incident', 1, 'Comunique uma reversão', 'Os erros no checkout aumentaram após um deploy. Você decidiu reverter e monitorar a taxa de erros.', 'Explique a decisão, o motivo e como verificará se a recuperação funcionou.', 'We’re rolling back the release because checkout errors increased after the deploy. We’ll monitor the error rate to confirm that the service has recovered.'],
  ['incident-handoff', 'incident', 2, 'Passe um incidente para outro fuso', 'A API está lenta. Você verificou os logs, o impacto continua e o próximo plantonista deve investigar o banco.', 'Passe os fatos confirmados, a próxima ação e um horário para a próxima atualização.', 'API latency is still high. I checked the logs but haven’t confirmed the cause. Please check the database metrics and post an update in the incident channel in thirty minutes.'],
  ['career-intro', 'career', 0, 'Apresente-se a um recrutador', 'Um recrutador de uma empresa internacional pediu uma apresentação curta.', 'Use informações reais ou fictícias para dizer sua função, uma tecnologia e o tipo de vaga que procura.', 'I’m a software developer based in Brazil. I work with TypeScript and React, and I’m looking for a remote position on an international team.'],
  ['career-project', 'career', 1, 'Conte sobre um projeto', 'Numa entrevista, perguntaram sobre um projeto do qual você se orgulha.', 'Explique o contexto, sua contribuição e um resultado. Pode usar um exemplo fictício.', 'Our app was slow on older phones. I worked on reducing unnecessary requests, and the main screen started loading much faster.'],
  ['career-story', 'career', 2, 'Conte o que aprendeu com um erro', 'Uma pessoa entrevistadora pediu um exemplo de algo que você faria diferente hoje.', 'Conte a situação, sua ação, o resultado e o aprendizado, sem expor informações confidenciais.', 'I once shipped a change without testing a failure case. It caused duplicate requests. I helped roll it back and added a regression test. Now I check failure scenarios before release.'],
  ['planning-deadline', 'planning', 0, 'Combine um prazo', 'Falta terminar os testes de uma correção. Você estima entregar até sexta-feira.', 'Diga o que falta, proponha um prazo e combine uma atualização.', 'I still need to finish the tests. The fix should be ready by Friday. I’ll send you an update tomorrow.'],
  ['planning-scope', 'planning', 1, 'Negocie o escopo da sprint', 'Entrou uma tarefa urgente, mas a sprint já está cheia.', 'Explique a limitação e proponha uma escolha entre reduzir o escopo ou mudar o prazo.', 'We don’t have enough capacity to finish both tasks this sprint. Could we move the reporting feature to next week and focus on the urgent fix?'],
  ['planning-tradeoff', 'planning', 3, 'Defenda uma decisão técnica', 'O time está comparando uma solução simples de manter com outra mais rápida, porém mais complexa.', 'Explique um benefício, um custo e uma condição que faria você mudar de decisão.', 'I’d start with the simpler solution because it’s easier to maintain. We may sacrifice some performance, but I’d reconsider if measurements show that latency affects the user experience.'],
  ['travel-directions', 'help', 0, 'Peça orientação no escritório', 'Você está visitando o time em outro país e precisa encontrar a sala da reunião.', 'Peça orientação com educação e confirme como chegar à sala.', 'Could you help me find the meeting room, please? Is it on this floor or upstairs?'],
  ['travel-arrival', 'planning', 0, 'Combine sua chegada ao encontro do time', 'Você vai participar de um encontro presencial do time. Seu voo chega na segunda à tarde e você precisa confirmar o horário do dia seguinte.', 'Informe quando chega e pergunte a que horas o encontro começa.', 'My flight arrives on Monday afternoon. What time does the team meeting start on Tuesday?'],
  ['travel-intro', 'career', 0, 'Apresente-se num evento de tecnologia', 'Você conheceu uma pessoa desenvolvedora num evento internacional.', 'Apresente sua função, cite uma tecnologia e faça uma pergunta para continuar a conversa.', 'Hi, I’m a software developer from Brazil. I work with TypeScript. What kind of projects are you working on?'],
]

const COACHING: Record<SkillId, { focus: string; phrase: Mission['phrase']; quiz: Mission['quiz']; review: Mission['review'] }> = {
  standup: { focus: 'Organize a atualização: o que fez, próximo passo e impedimento.', phrase: { en: 'I’m blocked by a failing build.', pt: 'Estou com um impedimento: o build está falhando.' }, quiz: { ask: 'Qual atualização ajuda o time a agir?', options: ['I finished the tests, but I’m waiting for a review.', 'Everything is something.', 'Yesterday tomorrow I work.'], why: 'A primeira frase informa uma entrega e uma dependência concreta.' }, review: { prompt: 'Você terminou a tela, mas falta acesso à API. Explique o impedimento.', answer: 'I finished the screen, but I’m blocked by missing API access.' } },
  help: { focus: 'Diga o que já tentou e faça um pedido específico com educação.', phrase: { en: 'Could you help me understand this error?', pt: 'Você poderia me ajudar a entender este erro?' }, quiz: { ask: 'Qual pedido dá contexto e facilita a ajuda?', options: ['Could you help me? I checked the logs, but this error is still unclear.', 'Fix this now.', 'Help.'], why: 'Contexto e um pedido educado deixam claro onde a outra pessoa pode ajudar.' }, review: { prompt: 'Você não entendeu uma orientação. Peça uma explicação mais simples.', answer: 'Could you explain that in a simpler way, please?' } },
  review: { focus: 'Reconheça o ponto e proponha um próximo passo antes do merge.', phrase: { en: 'Good catch. I’ll add a test before we merge.', pt: 'Boa observação. Vou adicionar um teste antes do merge.' }, quiz: { ask: 'Como responder a um risco apontado no review?', options: ['Good point. I’ll test that case before we merge.', 'No.', 'It works, merge it.'], why: 'Reconhecer o risco e combinar uma ação mantém o review colaborativo.' }, review: { prompt: 'Um colega percebeu que falta validar um campo. Responda e diga o que fará.', answer: 'Good catch. I’ll add validation for that field before we merge.' } },
  incident: { focus: 'Separe fatos, impacto e próximos passos. Não invente a causa.', phrase: { en: 'We’re investigating the issue. I’ll share an update in thirty minutes.', pt: 'Estamos investigando o problema. Compartilho uma atualização em trinta minutos.' }, quiz: { ask: 'Qual mensagem comunica o incidente com clareza?', options: ['Some users can’t log in. We’re checking the logs.', 'Everything broke forever.', 'It is definitely the database, but we haven’t checked.'], why: 'A primeira mensagem descreve um impacto e uma ação, sem tratar uma hipótese como fato.' }, review: { prompt: 'O envio de e-mails está atrasado e a causa ainda é desconhecida. Avise o time.', answer: 'Emails are delayed. We’re investigating the cause and will share an update soon.' } },
  career: { focus: 'Apresente sua experiência com um exemplo e uma contribuição concreta.', phrase: { en: 'I worked on reducing the loading time of our app.', pt: 'Trabalhei na redução do tempo de carregamento do nosso app.' }, quiz: { ask: 'Qual resposta mostra uma contribuição concreta?', options: ['I added tests for the payment flow and helped prevent regressions.', 'I’m very good at everything.', 'My team did many things.'], why: 'Uma ação específica ajuda a pessoa entrevistadora a entender sua experiência.' }, review: { prompt: 'Apresente sua função e uma tecnologia com a qual trabalha. Pode usar dados fictícios.', answer: 'I’m a frontend developer, and I work with React and TypeScript.' } },
  planning: { focus: 'Explique a condição e combine uma ação ou prazo verificável.', phrase: { en: 'It should be ready by Friday. I’ll keep you updated.', pt: 'Deve ficar pronto até sexta. Vou manter você informado.' }, quiz: { ask: 'Qual resposta permite combinar o trabalho?', options: ['I need one more day for testing. Could we deliver it on Friday?', 'Someday.', 'It is done, but I haven’t started.'], why: 'A primeira frase informa o que falta e propõe um prazo para negociar.' }, review: { prompt: 'Você precisa de mais um dia para revisar o código. Peça um novo prazo.', answer: 'I need one more day to review the code. Could we deliver it tomorrow?' } },
}
export const MISSIONS: readonly Mission[] = TASKS.map(([id, skill, minLevel, title, context, task, example]) => ({ id, skill, minLevel, title, context, task, example, ...COACHING[skill], ...(id.startsWith('travel-') ? { purposes: ['travel', 'grow'] as const } : {}) }))
export const missionById = (id: string) => MISSIONS.find(m => m.id === id)
export const LESSON_MISSIONS: Record<string, string> = {
  past: 'daily-login', present: 'daily-api', future: 'planning-deadline', polite: 'help-logs', questions: 'career-intro',
  perfect: 'career-project', brmistakes: 'career-intro', stories: 'career-story', writing: 'career-intro', conditionals: 'planning-scope',
  modals: 'incident-login', passive: 'incident-rollback', phrasal: 'help-pair', tradeoffs: 'planning-tradeoff', hedging: 'review-disagree',
  feedback: 'review-test', connectors: 'incident-handoff', idioms: 'planning-scope', presenting: 'daily-blocker', inversion: 'career-story',
  subjunctive: 'review-disagree', nuance: 'review-name', persuasion: 'planning-tradeoff', register: 'planning-deadline',
}

export const CHAT_SKILLS: Record<string, SkillId> = { standup: 'standup', review: 'review', pipeline: 'help', rollback: 'incident', handoff: 'incident', recruiter: 'career', behavioral: 'career', tech: 'career', incident: 'incident', salary: 'planning', cto: 'planning' }
export function activitySkill(id: string): SkillId | undefined { return missionById(id)?.skill ?? (id.startsWith('chat-') ? CHAT_SKILLS[id.slice(5)] : undefined) }
export function purposeOf(value: unknown): LearningPurpose { return typeof value === 'string' && Object.prototype.hasOwnProperty.call(PURPOSES, value) ? value as LearningPurpose : 'team' }
export function mergePurpose(a: { purpose?: string; purposeUpdatedAt?: number }, b: { purpose?: string; purposeUpdatedAt?: number }) {
  const stamp = (n?: number) => Number.isFinite(n) && (n ?? 0) > 0 ? n! : 0
  const winner = !b.purpose || (a.purpose && stamp(a.purposeUpdatedAt) > stamp(b.purposeUpdatedAt)) ? a : b
  return { purpose: purposeOf(winner.purpose), purposeUpdatedAt: stamp(winner.purposeUpdatedAt) }
}

export type MissionEvidence = { best: number; last: number; attempts: number; updatedAt: number; days: string[]; awardedDay?: string; firstAnswer?: string; lastAnswer?: string }
export type Evidence = Record<string, MissionEvidence>
export function cacheableEvidence(evidence: Evidence = {}): Evidence {
  return Object.fromEntries(Object.entries(evidence).map(([id, value]) => {
    const { firstAnswer: _first, lastAnswer: _last, ...stats } = value
    return [id, stats]
  }))
}
export type DailyMission = { day: string; missionId: string; steps: number }
export const validDay = (day: string) => /^\d{4}-\d{2}-\d{2}$/.test(day) && Number.isFinite(Date.parse(day)) && new Date(day).toISOString().slice(0, 10) === day

export function cleanDailyMission(value?: DailyMission): DailyMission | undefined {
  if (!value || !validDay(value.day) || !missionById(value.missionId) || !Number.isInteger(value.steps) || value.steps < 0 || value.steps > 7) return undefined
  return { day: value.day, missionId: value.missionId, steps: value.steps }
}
export function mergeDailyMission(a?: DailyMission, b?: DailyMission): DailyMission | undefined {
  const x = cleanDailyMission(a), y = cleanDailyMission(b)
  if (!x) return y
  if (!y) return x
  if (x.day !== y.day) return x.day > y.day ? x : y
  if (x.missionId === y.missionId) return { ...x, steps: x.steps | y.steps }
  const count = (n: number) => (n & 1) + ((n >> 1) & 1) + ((n >> 2) & 1)
  return count(x.steps) !== count(y.steps) ? (count(x.steps) > count(y.steps) ? x : y) : x.missionId < y.missionId ? x : y
}

export function skillProgress(evidence: Evidence = {}) {
  return SKILLS.map(skill => {
    const records = Object.entries(evidence).filter(([id]) => activitySkill(id) === skill.id).map(([, record]) => record)
    const successful = records.filter(record => record.best >= 70)
    const days = new Set(successful.flatMap(record => record.days))
    const demonstrated = successful.length >= 2 && days.size >= 2
    const best = records.length ? Math.max(...records.map(record => record.best)) : 0
    return { ...skill, best, attempts: records.reduce((n, record) => n + record.attempts, 0), examples: successful.length, days: days.size, demonstrated, status: demonstrated ? 'Demonstrada' : records.length ? 'Em prática' : 'A praticar' }
  })
}

export function selectMission(level: number, purpose: LearningPurpose, evidence: Evidence, day: string): Mission {
  const summaries = skillProgress(evidence)
  const preference: SkillId[] = purpose === 'job' ? ['career', 'planning'] : purpose === 'travel' ? ['help', 'planning'] : ['standup', 'review', 'incident', 'help']
  const hash = (id: string) => { let n = 2166136261; for (const ch of day + id) n = Math.imul(n ^ ch.charCodeAt(0), 16777619) >>> 0; return n / 2 ** 32 }
  return MISSIONS.filter(m => m.minLevel <= level && (!m.purposes || m.purposes.includes(purpose))).map(m => {
    const record = evidence[m.id], skill = summaries.find(s => s.id === m.skill)!
    const score = (record ? 0 : 8) + (m.purposes?.includes(purpose) ? 4 : 0) + (preference.includes(m.skill) ? 3 : 0) + (skill.demonstrated ? 0 : 2) - (record?.days.includes(day) ? 20 : 0) + hash(m.id)
    return { m, score }
  }).sort((a, b) => b.score - a.score)[0].m
}

export type LearningFeedback = { clarity: number; grammar: number; task: number; goalMet: boolean; praise: string; improvements: string[]; better: string; reviewPrompt: string; reviewAnswer: string; score: number }
export function parseLearningFeedback(text: string): LearningFeedback {
  const raw = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '')
  const o: unknown = JSON.parse(raw)
  if (!o || typeof o !== 'object') throw new Error('Invalid feedback')
  const x = o as Record<string, unknown>
  for (const k of ['clarity', 'grammar', 'task']) if (!Number.isInteger(x[k]) || (x[k] as number) < 0 || (x[k] as number) > 4) throw new Error('Invalid rubric')
  if (typeof x.goalMet !== 'boolean' || !Array.isArray(x.improvements) || x.improvements.length > 2 || x.improvements.some(s => typeof s !== 'string' || s.length > 400)) throw new Error('Invalid feedback')
  for (const k of ['praise', 'better', 'reviewPrompt', 'reviewAnswer']) if (typeof x[k] !== 'string' || !(x[k] as string).trim() || (x[k] as string).length > 1200) throw new Error('Invalid feedback text')
  const clarity = x.clarity as number, grammar = x.grammar as number, task = x.task as number
  const score = Math.min(x.goalMet ? 100 : 59, Math.round((clarity + grammar + task) / 12 * 100))
  return { clarity, grammar, task, goalMet: x.goalMet, praise: x.praise as string, improvements: x.improvements as string[], better: x.better as string, reviewPrompt: x.reviewPrompt as string, reviewAnswer: x.reviewAnswer as string, score }
}

export function nextEvidence(previous: MissionEvidence | undefined, score: number, day: string, now: number): MissionEvidence {
  if (!Number.isInteger(score) || score < 0 || score > 100 || !validDay(day)) throw new Error('Invalid result')
  return { best: Math.max(previous?.best ?? 0, score), last: score, attempts: (previous?.attempts ?? 0) + 1, updatedAt: now, days: [...new Set([...(previous?.days ?? []), ...(score >= 70 ? [day] : [])])].sort().slice(-30), ...(previous?.awardedDay ? { awardedDay: previous.awardedDay } : {}) }
}
export function missionReward(score: number, awardedDay: string | undefined, day: string, gainedToday: number, dailyCap: number): number {
  if (!Number.isInteger(score) || score < 70 || score > 100 || !validDay(day) || awardedDay === day) return 0
  return Math.min(20, Math.max(0, dailyCap - Math.max(0, gainedToday)))
}
export function creditMissionReward(previous: { dayKey?: string; dayXp?: number; goal?: number; goals?: number }, base: number, day: string, room: number) {
  const normalized = (previous.dayKey ?? '').split('-').map((part, index) => index ? part.padStart(2, '0') : part).join('-')
  const before = normalized === day ? previous.dayXp ?? 0 : 0
  const reached = before < (previous.goal ?? 50) && before + base >= (previous.goal ?? 50)
  const bonus = reached ? Math.min(10, Math.max(0, room - base)) : 0
  const xp = base + bonus
  return { xp, dayXp: before + xp, dayKey: day.split('-').map(Number).join('-'), goals: (previous.goals ?? 0) + (reached ? 1 : 0) }
}
export function mergeDailyXp(a: { dayKey?: string; dayXp?: number; goals?: number }, b: { dayKey?: string; dayXp?: number; goals?: number }) {
  const day = (value?: string) => (value ?? '').split('-').map((part, i) => i ? part.padStart(2, '0') : part).join('-')
  const first = day(a.dayKey), second = day(b.dayKey)
  const latest = first >= second ? a : b
  return { dayKey: latest.dayKey ?? '', dayXp: first === second ? Math.max(a.dayXp ?? 0, b.dayXp ?? 0) : latest.dayXp ?? 0, goals: Math.max(a.goals ?? 0, b.goals ?? 0) }
}

export function villageBuildings(evidence: Evidence = {}) {
  const progress = skillProgress(evidence)
  return [
    { id: 'library', title: 'Biblioteca', activity: 'Frases e decisões', target: 'book' },
    { id: 'workshop', title: 'Oficina', activity: 'Ajuda e resolução de problemas', target: 'mission' },
    { id: 'square', title: 'Praça', activity: 'Conversação e apresentações', target: 'chat' },
  ].map(building => ({ ...building, restored: progress.some(s => s.building === building.id && s.demonstrated), practiced: progress.some(s => s.building === building.id && s.attempts > 0) }))
}
