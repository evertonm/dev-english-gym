import { MISSIONS, PURPOSES, SKILLS, cleanDailyMission, missionById, purposeOf, selectMission, skillProgress, villageBuildings } from '../../shared/learning'
import type { DailyMission, Evidence, LearningFeedback, Mission, MissionEvidence } from '../../shared/learning'
import { brasiliaDay } from '../../shared/workout'
import { ic } from './icons'

export type LearningProgress = { xp: number; dayKey?: string; dayXp?: number; goals?: number; purpose?: string; dailyMission?: DailyMission; missionEvidence?: Evidence }
export type ReviewItem = { id: string; wrong: string; better: string; tip: string; reps?: number; practicePrompt?: string; practiceAnswer?: string }
export type AssessedFeedback = LearningFeedback & { xp: number; totalXp: number; dayKey: string; dayXp: number; goals: number; evidence: MissionEvidence }
type AiResponse = { ok: true; text: string } | { ok: false; code: string }
type Deps = {
  root: HTMLElement; progress: () => LearningProgress; level: () => number
  demo?: () => boolean
  patch: (p: Partial<LearningProgress>) => void; authed: () => boolean; allow: (id: string) => boolean
  account?: () => string | null
  open: () => void; close: () => void; complete: (id: string, answer: string, choice: string) => void
  assess: (id: string, text: string, level: number) => Promise<AiResponse>
  reviews: () => ReviewItem[]; review: (id: string, ok: boolean) => void
  addMistake: (wrong: string, better: string, tip: string, prompt?: string, answer?: string) => void
  speak: (text: string) => void; stopSpeech: () => void
  record?: (accept: (text: string) => void) => void
  error: (code: string) => string; track: (name: string, props?: string) => void
}
export const learningEscape = (value: unknown) => String(value).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!)
const esc = learningEscape
const normalize = (text: string) => text.toLowerCase().replace(/[’]/g, "'").replace(/[.!?,]/g, '').trim()

export function feedbackHtml(feedback: AssessedFeedback): string {
  return `<section class="learning-feedback" aria-label="Feedback da prática">
    <p class="learning-eyebrow">${feedback.goalMet ? 'Objetivo comunicado' : 'Vamos praticar mais um pouco'}</p>
    <p class="learning-praise">${esc(feedback.praise)}</p>
    <div class="learning-rubric">${[['Clareza', feedback.clarity], ['Inglês', feedback.grammar], ['Objetivo', feedback.task]].map(([label, value]) => `<span>${label}<b>${value}/4</b></span>`).join('')}</div>
    ${feedback.improvements.length ? '<ul class="learning-tips">' + feedback.improvements.map(tip => '<li>' + esc(tip) + '</li>').join('') + '</ul>' : ''}
    <div class="card"><span class="pt">Uma forma de melhorar sua resposta</span><span class="en" lang="en">${esc(feedback.better)}</span></div>
    ${feedback.xp > 0 ? '<p class="note">+' + feedback.xp + ' XP por esta prática avaliada.</p>' : ''}
    <p class="note">Avaliação desta atividade por IA. Não é uma certificação de nível nem uma análise de pronúncia.</p>
  </section>`
}

type Session = {
  mission: Mission; daily: boolean; day: string; stage: 'review' | 'learn' | 'apply' | 'done'
  reviews: ReviewItem[]; reviewIndex: number; reviewAnswer: string; revealed: boolean
  learning: 'read' | 'quiz' | 'answer'; selected?: number; options: string[]
  answer: string; compared: boolean; feedback?: AssessedFeedback; previousScore?: number
  busy: boolean; error: string
}

