export type JourneyQuestion = { prompt: string; options: string[]; correct: number; explanation: string }
export type JourneyWeek = { title: string; goal: string; example: string; target: 'help' | 'chat' | 'rehearsal' | 'interview' | 'tools'; questions: JourneyQuestion[] }
export type JourneyResult = { answers: number[]; correct: number; total: number; day: string }
export type Challenge90 = { version: number; startedOn: string; practiceDays: string[]; results: Record<string, JourneyResult> }
export const JOURNEY_LENGTH = 90
export const WEEKLY_PRACTICE_GOAL = 5
const DAY = 86_400_000
// All milestone eligibility uses the server's Brasília calendar, not the browser clock.
export function journeyDay(now = Date.now()) { return new Date(now - 3 * 3_600_000).toISOString().slice(0, 10) }
export function offsetDay(start: string, date: string) { return Math.floor((Date.parse(date + 'T00:00:00Z') - Date.parse(start + 'T00:00:00Z')) / DAY) }
export function addDays(start: string, amount: number) { return new Date(Date.parse(start + 'T00:00:00Z') + amount * DAY).toISOString().slice(0,10) }
export function newChallenge(today: string): Challenge90 { return { version: 1, startedOn: today, practiceDays: [], results: {} } }
export function markPractice(state: Challenge90, today: string): Challenge90 {
  const index = offsetDay(state.startedOn, today)
  if (!Number.isInteger(index) || index < 0 || index >= JOURNEY_LENGTH || state.practiceDays.includes(today)) return state
  return { ...state, practiceDays: [...state.practiceDays, today].sort() }
}
export function journeyWeek(state: Challenge90, today: string) {
  return Math.max(1, Math.min(13, Math.floor(offsetDay(state.startedOn, today) / 7) + 1))
}
export function journeyStats(state: Challenge90, today: string) {
  const elapsed = Math.max(0, Math.min(JOURNEY_LENGTH, offsetDay(state.startedOn, today) + 1))
  const weeks = Array.from({ length: 13 }, (_, i) => {
    const first = i * 7, last = Math.min(first + 7, JOURNEY_LENGTH)
    const days = state.practiceDays.filter(d => { const idx = offsetDay(state.startedOn, d); return idx >= first && idx < last }).length
    const result = state.results['week-' + (i + 1)]
    return { number: i + 1, first: first + 1, last, days, result, done: days >= WEEKLY_PRACTICE_GOAL && !!result }
  })
  return { elapsed, week: journeyWeek(state, today), days: state.practiceDays.length, weeks, goals: weeks.filter(w => w.done).length, checkpoints: weeks.filter(w => w.result).length }
}
const q = (prompt: string, correctAnswer: string, distractor1: string, distractor2: string, explanation: string, position: number): JourneyQuestion => {
  const options = [distractor1, distractor2]
  options.splice(position, 0, correctAnswer)
  return { prompt, options, correct: position, explanation }
}
export const JOURNEY_WEEKS: JourneyWeek[] = [
  { title:'Apresente-se como dev', goal:'Fale de sua função, stack e experiência em 3 frases.', example:'I work as a frontend developer. I build accessible interfaces.', target:'help', questions:[
    q('Você quer dizer que trabalha como dev backend.','I work as a backend developer.','I work how backend developer.','I am work backend developer.','Use work as + função.',1),
    q('Diga que usa React atualmente.','I use React in my current role.','I using React now in my role.','I am use React currently.','Presente simples para rotina profissional.',2),
    q('Como perguntar sobre a função de um colega?','What do you work on?','What you work in?','How job you?','What do you work on? pergunta sobre o que a pessoa desenvolve.',0),
  ]},
  { title:'Sua primeira daily', goal:'Conte o que fez ontem, fará hoje e seus bloqueios.', example:'Yesterday I fixed the bug. Today I’ll write tests.', target:'chat', questions:[
    q('Você terminou o ticket ontem.','I finished the ticket yesterday.','I finish the ticket yesterday.','I have finish yesterday the ticket.','Use passado simples para um evento concluído.',2),
    q('Comunique o plano para hoje.','Today I’ll review the pull request.','Today I reviewed yesterday.','Today I review will the PR.','Will + verbo indica plano futuro.',0),
    q('Precisa informar que não há impedimentos.','No blockers on my side.','I am without blocks sides.','No blocking in my head.','No blockers é comum em dailies.',1),
  ]},
  { title:'Pedir ajuda e esclarecer', goal:'Peça ajuda e faça perguntas objetivas sem travar.', example:'Could you help me reproduce the issue?', target:'chat', questions:[
    q('Peça ajuda com um erro de build.','Could you help me with this build error?','You help me this build?','Could you to help the build?','Could you + verbo é um pedido educado.',1),
    q('Não entendeu o requisito. Peça esclarecimento.','Could you clarify what you mean?','Could you explain I mean?','Can you clarity this?','Clarify é verbo: esclarecer.',0),
    q('Confirme se entendeu corretamente.','So, we need to fix the API first, right?','We need API yesterday, yes?','So we first needs the fix?','Reformule e confirme com right?.',2),
  ]},
  { title:'Bugs e incidentes', goal:'Explique problema, impacto e o próximo passo.', example:'The request fails when the token expires.', target:'rehearsal', questions:[
    q('Descreva um erro que acontece sempre ao clicar.','The app crashes when I click Save.','The app crash when I will clicked Save.','The app crashed tomorrow.','Use presente simples para um erro reproduzível.',0),
    q('Diga que está investigando logs.','I’m checking the logs.','I check logs yesterday now.','I have checking the logs.','Present continuous para ação em andamento.',2),
    q('Avise que vai dar notícias quando souber mais.','I’ll keep you posted.','I’ll post you keeping.','I keep posted you yesterday.','Keep you posted = manter alguém informado.',1),
  ]},
  { title:'Code review e PR', goal:'Comente código de forma clara, específica e respeitosa.', example:'Could we add a test for this edge case?', target:'chat', questions:[
    q('Sugira um teste adicional de forma educada.','Could we add a test for this edge case?','You must testing this case.','We can to add a testing?','Could we introduz sugestão colaborativa.',2),
    q('Responda que já corrigiu o PR.','I’ve pushed an update.','I have push an update.','I did pushed an update.','I’ve pushed indica mudança recente relevante.',0),
    q('Peça contexto para entender uma decisão.','What’s the reason behind this change?','What the reason change behind?','Why you did changed it?','Pergunta aberta e neutra.',1),
  ]},
  { title:'Escrita assíncrona', goal:'Escreva updates com contexto, impacto e próximo passo.', example:'The fix is ready for review. I’ll deploy it after approval.', target:'tools', questions:[
    q('Informe que o fix aguarda revisão.','The fix is ready for review.','The fix ready to reviewed.','The fix is reviewed ready.','Ready for + substantivo.',1),
    q('Avise que o deploy foi adiado por um bug.','We postponed the deployment because of a bug.','We postponed the deployment why a bug.','We postpone yesterday because bug is.','Because of + substantivo expressa causa.',2),
    q('Peça retorno até sexta educadamente.','Could you get back to me by Friday?','Could you return me until Friday?','You back me Friday?','Get back to me = responder; by indica prazo.',0),
  ]},
  { title:'Reuniões e alinhamento', goal:'Abra, participe e resuma decisões de uma reunião.', example:'To sum up, we’ll ship the fix first.', target:'rehearsal', questions:[
    q('Convide uma pessoa a comentar.','What do you think about this approach?','What you think this?','How do you think about approach this?','What do you think about... solicita opinião.',0),
    q('Interrompa educadamente para fazer pergunta.','Sorry to interrupt, may I ask a question?','Stop you, I ask now.','Excuse I interrupted will ask.','Sorry to interrupt + pedido.',2),
    q('Resuma a decisão.','To sum up, we’ll ship the fix first.','For summarize, first fix shipping.','In total we shipped tomorrow.','To sum up introduz um resumo.',1),
  ]},
  { title:'Discordar e negociar', goal:'Defenda uma proposta e reconheça alternativas.', example:'I see your point, but I’m concerned about performance.', target:'rehearsal', questions:[
    q('Discorde sem atacar o colega.','I see your point, but I’m concerned about performance.','You are wrong, this is stupid.','I disagree you no performance.','Reconheça a opinião e descreva a preocupação concreta.',2),
    q('Sugira começar por uma opção simples.','What if we start with the simpler option?','What if we started to will option?','How if we starts simple?','What if + alternativa abre debate.',1),
    q('Diga que está aberto à sugestão.','I’m open to other suggestions.','I open other suggestion to.','I am opened for suggests.','Open to + substantivo.',0),
  ]},
  { title:'Conte a história de um projeto', goal:'Apresente contexto, ação e resultado com exemplos reais.', example:'I improved the loading time by reducing unnecessary requests.', target:'interview', questions:[
    q('Explique uma responsabilidade no passado.','I was responsible for the migration.','I was responsible to the migrate.','I responsible for migrate yesterday.','Responsible for + substantivo ou gerúndio.',1),
    q('Mostre como melhorou algo, sem inventar métricas.','I reduced unnecessary requests and made the page faster.','I reduce requests and made fast yesterday now.','I made more faster the request.','Use verbos no passado para descrever ações e impacto.',0),
    q('Introduza um exemplo concreto.','Let me give you an example.','Let I give you example.','Let me to give an example.','Let me + verbo.',2),
  ]},
  { title:'Entrevista de recrutamento', goal:'Explique experiência, motivação e expectativas.', example:'I’m looking for a role where I can grow technically.', target:'interview', questions:[
    q('Diga que trabalha com Java há três anos e continua.','I’ve worked with Java for three years.','I work Java since three years.','I have work with Java three years.','Present perfect + for para duração contínua.',0),
    q('Explique por que busca a vaga.','I’m looking for a role where I can grow.','I looking a role to grows.','I am search for role growing.','Looking for a role = procurando uma vaga.',2),
    q('Pergunte sobre o processo seletivo.','What are the next steps in the process?','What is the nexts steps process?','What the process next step are?','What are + sujeito plural.',1),
  ]},
  { title:'Entrevista técnica', goal:'Pense em voz alta, esclareça requisitos e justifique escolhas.', example:'I’d choose a queue because it decouples the services.', target:'interview', questions:[
    q('Peça esclarecimento de requisitos.','Could you clarify the expected input?','Could you what input expected?','Clarify to me what expecting input?','A pergunta pede informação concreta antes de decidir.',2),
    q('Justifique o uso de cache.','I’d use a cache to reduce latency.','I would using cache for reduce latency.','I will use cache to reduced latency.','Would + verbo e to + verbo para finalidade.',1),
    q('Explique que existem desvantagens.','There are trade-offs to consider.','There is trade-offs to considering.','There have trade-offs considered.','There are para plural; trade-offs são compensações.',0),
  ]},
  { title:'Entrevista comportamental', goal:'Conte uma situação real, sua ação e o resultado (STAR).', example:'The team disagreed, so I proposed a small experiment.', target:'interview', questions:[
    q('Descreva um conflito resolvido no time.','We disagreed, so I organized a discussion.','We disagree yesterday so I organize discussion.','We was disagreed and made discuss.','Use passado e so para conectar causa e ação.',1),
    q('Diga o que aprendeu com uma falha.','I learned to ask for feedback earlier.','I learned ask feedback early more.','I did learned to ask for earlier.','Learned to + verbo.',2),
    q('Assuma sua responsabilidade.','I took responsibility for the mistake.','I made responsibility the mistake.','I took responsible about mistake.','Take responsibility for é expressão natural.',0),
  ]},
  { title:'Sua semana de simulação', goal:'Faça uma daily, uma revisão e uma entrevista completa; revise seus pontos fracos.', example:'Here’s what I learned, and here’s what I’ll improve next.', target:'interview', questions:[
    q('Indique um plano de melhoria para o futuro.','I’ll focus on explaining decisions more clearly.','I will focus explain decisions clear more.','I focus on explained tomorrow.','Focus on + gerúndio.',2),
    q('Peça feedback após a entrevista.','Could you share feedback on my answers?','Could you give feedback in I answer?','You share me feedback answer?','Feedback on + assunto.',0),
    q('Feche a conversa agradecendo.','Thanks for your time. I enjoyed our conversation.','Thanks your time I enjoy yesterday.','Thank for time your conversation.','Agradecimento e passado simples após a conversa.',1),
  ]},
]
const baseline = [
  q('Diga que trabalha como dev mobile.','I work as a mobile developer.','I am work mobile developer.','I work like mobile developer.','Use work as + função.',1),
  q('Conte na daily que corrigiu um bug ontem.','I fixed a bug yesterday.','I fix a bug yesterday.','I have fix a bug yesterday.','Passado simples para um evento concluído.',0),
  q('Peça ajuda com um teste que falhou.','Could you help me with this failing test?','Could you to help test failing?','You can help me this fail test?','Could you + verbo para pedido.',2),
  q('Em um PR, sugira melhorar o nome da variável.','Could we rename this variable for clarity?','You must naming this variable.','This variable rename we can to?','Sugestão educada com could we.',1),
  q('Explique que o atraso aconteceu por um erro.','We were delayed because of an error.','We delay yesterday because an error.','We were delay why error.','Because of + substantivo.',0),
  q('Na entrevista, diga que usa Python há dois anos e continua.','I’ve worked with Python for two years.','I work Python since two years.','I have work Python during two years.','Present perfect + for para experiência contínua.',2),
]
const final = [
  q('Diga que trabalha como dev full stack.','I work as a full-stack developer.','I work how full-stack developer.','I am work full-stack developer.','Use work as + função.',0),
  q('Conte na daily que escreveu testes ontem.','I wrote tests yesterday.','I write tests yesterday.','I have wrote tests yesterday.','Use passado simples; wrote é o passado de write.',2),
  q('Peça ajuda para reproduzir um erro de login.','Could you help me reproduce the login issue?','Could you to help reproduce the login?','You help me reproduced login?','Could you + verbo para pedido.',1),
  q('No PR, sugira simplificar uma função.','Could we simplify this function?','We can to simplify this function?','You must simplifying this function.','Could we + verbo para sugestão.',0),
  q('Explique que o release atrasou por causa de um incidente.','The release was delayed because of an incident.','The release delay why incident.','The release was delay because an incident.','Because of + substantivo.',2),
  q('Diga que trabalha com TypeScript há quatro anos e continua.','I’ve worked with TypeScript for four years.','I work with TypeScript since four years.','I have work TypeScript four years.','Present perfect + for para experiência contínua.',1),
]
export function assessmentQuestions(id: string): JourneyQuestion[] | undefined {
  if (id === 'baseline') return baseline
  if (id === 'final') return final
  if (!/^week-(?:[1-9]|1[0-3])$/.test(id)) return undefined
  return JOURNEY_WEEKS[Number(id.slice(5)) - 1]?.questions
}
export function assessmentOpen(state: Challenge90, id: string, today: string) {
  if (!assessmentQuestions(id) || offsetDay(state.startedOn,today) < 0 || Object.prototype.hasOwnProperty.call(state.results,id)) return false
  if (id === 'baseline') return true
  if (!state.results.baseline) return false
  if (id === 'final') return offsetDay(state.startedOn,today) >= JOURNEY_LENGTH - 1
  return Number(id.slice(5)) <= journeyWeek(state,today)
}
export function gradeAssessment(id: string, answers: number[], today: string): JourneyResult | null {
  const questions = assessmentQuestions(id)
  if (!questions || answers.length !== questions.length || answers.some((a,i) => !Number.isInteger(a) || a < 0 || a >= questions[i].options.length)) return null
  return { answers: [...answers], correct: questions.filter((q,i)=>q.correct===answers[i]).length, total: questions.length, day: today }
}
