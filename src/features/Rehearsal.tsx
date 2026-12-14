import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useAction, useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { CONVERSATION_SCENARIOS } from '../../shared/conversation'
import { parseIntentHelp, parsePreparation, REHEARSAL_LIMITS, validRehearsal } from '../../shared/rehearsal'
import type { ConversationFeedback, IntentHelp, PracticeMessage, Preparation, RehearsalContext, ReviewPhrase } from '../../shared/rehearsal'
import { FullPanel, NeedLogin, aiError, parseJson, playVoice, stopVoice, unlockInterviewVoice } from './common'
import { canRecordReply, coachMuted, createReplyRecorder, setCoachMuted, type ReplyPhase } from '../gym/spoken-reply'
import type { AiResult } from '../gym/engine'
import { Icon } from './Icon'

type Request = { scenario: string; level: number; rehearsal: RehearsalContext; history: PracticeMessage[] }
export type RehearsalServices = {
  prepare: (args: { scenario: string; level: number } & RehearsalContext) => Promise<AiResult>
  turn: (args: Request) => Promise<AiResult>
  help: (args: Request & { intention: string }) => Promise<AiResult>
  feedback: (args: Request) => Promise<AiResult>
  savePhrase: (args: ReviewPhrase) => Promise<{ ok: boolean; code?: string }>
  transcribe: (args: { audio: ArrayBuffer; mime: string }) => Promise<{ ok: boolean; text?: string; code?: string }>
  tts?: (args: { text: string; lang: 'en' | 'pt' }) => Promise<{ ok: boolean; url?: string }>
}
type Line = PracticeMessage & { pt?: string; hint?: string; better?: string; tip?: string; translated?: boolean; suggested?: boolean }
type AiLine = { reply: string; pt?: string; hint?: string; better?: string; tip?: string }
type Props = { authed: boolean; onClose: () => void; onLogin: () => void }

export function RehearsalPanel(props: Props) {
  const prepare = useAction(api.ai.prepareRehearsal)
  const turn = useAction(api.ai.chat)
  const help = useAction(api.ai.formulate)
  const feedback = useAction(api.ai.conversationFeedback)
  const savePhrase = useMutation(api.mistakes.savePhrase)
  const transcribe = useAction(api.ai.transcribe)
  const tts = useAction(api.tts.speak)
  const quota = useQuery(api.ai.quota, props.authed ? {} : 'skip')
  return <RehearsalView {...props} services={{ prepare, turn, help, feedback, savePhrase, transcribe, tts }} remaining={quota?.ok && !quota.admin ? Math.max(0, quota.limit - quota.used) : undefined} />
}