export function createJourney(deps: Deps) {
  const $ = <T extends HTMLElement = HTMLElement>(selector: string) => deps.root.querySelector<T>(selector)!
  let session: Session | null = null
  const events = new AbortController()
  let trigger: HTMLElement | null = null
  const day = () => brasiliaDay(Date.now())
  const plan = (): DailyMission => {
    const p = deps.progress(), saved = cleanDailyMission(p.dailyMission)
    if (saved?.day === day()) return saved
    if (deps.demo?.()) return {day: day(),missionId:'daily-login',steps:0}
    return { day: day(), missionId: selectMission(deps.level(), purposeOf(p.purpose), p.missionEvidence ?? {}, day()).id, steps: 0 }
  }
  const mark = (bit: number) => {
    if (!session?.daily) return
    const current = plan()
    if (current.day === session.day && current.missionId === session.mission.id) deps.patch({ dailyMission: { ...current, steps: current.steps | bit } })
  }

  function start(id?: string) {
    const daily = plan(), mission = missionById(id ?? daily.missionId)
    if (!mission || mission.minLevel > deps.level() || !deps.allow(mission.id)) return
    trigger = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const isDaily = mission.id === daily.missionId
    if (isDaily) deps.patch({ dailyMission: daily })
    const steps = isDaily ? daily.steps : 0
    const options = [...mission.quiz.options].sort(() => Math.random() - .5)
    session = { mission, daily: isDaily, day: daily.day, stage: steps === 7 ? 'apply' : !(steps & 1) ? 'review' : !(steps & 2) ? 'learn' : 'apply', reviews: deps.reviews().slice(0, 2), reviewIndex: 0, reviewAnswer: '', revealed: false, learning: 'read', options, answer: '', compared: false, busy: false, error: '' }
    deps.open()
    deps.track('mission_started', mission.id)
    render()
  }

  function render() {
    const s = session
    if (!s) return
    const body = $('#sbody'), footer = $('#fb')
    $('#bar').style.width = ({ review: 12, learn: 38, apply: 70, done: 100 }[s.stage]) + '%'
    footer.className = 'fb'
    const steps = `<ol class="mission-steps" aria-label="Etapas da missão">${[['review', 'Revisar'], ['learn', 'Aprender'], ['apply', 'Usar']].map(([key, label], i) => `<li${s.stage === key ? ' aria-current="step"' : ''}><span>${i + 1}</span>${label}</li>`).join('')}</ol>`
    let html = `<div class="mission-heading"><p class="learning-eyebrow">${s.daily ? 'Missão de hoje' : 'Missão de trabalho'} · cerca de 8 min</p><h2 id="mission-heading" tabindex="-1">${esc(s.mission.title)}</h2>${steps}</div>`
    if (s.stage === 'review') {
      const item = s.reviews[s.reviewIndex]
      const varied = item?.practicePrompt && item.practiceAnswer && (item.reps ?? 0) % 2 === 1
      const prompt = item ? varied ? item.practicePrompt! : 'Reescreva esta mensagem corrigindo o que você aprendeu.' : s.mission.review.prompt
      const answer = item ? varied ? item.practiceAnswer! : item.better : s.mission.review.answer
      html += `<p class="note">${item ? 'Uma dificuldade sua voltou para praticar.' : 'Primeiro, tente lembrar sem consultar um exemplo.'}</p><p class="ask">${esc(prompt)}</p>
        ${item && !varied ? '<div class="card"><span class="pt">Sua mensagem anterior</span><span class="en" lang="en">' + esc(item.wrong) + '</span></div>' : ''}`
      if (!s.revealed) {
        html += `<form id="mission-review-form"><label for="mission-review-answer">Sua resposta em inglês</label><textarea id="mission-review-answer" rows="3" maxlength="1200" lang="en" required>${esc(s.reviewAnswer)}</textarea></form>`
        footer.innerHTML = '<button class="btn" type="submit" form="mission-review-form">Conferir e comparar</button>'
      } else {
        html += `<div class="card"><span class="pt">Sua tentativa</span><span class="en" lang="en">${esc(s.reviewAnswer)}</span></div><div class="card"><span class="pt">Uma resposta possível</span><span class="en" lang="en">${esc(answer)}</span></div><p class="note">${esc(item?.tip || s.mission.focus)} Outras formas corretas de dizer a mesma ideia também valem.</p>`
        footer.innerHTML = '<p class="note">Como foi recuperar essa ideia?</p><div class="row2"><button class="btn alt" data-mission-review="no">Preciso rever</button><button class="btn" data-mission-review="yes">Consegui expressar</button></div>'
      }
    } else if (s.stage === 'learn') {
      html += `<p class="rule">${esc(s.mission.focus)}</p>`
      if (s.learning === 'read') {
        html += `<div class="card"><span class="en" lang="en">${esc(s.mission.phrase.en)}</span><span class="pt">${esc(s.mission.phrase.pt)}</span></div><button class="pill" data-mission-action="listen">${ic('volume')} Ouvir a frase</button><p class="note">${esc(s.mission.context)}</p>`
        footer.innerHTML = '<button class="btn" data-mission-action="quiz">Testar meu entendimento</button>'
      } else {
        html += `<p class="ask">${esc(s.mission.quiz.ask)}</p><div class="opts">${s.options.map((option, i) => `<button class="opt en${s.learning === 'answer' && option === s.mission.quiz.options[0] ? ' ok' : s.learning === 'answer' && i === s.selected ? ' no' : ''}" data-mission-quiz="${i}"${s.learning === 'answer' ? ' disabled' : ''}>${esc(option)}</button>`).join('')}</div>`
        if (s.learning === 'answer') {
          html += `<p class="note" role="status">${esc(s.mission.quiz.why)}</p>`
          footer.innerHTML = '<button class="btn" data-mission-action="apply">Agora vou usar</button>'
        } else footer.innerHTML = '<p class="note">Escolha a mensagem que ajuda a outra pessoa a entender e agir.</p>'
      }
    } else if (s.stage === 'apply') {
      html += `<p class="note">${esc(s.mission.context)}</p><div class="card">${esc(s.mission.task)}</div>`
      if (!s.feedback && !s.compared) {
        html += `<form id="mission-answer-form"><label for="mission-answer">Sua mensagem em inglês</label><textarea id="mission-answer" rows="5" minlength="8" maxlength="1200" lang="en" required${s.busy ? ' disabled' : ''}>${esc(s.answer)}</textarea></form>`
        if (deps.record && !s.busy) html += '<button class="pill" data-mission-action="record">' + ic('microphone') + ' Ditar minha resposta</button>'
        if (s.error) html += `<p class="note" role="alert">${esc(s.error)}</p>`
        footer.innerHTML = `<button class="btn" type="submit" form="mission-answer-form"${s.busy ? ' disabled' : ''}>${s.busy ? 'Preparando seu feedback…' : deps.authed() ? 'Receber feedback da IA' : 'Comparar com um exemplo'}</button>${deps.authed() && !s.busy ? '<button class="linkbtn" data-mission-action="compare">Praticar com exemplo, sem usar IA</button>' : ''}`
      } else {
        html += `<div class="card"><span class="pt">Sua resposta</span><span class="en mission-response" lang="en">${esc(s.answer)}</span></div>`
        if (s.feedback) html += feedbackHtml(s.feedback) + (s.previousScore !== undefined ? `<p class="note">Tentativa anterior: ${s.previousScore}/100 · atual: ${s.feedback.score}/100. A melhor avaliação é preservada.</p>` : '')
        else html += `<div class="card"><span class="pt">Exemplo comentado, sem avaliação automática</span><span class="en" lang="en">${esc(s.mission.example)}</span></div><p class="note">${esc(s.mission.focus)} Compare com sua tentativa. Esta prática não comprova domínio da habilidade.</p>`
        footer.innerHTML = '<button class="btn" data-mission-action="finish">Concluir missão</button><button class="btn alt" data-mission-action="retry">Melhorar minha resposta</button>'
      }
    } else {
      html += `<div class="end"><p class="big">Missão praticada!</p><p>${esc(SKILLS.find(skill => skill.id === s.mission.skill)!.canDo)}</p><p class="note">${s.feedback ? 'Seu feedback foi registrado. Pratique também em outro contexto e em outro dia para demonstrar a habilidade.' : 'Você praticou com um exemplo. Quando quiser, use o feedback da IA para registrar uma avaliação.'}</p></div>`
      footer.innerHTML = '<button class="btn" data-mission-action="close">Voltar ao tabuleiro</button>'
    }
    body.innerHTML = html
    body.scrollTop = 0
    $('#mission-heading').focus({ preventScroll: true })
  }

  async function assess() {
    const s = session
    if (!s || s.busy) return
    const input = $<HTMLTextAreaElement>('#mission-answer')
    if (!input.reportValidity() || input.value.trim().length < 8) return
    s.answer = input.value.trim()
    if (!deps.authed()) { s.compared = true; render(); return }
    s.busy = true; s.error = ''; deps.stopSpeech(); render()
    const account = deps.account?.()
    try {
      const response = await deps.assess(s.mission.id, s.answer, deps.level())
      if (session !== s) return
      if (account && deps.account?.() !== account) { deps.close(); return }
      if (!response.ok) s.error = deps.error(response.code)
      else {
        const feedback = JSON.parse(response.text) as AssessedFeedback
        s.feedback = feedback
        const p = deps.progress()
        deps.patch({ xp: Math.max(p.xp, feedback.totalXp), dayKey: feedback.dayKey, dayXp: feedback.dayXp, goals: feedback.goals, missionEvidence: { ...p.missionEvidence, [s.mission.id]: feedback.evidence } })
        if (normalize(s.answer) !== normalize(feedback.better)) deps.addMistake(s.answer, feedback.better, feedback.improvements[0] || s.mission.focus, feedback.reviewPrompt, feedback.reviewAnswer)
      }
    } catch { if (session === s) s.error = deps.error('ERROR') }
    if (session === s) { s.busy = false; render() }
  }

  function click(button: HTMLElement) {
    const s = session
    if (!s) return
    const action = button.dataset.missionAction
    if (button.id === 'quit' || action === 'close') { deps.close(); return }
    // Preserve the browser's native form submit. Re-rendering on an unrelated click
    // would remove the submit button before the form's submit event can fire.
    if (!action && button.dataset.missionReview === undefined && button.dataset.missionQuiz === undefined) return
    if (s.busy) return
    if (button.dataset.missionReview && s.stage === 'review' && s.revealed) {
      const item = s.reviews[s.reviewIndex]
      if (item) deps.review(item.id, button.dataset.missionReview === 'yes')
      s.reviewIndex++; s.revealed = false; s.reviewAnswer = ''
      if (s.reviewIndex >= Math.max(1, s.reviews.length)) { mark(1); s.stage = 'learn' }
    }
    if (action === 'listen') { deps.speak(s.mission.phrase.en); return }
    if (action === 'quiz' && s.stage === 'learn') { deps.stopSpeech(); s.learning = 'quiz' }
    if (button.dataset.missionQuiz !== undefined && s.stage === 'learn' && s.learning === 'quiz') { s.selected = Number(button.dataset.missionQuiz); s.learning = 'answer' }
    if (action === 'apply' && s.stage === 'learn' && s.learning === 'answer') { mark(2); s.stage = 'apply' }
    if (action === 'record' && deps.record) {
      deps.record(text => { if (session !== s || s.busy) return; const input = $<HTMLTextAreaElement>('#mission-answer'); if (input) { input.value = (input.value + ' ' + text).trim().slice(0, 1200); s.answer = input.value } })
      return
    }
    if (action === 'compare' && s.stage === 'apply') {
      const input = $<HTMLTextAreaElement>('#mission-answer')
      if (!input.reportValidity() || input.value.trim().length < 8) return
      s.answer = input.value.trim(); s.compared = true
    }
    if (action === 'retry') { s.previousScore = s.feedback?.score ?? s.previousScore; s.feedback = undefined; s.compared = false; s.error = '' }
    if (action === 'finish' && s.stage === 'apply' && (s.feedback || s.compared)) {
      mark(4); deps.complete(s.mission.id, s.answer, s.options[s.selected ?? -1] ?? ''); s.stage = 'done'; deps.track('mission_completed', s.mission.id)
    }
    deps.stopSpeech()
    render()
  }

  deps.root.addEventListener('submit', event => {
    if (!session) return
    const form = event.target as HTMLFormElement
    if (form.id === 'mission-review-form') {
      event.preventDefault()
      const input = $<HTMLTextAreaElement>('#mission-review-answer')
      if (!input.value.trim()) { input.focus(); return }
      session.reviewAnswer = input.value.trim(); session.revealed = true; render()
    }
    if (form.id === 'mission-answer-form') { event.preventDefault(); void assess() }
  }, { signal: events.signal })
  deps.root.addEventListener('keydown', event => { if (session && event.key === 'Escape') { event.preventDefault(); deps.close() } }, { signal: events.signal })

  return {
    get active() { return session !== null }, start, click,
    stop() { session = null; deps.stopSpeech() },
    restoreFocus() { if (trigger?.isConnected) trigger.focus({ preventScroll: true }); else deps.root.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]')?.focus() },
    destroy() { session = null; events.abort() },
    todayHtml() {
      const daily = plan(), mission = missionById(daily.missionId)!
      const complete = daily.steps === 7, started = daily.steps > 0
      return `<section class="today-practice mission-today" aria-labelledby="today-practice-title"><span class="learning-eyebrow">${complete ? 'Missão de hoje concluída' : 'Missão de hoje'} · cerca de 8 min</span><h2 id="today-practice-title">${esc(mission.title)}</h2><p>${esc(mission.context)}</p><ol class="daily-checklist">${[['Revisar', 1], ['Aprender', 2], ['Usar no trabalho', 4]].map(([title, bit], i) => `<li class="${daily.steps & Number(bit) ? 'checked' : ''}"><span class="daily-step-dot" aria-hidden="true">${daily.steps & Number(bit) ? '✓' : i + 1}</span>${title}</li>`).join('')}</ol><button class="btn" data-journey-start="${mission.id}">${complete ? 'Praticar de novo' : started ? 'Continuar missão' : 'Começar missão'} ${ic('arrow-right')}</button><p class="today-allowance">${esc(PURPOSES[purposeOf(deps.progress().purpose)])}. Revisão e exemplos disponíveis mesmo sem IA.</p></section>`
    },
    catalogHtml() {
      const p = deps.progress()
      return `<details class="mission-catalog"><summary>Explorar missões de trabalho</summary><div class="mission-catalog-grid">${SKILLS.map(skill => {
        const choices = MISSIONS.filter(m => m.skill === skill.id && m.minLevel <= deps.level())
        const mission = choices.find(m => !p.missionEvidence?.[m.id]) ?? choices[0]
        return `<button class="mission-choice" data-journey-start="${mission.id}"><strong>${esc(skill.title)}</strong><span>${esc(mission.title)}</span><small>Revisão, exemplo e sua resposta</small></button>`
      }).join('')}</div></details>`
    },
    skillsHtml() {
      const evidence = deps.progress().missionEvidence ?? {}
      const skills = skillProgress(evidence)
      const examples = Object.entries(evidence).filter(([id, record]) => missionById(id) && record.attempts > 1 && record.firstAnswer && record.lastAnswer).sort(([, a], [, b]) => b.updatedAt - a.updatedAt).slice(0, 3)
      const comparisons = examples.length ? '<details class="learning-examples"><summary>Comparar minhas tentativas de escrita</summary>' + examples.map(([id, record]) => '<article><h3>' + esc(missionById(id)!.title) + '</h3><div class="card"><span class="pt">Primeira tentativa</span><p class="en mission-response" lang="en">' + esc(record.firstAnswer) + '</p></div><div class="card"><span class="pt">Minha tentativa mais recente</span><p class="en mission-response" lang="en">' + esc(record.lastAnswer) + '</p></div></article>').join('') + '</details>' : ''
      return `<section class="learning-skills" aria-labelledby="learning-skills-title"><h2 id="learning-skills-title">Meu inglês na prática</h2><p class="note">Uma habilidade é demonstrada com pelo menos 70/100 em duas atividades diferentes, em dias diferentes. XP e sorte no dado não contam como evidência.</p><div class="learning-skills-grid">${skills.map(skill => `<article class="learning-skill${skill.demonstrated ? ' demonstrated' : ''}"><span class="learning-eyebrow">${esc(skill.status)}</span><h3>${esc(skill.title)}</h3><p>${esc(skill.demonstrated ? skill.canDo : 'Objetivo: ' + skill.canDo.replace(/^Consigo /, ''))}</p><small>${skill.attempts ? skill.attempts + ' avaliações · melhor resultado ' + skill.best + '/100' : 'Faça uma missão ou conclua uma conversa com feedback.'}</small><button class="linkbtn" data-journey-start="${MISSIONS.find(m => m.skill === skill.id)!.id}">Praticar habilidade</button></article>`).join('')}</div>${comparisons}</section>`
    },
    purposeHtml() { return `<section class="learning-purpose"><label for="learning-purpose">Meu objetivo de inglês</label><select id="learning-purpose">${Object.entries(PURPOSES).map(([key, title]) => `<option value="${key}"${key === purposeOf(deps.progress().purpose) ? ' selected' : ''}>${title}</option>`).join('')}</select><p class="note">Seu objetivo orienta as próximas missões diárias. A missão já iniciada é preservada.</p></section>` },
    buildings: () => villageBuildings(deps.progress().missionEvidence),
  }
}
