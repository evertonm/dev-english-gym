import { useEffect, useRef, useState } from 'react'
import { useAction, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { FullPanel, NeedLogin, Seg, aiError, parseJson, playVoice, stopVoice, unlockInterviewVoice } from './common'
import { Icon } from './Icon'
import { canRecordReply, coachMuted, createReplyRecorder, replyControls, setCoachMuted, type ReplyPhase } from '../gym/spoken-reply'

type Turn = { role: 'user' | 'assistant'; content: string }
type AiLine = { reply: string; pt?: string; better?: string; tip?: string; hint?: string; done?: boolean }
type Item = { who: 'ai'; line: AiLine; showPt?: boolean; showHint?: boolean } | { who: 'me'; text: string; better?: string; tip?: string }
type Report = {
  overall: number
  verdict: string
  scores: Record<string, number>
  strengths: string[]
  improve: { you: string; better: string; why: string }[]
  phrases: string[]
  next: string
}

const ROLES: [string, string][] = [
  ['frontend', 'Frontend'],
  ['backend', 'Backend'],
  ['fullstack', 'Full Stack'],
  ['mobile', 'Mobile'],
  ['data', 'Dados'],
  ['devops', 'DevOps/SRE'],
  ['qa', 'QA'],
]
const STAGES: [string, string][] = [
  ['screen', 'Recrutador'],
  ['technical', 'Técnica'],
  ['behavioral', 'Comportamental'],
  ['final', 'Final com CTO'],
  ['global', 'Carreira global'],
  ['ownership', 'Autonomia e impacto'],
  ['conflict', 'Conflitos e liderança'],
  ['async', 'Comunicação escrita'],
  ['system_design', 'System design'],
]
const STAGE_PRACTICE: Record<string, string> = {
  screen: 'Prepare um resumo da sua experiência, por que a vaga faz sentido para você e sua disponibilidade de horário.',
  technical: 'Escolha um projeto real. Explique o problema, a decisão técnica, as alternativas e o resultado.',
  behavioral: 'Pense em uma história real. Conte a situação, o que você precisava fazer, o que fez e qual foi o resultado (STAR).',
  final: 'Prepare exemplos de decisões e prioridades. Explique como você avaliou o impacto para clientes e para a equipe.',
  global: 'Seis desafios: decisão própria, conflito, raciocínio técnico, update escrito, autonomia remota e perguntas ao recrutador. Use exemplos reais, sem inventar métricas.',
  ownership: 'Conte uma decisão que você tomou, por que escolheu esse caminho e o impacto antes/depois. Se não tiver números, descreva evidências reais.',
  conflict: 'Descreva uma discordância com seu gestor: contexto, seu posicionamento, como ouviu o outro lado, resolução e aprendizado.',
  async: 'Escreva mensagens em inglês que funcionem sem uma reunião: contexto, decisão, impacto e próximos passos, com responsáveis e prazos quando fizer sentido.',
  system_design: 'Explique requisitos, restrições, alternativas, trade-offs e como validaria a arquitetura. Pense em voz alta e peça esclarecimentos.',
}
const LEVELS: [string, string][] = [
  ['0', 'A2'],
  ['1', 'B1'],
  ['2', 'B2'],
  ['3', 'C1'],
  ['4', 'C2'],
]
const SCORE_NAMES: Record<string, string> = { fluency: 'Fluência', grammar: 'Gramática', vocabulary: 'Vocabulário', clarity: 'Clareza', content: 'Conteúdo', ownership: 'Autonomia e impacto', collaboration: 'Colaboração', async: 'Comunicação escrita', reasoning: 'Raciocínio técnico' }
const roleName = (k: string) => ROLES.find((r) => r[0] === k)?.[1] ?? k
const stageName = (k: string) => STAGES.find((r) => r[0] === k)?.[1] ?? k

function savedLevel(): string {
  try {
    const v = localStorage.getItem('devenglish-chatlv')
    return v && /^[0-4]$/.test(v) ? v : '1'
  } catch {
    return '1'
  }
}

export function InterviewPanel({ authed, onClose, onLogin }: { authed: boolean; onClose: () => void; onLogin: () => void }) {
  const interview = useAction(api.ai.interview)
  const makeReport = useAction(api.ai.interviewReport)
  const tts = useAction(api.tts.speak)
  const transcribe = useAction(api.ai.transcribe)
  const history = useQuery(api.ai.interviewHistory, authed ? {} : 'skip')
  const [role, setRole] = useState('fullstack')
  const [stage, setStage] = useState('screen')
  const [level, setLevel] = useState(savedLevel)
  const [turns, setTurns] = useState<Turn[]>([])
  const [items, setItems] = useState<Item[]>([])
  const [started, setStarted] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [text, setText] = useState('')
  const [done, setDone] = useState(false)
  const [report, setReport] = useState<Report | null>(null)
  const [reportBusy, setReportBusy] = useState(false)
  const [phase, setPhase] = useState<ReplyPhase>('waiting')
  const [typing, setTyping] = useState(false)
  const [muted, setMuted] = useState(coachMuted)
  const mutedRef = useRef(muted)
  const activeRef = useRef(false)
  const recorderRef = useRef<ReturnType<typeof createReplyRecorder> | null>(null)
  const endRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' })
  }, [items, busy])
  useEffect(() => {
    if (!authed) return
    activeRef.current = true
    const recorder = createReplyRecorder(
      (audio, mime) => transcribe({ audio, mime }),
      setPhase,
      transcript => { setText(transcript.slice(0, 900)); setTyping(true) },
      setErr,
    )
    recorderRef.current = recorder
    const onVisibility = () => {
      if (!document.hidden) return
      stopVoice()
      recorder.cancel()
      setPhase(current => current === 'waiting' ? current : 'ready')
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      activeRef.current = false
      recorderRef.current = null
      recorder.cancel()
      stopVoice()
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [authed, transcribe])

  function narrate(reply: string) {
    if (mutedRef.current || document.hidden || !reply) { setPhase('ready'); return }
    setPhase('speaking')
    playVoice(tts, reply, () => setPhase('ready'))
  }

  function toggleVoice() {
    const next = !mutedRef.current
    mutedRef.current = next
    setMuted(next)
    setCoachMuted(next)
    if (next && phase === 'speaking') { stopVoice(); setPhase('ready') }
    if (!next) unlockInterviewVoice()
  }

  async function ask(next: Turn[]) {
    setBusy(true)
    setPhase('waiting')
    setErr('')
    try {
      const r = await interview({ role, stage, level: +level, history: next })
      if (!activeRef.current) return false
      if (!r.ok) {
        setErr(aiError(r.code))
        setPhase('ready')
        return false
      }
      const line = parseJson<AiLine>(r.text) ?? { reply: r.text }
      if (!line.reply) line.reply = r.text
      setTurns([...next, { role: 'assistant', content: line.reply }])
      setItems((old) => {
        const out = old.slice()
        const last = out[out.length - 1]
        if (last && last.who === 'me' && (line.better || line.tip)) out[out.length - 1] = { ...last, better: line.better, tip: line.tip }
        out.push({ who: 'ai', line })
        return out
      })
      if (line.done) setDone(true)
      setTyping(false)
      const writtenTask = stage === 'async' || (stage === 'global' && next.filter(t => t.role === 'user').length === 3)
      if (writtenTask) setPhase('ready')
      else narrate(line.reply)
      return true
    } catch {
      if (!activeRef.current) return false
      setErr(aiError('ERROR'))
      setPhase('ready')
      return false
    } finally {
      if (activeRef.current) setBusy(false)
    }
  }

  async function start() {
    if (stage !== 'async' && !mutedRef.current) unlockInterviewVoice()
    setStarted(true)
    setTurns([])
    setItems([])
    setDone(false)
    setReport(null)
    const ok = await ask([])
    if (!ok && activeRef.current) setStarted(false)
  }

  async function send() {
    const t = text.trim()
    if (!t || busy || reportBusy || done || phase !== 'ready') return
    setText('')
    const next: Turn[] = [...turns, { role: 'user', content: t }]
    setItems((old) => [...old, { who: 'me', text: t }])
    const ok = await ask(next)
    if (!ok && activeRef.current) {
      // Give the text back so it can be sent again.
      setItems((old) => old.slice(0, -1))
      setText(t)
      setTyping(true)
    }
  }

  async function finish() {
    setReportBusy(true)
    setErr('')
    stopVoice()
    recorderRef.current?.cancel()
    setPhase('ready')
    try {
      const r = await makeReport({ role, stage, level: +level, history: turns })
      if (!r.ok) setErr(aiError(r.code))
      else {
        const rep = parseJson<Report>(r.text)
        if (rep) setReport(rep)
        else setErr(aiError('ERROR'))
      }
    } catch {
      setErr(aiError('ERROR'))
    } finally {
      setReportBusy(false)
    }
  }

  const answers = turns.filter((t) => t.role === 'user').length
  const writtenTask = stage === 'async' || (stage === 'global' && answers === 3)
  const title = 'Simulador de entrevista'
  const voiceToggle = <button className="pill" type="button" onClick={toggleVoice}>{muted ? 'Ativar voz da entrevistadora' : 'Silenciar voz da entrevistadora'}</button>

  if (!authed)
    return (
      <FullPanel title={title} onClose={onClose}>
        <NeedLogin
          onLogin={onLogin}
          text="Treine entrevistas internacionais com IA: decisões com impacto, conflitos, raciocínio técnico e comunicação assíncrona. Receba feedback de inglês e de conteúdo. Entre para começar, é grátis."
        />
      </FullPanel>
    )

  if (report)
    return (
      <FullPanel title="Relatório da entrevista" onClose={onClose}>
        <div className="card">
          <div className="score">
            <b>{Math.round(report.overall)}</b>
            <span>/100 · {roleName(role)} · {stageName(stage)}</span>
          </div>
          <p style={{ margin: 0 }}>{report.verdict}</p>
          <p className="note">Avaliação de treino por IA; não é certificação de inglês nem decisão real de contratação. Pronúncia não é avaliada pelo texto.</p>
        </div>
        <div className="card">
          <h3>Notas</h3>
          <div className="bars">
            {Object.entries(report.scores || {}).map(([k, n]) => (
              <div key={k}>
                <span>{SCORE_NAMES[k] ?? k}</span>
                <span className="prog">
                  <i style={{ width: Math.max(0, Math.min(10, Number(n) || 0)) * 10 + '%' }} />
                </span>
                <b>{Math.round(Number(n) || 0)}</b>
              </div>
            ))}
          </div>
        </div>
        {report.strengths?.length > 0 && (
          <div className="card">
            <h3>
              <Icon name="check" /> Pontos fortes
            </h3>
            <ul style={{ margin: 0, paddingLeft: 20 }}>
              {report.strengths.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ul>
          </div>
        )}
        {report.improve?.length > 0 && (
          <div className="card">
            <h3>
              <Icon name="tool" /> Como responder melhor
            </h3>
            {report.improve.map((m, i) => (
              <div className="chg" key={i}>
                <del lang="en">{m.you}</del>
                <ins lang="en">{m.better}</ins>
                <small>{m.why}</small>
              </div>
            ))}
          </div>
        )}
        {report.phrases?.length > 0 && (
          <div className="card">
            <h3>
              <Icon name="message-circle" /> Frases para levar
            </h3>
            {report.phrases.map((p, i) => (
              <button key={i} type="button" className="linkbtn" lang="en" style={{ textAlign: 'left', textDecoration: 'none' }} onClick={() => void playVoice(tts, p)}>
                <Icon name="volume" /> {p}
              </button>
            ))}
          </div>
        )}
        {report.next && (
          <div className="card">
            <h3>
              <Icon name="arrow-right" /> Próximo passo
            </h3>
            <p style={{ margin: 0 }}>{report.next}</p>
          </div>
        )}
        <button className="btn" type="button" onClick={() => void start()}>
          Nova entrevista
        </button>
        <button className="btn alt" type="button" onClick={onClose}>
          Fechar
        </button>
      </FullPanel>
    )

  if (!started)
    return (
      <FullPanel title={title} onClose={onClose}>
        <p className="note">
          Simule uma etapa de um processo seletivo internacional em inglês, com até seis perguntas, feedback nas respostas e um relatório no fim.
        </p>
        <div className="card">
          <h3>Road to Global Career</h3>
          <p style={{ margin: 0 }}>Treine o que vai além do código: decisões com impacto, discordâncias profissionais, comunicação remota e autonomia.</p>
          <button type="button" className="btn alt" aria-pressed={stage === 'global'} onClick={() => setStage('global')}>{stage === 'global' ? 'Carreira global selecionada' : 'Escolher carreira global'}</button>
        </div>
        <p className="lbl">Vaga</p>
        <Seg label="Vaga" value={role} options={ROLES} onChange={setRole} />
        <p className="lbl">Etapa</p>
        <Seg label="Etapa" value={stage} options={STAGES} onChange={setStage} />
        <p className="note"><strong>Como se preparar.</strong> {STAGE_PRACTICE[stage]}</p>
        <details className="card">
          <summary>Checklist para entrevistas remotas</summary>
          <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
            {['Pesquisar a empresa, a vaga e as tecnologias solicitadas', 'Revisar habilidades técnicas e praticar explicações em voz alta', 'Preparar exemplos reais com contexto, decisão e resultado', 'Testar internet, câmera, microfone e ambiente', 'Entrar alguns minutos antes e preparar perguntas sobre o trabalho remoto'].map(item => (
              <label key={item} style={{ display: 'flex', alignItems: 'flex-start', gap: 8 }}><input type="checkbox" /> <span>{item}</span></label>
            ))}
          </div>
          <p className="note">As marcações valem apenas nesta sessão.</p>
          <a href="https://www.howdylatam.com/pt/blog/como-mandar-bem-nas-suas-entrevistas-de-trabalho-remoto" target="_blank" rel="noopener noreferrer">Leitura complementar: Howdy</a>
        </details>
        <p className="lbl">Seu nível</p>
        <Seg label="Nível" value={level} options={LEVELS} onChange={setLevel} />
        {stage !== 'async' && voiceToggle}
        <button className="btn" type="button" onClick={() => void start()}>
          Começar entrevista
        </button>
        {err && <p className="note">{err}</p>}
        {history && history.length > 0 && (
          <div className="card">
            <h3>Suas últimas entrevistas</h3>
            {history.map((h, i) => (
              <div className="lrow" key={i}>
                <span className="p">{h.overall}</span>
                <span>
                  {roleName(h.role)} · {stageName(h.stage)}
                </span>
                <small>{new Date(h.ts).toLocaleDateString('pt-BR')}</small>
              </div>
            ))}
          </div>
        )}
        <p className="note">Cada pergunta usa 1 mensagem da sua cota diária de IA, e o relatório usa mais 1.</p>
      </FullPanel>
    )

  const hasMicrophone = !writtenTask && canRecordReply()
  const { canRecord, canStop, canType } = replyControls(busy || reportBusy ? 'waiting' : phase, hasMicrophone)
  const replyStatus = {
    waiting: 'Aguardando a próxima pergunta…',
    speaking: 'A entrevistadora está falando…',
    opening: 'Abrindo microfone…',
    recording: 'Gravando sua resposta em inglês…',
    transcribing: 'Transcrevendo sua resposta…',
    ready: '',
  }[phase]
  const footer = (
    <div className="fx-in spoken-reply">
      {replyStatus && <span className="note reply-status" role="status">{replyStatus}</span>}
      {canType && (done || answers >= 6) ? (
        <button className="btn" type="button" style={{ flex: 1 }} disabled={reportBusy || answers < 2} onClick={() => void finish()}>
          {reportBusy ? 'Gerando relatório…' : 'Ver meu relatório'}
        </button>
      ) : !(done || answers >= 6) && (
        <>
          {(canRecord || canStop) && <button className="btn" type="button" onClick={() => {
            if (canStop) recorderRef.current?.stop()
            else { setErr(''); void recorderRef.current?.start() }
          }}>
            {canStop ? 'Parar gravação' : 'Falar'}
          </button>}
          {canType && !typing && hasMicrophone && <button className="linkbtn" type="button" onClick={() => setTyping(true)}>Prefiro digitar</button>}
          {canType && (typing || !hasMicrophone) && <>
          <textarea
            autoFocus={typing}
            aria-label="Sua resposta em inglês"
            placeholder={writtenTask ? 'Escreva seu update em inglês…' : 'Responda em inglês…'}
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault()
                void send()
              }
            }}
            rows={2}
            maxLength={900}
          />
          <button className="btn" type="button" disabled={busy || !text.trim()} onClick={() => void send()}>
            Enviar
          </button>
          </>}
        </>
      )}
    </div>
  )

  return (
    <FullPanel title={roleName(role) + ' · ' + stageName(stage)} onClose={onClose} footer={footer}>
      {stage !== 'async' && voiceToggle}
      {writtenTask && !done && answers < 6 && <p className="note"><strong>Desafio escrito.</strong> Inclua contexto, decisão e próximos passos, com responsáveis e prazos se forem relevantes. Responda digitando, como em um time remoto.</p>}
      <div className="qa">
        {items.map((m, i) =>
          m.who === 'ai' ? (
            <div className="msg ai" key={i}>
              <span className="en" lang="en">
                {m.line.reply}
              </span>
              {m.showPt && m.line.pt && <span className="pt">{m.line.pt}</span>}
              {m.showHint && m.line.hint && (
                <>
                  <span className="pt">Uma boa resposta:</span>
                  <span className="en" lang="en">
                    {m.line.hint}
                  </span>
                </>
              )}
              <div className="tools">
                {stage !== 'async' && !muted && <button type="button" disabled={phase !== 'ready'} onClick={() => narrate(m.line.reply)}>
                  Ouvir
                </button>}
                {m.line.pt && !m.showPt && (
                  <button type="button" onClick={() => setItems((o) => o.map((x, k) => (k === i ? { ...x, showPt: true } : x)))}>
                    Traduzir
                  </button>
                )}
                {i === items.length - 1 && m.line.hint && !m.showHint && !done && (
                  <button type="button" onClick={() => setItems((o) => o.map((x, k) => (k === i ? { ...x, showHint: true } : x)))}>
                    Ver exemplo de resposta
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div key={i}>
              <div className="msg me">
                <span className="en" lang="en">
                  {m.text}
                </span>
              </div>
              {(m.better || m.tip) && (
                <div className="fix">
                  {m.better && (
                    <>
                      <small>Mais natural</small>
                      <span className="en" lang="en">
                        {m.better}
                      </span>
                    </>
                  )}
                  {m.tip && <span>{m.tip}</span>}
                </div>
              )}
            </div>
          ),
        )}
        {busy && <div className="typing">entrevistador digitando…</div>}
        {err && <p className="note">{err}</p>}
        {!done && answers >= 2 && answers < 6 && canType && (
          <button className="linkbtn" type="button" onClick={() => void finish()} disabled={reportBusy}>
            {reportBusy ? 'Gerando relatório…' : 'Encerrar agora e ver relatório'}
          </button>
        )}
        <div ref={endRef} />
      </div>
    </FullPanel>
  )
}