export function RehearsalView({ authed, onClose, onLogin, services, remaining }: Props & { services: RehearsalServices; remaining?: number }) {
  const [scenario, setScenario] = useState('standup')
  const [level, setLevel] = useState('1')
  const [context, setContext] = useState('')
  const [objective, setObjective] = useState('')
  const [preparation, setPreparation] = useState<Preparation | null>(null)
  const [started, setStarted] = useState(false)
  const [lines, setLines] = useState<Line[]>([])
  const [text, setText] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [helpOpen, setHelpOpen] = useState(false)
  const [intention, setIntention] = useState('')
  const [help, setHelp] = useState<IntentHelp | null>(null)
  const [report, setReport] = useState<ConversationFeedback | null>(null)
  const [saved, setSaved] = useState(false)
  const [muted, setMuted] = useState(coachMuted)
  const [typing, setTyping] = useState(false)
  const [phase, setPhase] = useState<ReplyPhase>('ready')
  const serviceRef = useRef(services)
  serviceRef.current = services
  const active = useRef(false)
  const pending = useRef(false)
  const recorder = useRef<ReturnType<typeof createReplyRecorder> | null>(null)
  const end = useRef<HTMLDivElement>(null)
  const draft = useRef<HTMLTextAreaElement>(null)
  const mutedRef = useRef(muted)

  useEffect(() => {
    active.current = authed
    if (!authed) return
    const recording = createReplyRecorder(
      (audio, mime) => serviceRef.current.transcribe({ audio, mime }), setPhase,
      transcript => { setText(transcript.slice(0, 600)); setTyping(true) },
      message => { setError(message); setTyping(true) },
    )
    recorder.current = recording
    const pause = () => { if (document.hidden) { recording.cancel(); stopVoice(); setPhase('ready') } }
    document.addEventListener('visibilitychange', pause)
    return () => { active.current = false; recording.cancel(); stopVoice(); document.removeEventListener('visibilitychange', pause) }
  }, [authed])
  useEffect(() => { end.current?.scrollIntoView({ block: 'nearest' }) }, [lines.length, report])

  function begin(kind: string) {
    if (!active.current || pending.current) return false
    pending.current = true; setBusy(kind); setError(''); return true
  }
  function finishRequest() { pending.current = false; if (active.current) setBusy('') }
  function speak(text: string, manual = false) {
    if ((!manual && mutedRef.current) || document.hidden) return
    unlockInterviewVoice(); setPhase('speaking')
    playVoice(serviceRef.current.tts ?? null, text, () => { if (active.current) setPhase('ready') })
  }
  function stopSpeaking() { stopVoice(); setPhase('ready') }
  function toggleVoice() {
    const next = !mutedRef.current
    mutedRef.current = next; setMuted(next); setCoachMuted(next)
    if (next) stopSpeaking()
  }
  function request(): Request { return { scenario, level: +level, rehearsal: { context, objective }, history: lines.map(({ role, content }) => ({ role, content })) } }

  async function prepare(event: FormEvent) {
    event.preventDefault()
    if (!validRehearsal({ context, objective }) || !begin('prepare')) return
    try {
      const result = await serviceRef.current.prepare({ scenario, level: +level, context: context.trim(), objective: objective.trim() })
      if (!active.current) return
      if (!result.ok) setError(aiError(result.code))
      else setPreparation(parsePreparation(result.text))
    } catch { if (active.current) setError(aiError('ERROR')) }
    finally { finishRequest() }
  }
  function start() {
    if (!preparation || pending.current) return
    setStarted(true); setLines([{ role: 'assistant', content: preparation.opening.reply, ...preparation.opening }]); setReport(null); setSaved(false); setError('')
    speak(preparation.opening.reply)
  }
  async function send(event: FormEvent) {
    event.preventDefault()
    const answer = text.trim()
    if (!answer || report || phase !== 'ready' || lines.length >= REHEARSAL_LIMITS.turns || !begin('turn')) return
    const next = [...request().history, { role: 'user' as const, content: answer }]
    try {
      const result = await serviceRef.current.turn({ ...request(), history: next })
      if (!active.current) return
      if (!result.ok) { setError(aiError(result.code)); return }
      const reply = parseJson<AiLine>(result.text)
      if (!reply?.reply) throw new Error('Invalid turn')
      setLines(old => [...old, { role: 'user', content: answer, better: reply.better, tip: reply.tip }, { role: 'assistant', content: reply.reply, pt: reply.pt, hint: reply.hint }])
      setText(''); setTyping(false); setHelp(null); setIntention(''); setHelpOpen(false)
      speak(reply.reply)
    } catch { if (active.current) setError(aiError('ERROR')) }
    finally { finishRequest() }
  }
  async function formulate(event: FormEvent) {
    event.preventDefault()
    if (intention.trim().length < 3 || !begin('help')) return
    stopSpeaking()
    try {
      const result = await serviceRef.current.help({ ...request(), intention: intention.trim() })
      if (!active.current) return
      if (!result.ok) setError(aiError(result.code))
      else setHelp(parseIntentHelp(result.text))
    } catch { if (active.current) setError(aiError('ERROR')) }
    finally { finishRequest() }
  }
  async function conclude() {
    if (text.trim()) { setError('Envie ou apague seu rascunho antes de concluir o ensaio.'); return }
    if (answers < 2 || !begin('feedback')) return
    recorder.current?.cancel(); stopSpeaking()
    try {
      const result = await serviceRef.current.feedback(request())
      if (!active.current) return
      if (!result.ok) setError(aiError(result.code))
      else {
        const feedback = parseJson<ConversationFeedback>(result.text)
        if (!feedback?.praise || !Array.isArray(feedback.improvements)) throw new Error('Invalid feedback')
        setReport(feedback); setHelpOpen(false)
      }
    } catch { if (active.current) setError(aiError('ERROR')) }
    finally { finishRequest() }
  }
  async function save() {
    if (!report?.review || saved || !begin('save')) return
    try {
      const result = await serviceRef.current.savePhrase(report.review)
      if (!active.current) return
      if (result.ok) setSaved(true)
      else setError(result.code === 'LIMIT' ? 'Sua fila de revisão está cheia. Conclua algumas revisões e tente novamente.' : 'Não consegui guardar a frase. Tente novamente.')
    } catch { if (active.current) setError('Não consegui guardar a frase. Tente novamente.') }
    finally { finishRequest() }
  }
  function reset() {
    recorder.current?.cancel(); stopSpeaking(); setStarted(false); setPreparation(null); setLines([]); setText(''); setReport(null); setSaved(false); setHelp(null); setHelpOpen(false); setIntention(''); setError(''); setTyping(false)
  }
  const answers = lines.filter(line => line.role === 'user').length
  const canRecord = canRecordReply()
  const recording = phase === 'recording'
  const canReply = !busy && phase === 'ready'
  const quota = remaining === undefined ? null : <p className="note">{remaining} mensagens de IA disponíveis hoje.</p>
  const notice = error ? <p className="practice-error" role="alert">{error}</p> : null
  const voiceToggle = <button className="pill" type="button" onClick={toggleVoice}>{muted ? 'Ativar voz da IA' : 'Silenciar voz da IA'}</button>

  if (!authed) return <FullPanel title="Ensaie sua próxima reunião" onClose={onClose}><NeedLogin onLogin={onLogin} text="Descreva uma situação do seu trabalho, prepare frases úteis e ensaie a conversa por texto ou voz. Entre para usar sua cota gratuita de IA." /></FullPanel>
  if (!preparation) return <FullPanel title="Ensaie sua próxima reunião" onClose={onClose}>
    <p className="note">O que você precisa conversar em inglês? Prepare uma situação real e pratique antes de ela acontecer.</p>
    <form className="practice-form" onSubmit={prepare}>
      <label htmlFor="rehearsal-scene">Tipo de conversa</label>
      <select id="rehearsal-scene" value={scenario} disabled={!!busy} onChange={e => setScenario(e.target.value)}>{CONVERSATION_SCENARIOS.filter(scene => !scene.xp).map(scene => <option key={scene.id} value={scene.id}>{scene.t}</option>)}</select>
      <label htmlFor="rehearsal-context">Qual é a situação?</label>
      <textarea id="rehearsal-context" rows={4} minLength={20} maxLength={REHEARSAL_LIMITS.context} required disabled={!!busy} value={context} onChange={e => setContext(e.target.value)} placeholder="Ex.: Amanhã preciso explicar ao time que o deploy atrasou porque os testes falharam no CI." />
      <label htmlFor="rehearsal-objective">O que você quer conseguir comunicar?</label>
      <textarea id="rehearsal-objective" rows={2} minLength={8} maxLength={REHEARSAL_LIMITS.objective} required disabled={!!busy} value={objective} onChange={e => setObjective(e.target.value)} placeholder="Ex.: Explicar o impedimento e combinar o próximo passo sem prometer um prazo que não tenho." />
      <label htmlFor="rehearsal-level">Nível do treino</label>
      <select id="rehearsal-level" value={level} disabled={!!busy} onChange={e => setLevel(e.target.value)}>{['A2', 'B1', 'B2', 'C1', 'C2'].map((label, i) => <option key={label} value={i}>{label}</option>)}</select>
      <button className="btn" type="submit" disabled={!!busy || !validRehearsal({ context, objective }) || remaining === 0}>{busy ? 'Preparando seu ensaio…' : 'Preparar meu ensaio'}</button>
    </form>
    {notice}{quota}
    <p className="note">Preparar, pedir ajuda, enviar uma resposta ou receber feedback usa 1 mensagem de IA por ação. Descreva o contexto sem nomes de clientes, senhas ou dados internos.</p>
  </FullPanel>

  if (!started) return <FullPanel title={preparation.title} onClose={onClose}>
    <div className="card"><h3>Seu objetivo</h3><p>{objective}</p></div>
    <h3>Frases para se preparar</h3>
    {preparation.phrases.map((phrase, i) => <div className="card" key={i}><span className="en" lang="en">{phrase.en}</span><span className="pt">{phrase.pt}</span><small>{phrase.use}</small><button className="pill" type="button" onClick={() => speak(phrase.en, true)}><Icon name="volume" /> Ouvir frase {i + 1}</button></div>)}
    {voiceToggle}
    <button className="btn" type="button" onClick={start}>Iniciar ensaio</button>
    <button className="btn alt" type="button" onClick={reset}>Editar situação</button>
    {quota}
    <p className="note">As frases são sugestões: adapte os fatos ao que realmente aconteceu com você.</p>
  </FullPanel>

  const footer = !report ? <div className="fx-in rehearsal-composer">
    {canRecord && !typing && <><button className="btn" type="button" disabled={!!busy || !['ready', 'recording'].includes(phase)} onClick={() => recording ? recorder.current?.stop() : void recorder.current?.start()}>{recording ? 'Parar gravação' : 'Falar resposta'}</button><button className="pill" type="button" disabled={!canReply} onClick={() => { setTyping(true); requestAnimationFrame(() => draft.current?.focus()) }}>Prefiro digitar</button></>}
    {(typing || !canRecord) && <form className="rehearsal-reply" onSubmit={send}><label className="sr-only" htmlFor="rehearsal-answer">Sua resposta em inglês</label><textarea ref={draft} id="rehearsal-answer" rows={2} maxLength={600} value={text} disabled={!canReply} onChange={e => setText(e.target.value)} placeholder="Sua resposta em inglês…" /><button className="btn" type="submit" disabled={!canReply || !text.trim() || lines.length >= REHEARSAL_LIMITS.turns}>Enviar resposta</button></form>}
    {phase === 'speaking' && <button className="pill" type="button" onClick={stopSpeaking}>Parar áudio</button>}
    <span className="note" role="status">{busy === 'turn' ? 'Aguardando resposta…' : ({ opening: 'Abrindo microfone…', recording: 'Gravando…', transcribing: 'Transcrevendo sua resposta…', speaking: 'A IA está falando…' } as Partial<Record<ReplyPhase, string>>)[phase]}</span>
  </div> : undefined

  return <FullPanel title={preparation.title} onClose={onClose} footer={footer}>
    <div className="card"><h3>Objetivo do ensaio</h3><p>{objective}</p><span className="note">{answers} respostas suas</span>{voiceToggle}</div>
    <div className="rehearsal-log" aria-label="Conversa do ensaio">{lines.map((line, i) => <div key={i}>
      <div className={'msg ' + (line.role === 'user' ? 'me' : 'ai')}><span className="en" lang="en">{line.content}</span>{line.translated && line.pt && <span className="pt">{line.pt}</span>}{line.suggested && line.hint && <span className="en" lang="en">{line.hint}</span>}
        {line.role === 'assistant' && <div className="tools"><button type="button" onClick={() => speak(line.content, true)}>Ouvir</button>{line.pt && <button type="button" onClick={() => setLines(old => old.map((item, index) => index === i ? { ...item, translated: !item.translated } : item))}>Traduzir</button>}{line.hint && !report && i === lines.length - 1 && <button type="button" onClick={() => setLines(old => old.map((item, index) => index === i ? { ...item, suggested: !item.suggested } : item))}>Não sei o que dizer</button>}</div>}
      </div>
      {line.role === 'user' && (line.better || line.tip) && <div className="fix">{line.better && <><small>Mais natural</small><span className="en" lang="en">{line.better}</span></>}{line.tip && <span>{line.tip}</span>}</div>}
    </div>)}</div>
    {!report && <>
      <button className="pill" type="button" disabled={!!busy || recording || phase === 'transcribing'} aria-expanded={helpOpen} onClick={() => { stopSpeaking(); setHelpOpen(!helpOpen) }}>Como digo isso?</button>
      {helpOpen && <section className="card" aria-label="Ajuda para formular resposta"><form className="practice-form" onSubmit={formulate}><label htmlFor="rehearsal-intention">O que você quer dizer?</label><textarea id="rehearsal-intention" rows={2} maxLength={400} minLength={3} required disabled={!!busy} value={intention} onChange={e => { setIntention(e.target.value); setHelp(null) }} placeholder="Pode explicar em português. Ex.: Quero pedir ajuda para conferir os logs." /><button className="btn alt" type="submit" disabled={!!busy || intention.trim().length < 3}>{busy === 'help' ? 'Preparando sugestão…' : 'Me ajudar a formular'}</button></form>{help && <><span className="en" lang="en">{help.phrase}</span><span className="pt">{help.pt}</span><small>{help.tip}</small><button className="pill" type="button" disabled={!!busy} onClick={() => { setText(help.phrase); setTyping(true); requestAnimationFrame(() => draft.current?.focus()) }}>Usar no rascunho</button></>}<small>A sugestão só será enviada quando você tocar em “Enviar resposta”.</small></section>}
      {notice}{quota}
      {lines.length >= REHEARSAL_LIMITS.turns && <p className="note">Você chegou ao fim deste ensaio. Conclua para receber o feedback.</p>}
      <button className="btn alt" type="button" disabled={!!busy || answers < 2 || recording || phase === 'transcribing'} onClick={() => void conclude()}>{busy === 'feedback' ? 'Preparando feedback…' : 'Concluir ensaio e receber feedback'}</button>
      {answers < 2 && <p className="note">Responda pelo menos duas vezes para receber feedback.</p>}
    </>}
    {report && <>
      <section className="learning-feedback" aria-label="Feedback do ensaio"><p className="learning-eyebrow">{report.goalMet ? 'Objetivo comunicado' : 'Mais uma oportunidade de praticar'}</p><p>{report.praise}</p><div className="learning-rubric">{[['Clareza', report.clarity], ['Inglês', report.grammar], ['Objetivo', report.task]].map(([label, value]) => <span key={label}>{label}<b>{value}/4</b></span>)}</div><ul>{report.improvements.map((tip, i) => <li key={i}>{tip}</li>)}</ul><div className="card"><h3>Uma forma mais natural</h3><span className="en" lang="en">{report.better}</span></div><p className="note">Feedback deste ensaio por IA. Não certifica nível nem avalia pronúncia. Ensaios pessoais não liberam habilidades da trilha.</p></section>
      {report.review && <section className="card" aria-label="Frase para revisar"><h3>Leve esta frase para amanhã</h3><span className="pt">Você disse:</span><span className="en" lang="en">{report.review.wrong}</span><span className="pt">Uma opção mais natural:</span><span className="en" lang="en">{report.review.better}</span><button className="btn" type="button" disabled={!!busy || saved} onClick={() => void save()}>{saved ? 'Frase guardada para revisão' : busy === 'save' ? 'Guardando…' : 'Guardar frase para treinar amanhã'}</button>{saved && <p role="status" className="note">Ela volta em “Revisar meus erros” em 24 horas, com uma situação diferente.</p>}</section>}
      {notice}<button className="btn alt" type="button" disabled={!!busy} onClick={reset}>Preparar outro ensaio</button>
    </>}
    <div ref={end} />
  </FullPanel>
}
