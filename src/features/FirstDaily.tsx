import { useEffect, useRef, useState, type FormEvent } from 'react'
import { ConvexHttpClient } from 'convex/browser'
import { api } from '@convex/_generated/api'
import { hasSensitiveHelpText } from '../../shared/helpAssistant'
import type { DailyEvent } from '../../shared/firstDaily'
import { Icon } from './Icon'
import './first-daily.css'

type Feedback = { reply: string; phrase: string; tip: string; ai: boolean }
type Props = {
  onTrack: (name: DailyEvent) => void
  onExit: (action: 'skip' | 'login' | 'board') => void
  onPlan: () => void
}

const example = {
  reply: 'Nice! Thanks for fixing that.',
  phrase: 'Yesterday I fixed a login bug.',
  tip: '“Yesterday” indica passado. Use “fixed” para dizer que você corrigiu o bug.',
  ai: false,
}

export function FirstDaily({ onTrack, onExit, onPlan }: Props) {
  const [answer, setAnswer] = useState('')
  const [busy, setBusy] = useState(false)
  const [quiz, setQuiz] = useState(false)
  const [hint, setHint] = useState('')
  const [feedback, setFeedback] = useState<Feedback>()
  const panel = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const request = useRef<AbortController | null>(null)
  const seen = useRef(new Set<DailyEvent>())
  function track(event: DailyEvent) {
    if (seen.current.has(event)) return
    seen.current.add(event)
    onTrack(event)
  }
  useEffect(() => {
    track('daily_view')
    return () => { request.current?.abort(); request.current = null }
  }, [])
  useEffect(() => {
    if (panel.current) panel.current.scrollTop = 0
    heading.current?.focus({ preventScroll: true })
  }, [feedback, quiz])
  function finish(result: Feedback) {
    setFeedback(result)
    track(result.ai ? 'daily_ai' : 'daily_example')
    track('daily_done')
  }
  function showQuiz(message = '') {
    track('daily_start')
    setQuiz(true)
    setHint(message)
  }
  async function send(event: FormEvent) {
    event.preventDefault()
    if (request.current) return
    const text = answer.trim()
    if (text.length < 4 || !/[a-z]{2}/i.test(text)) {
      setHint('Escreva uma frase curta ou escolha uma resposta abaixo.')
      return
    }
    if (hasSensitiveHelpText(text) || /https?:|www\.|[<>]/i.test(text)) {
      setHint('Remova links, dados pessoais e informações confidenciais da frase.')
      return
    }
    track('daily_start')
    track('daily_send')
    setBusy(true)
    setHint('')
    const controller = new AbortController()
    request.current = controller
    const timeout = window.setTimeout(() => controller.abort(), 9000)
    const offline = 'A IA está indisponível. Termine com uma resposta guiada.'
    try {
      const client = new ConvexHttpClient(import.meta.env.VITE_CONVEX_URL, {
        fetch: (url, options) => fetch(url, { ...options, signal: controller.signal }),
      })
      const result = await client.action(api.ai.firstDaily, { answer: text })
      if (request.current !== controller) return
      if (result.ok) finish({ ...result, ai: true })
      else if (result.code === 'INVALID') setHint('Use uma frase curta, sem dados pessoais ou links.')
      else if (result.code === 'LIMIT') showQuiz('O limite da demonstração foi atingido. Continue com uma resposta guiada.')
      else if (result.code === 'OFF_TOPIC') showQuiz('Vamos focar no que você fez ontem. Experimente uma destas frases.')
      else showQuiz(offline)
    } catch {
      if (request.current === controller) showQuiz(offline)
    } finally {
      window.clearTimeout(timeout)
      request.current = null
      setBusy(false)
    }
  }

  const exit = () => onExit(feedback ? 'board' : 'skip')
  return (
    <div className="fd-page" ref={panel} role="dialog" aria-modal="true" aria-labelledby="fd-title"
      onKeyDown={e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); exit() } }}>
      <div className="fd-wrap">
        <header className="fd-head">
          <span><img src="/favicon.svg" alt="" width="34" height="34" /> Dev English</span>
          <button type="button" onClick={() => onExit('login')}>Entrar</button>
        </header>
        <section className="fd-card">
          <div className="fd-kicker">
            <span><Icon name={feedback ? 'check' : 'message-circle'} /> {feedback ? 'Missão concluída' : 'Missão de boas-vindas'}</span>
            <span>{feedback ? '2 de 2' : '1 de 2'}</span>
          </div>
          <div className="fd-progress" aria-hidden="true"><i /><i className={feedback ? 'filled' : ''} /></div>
          {feedback ? <>
            <div className="fd-award"><Icon name="medal" /></div>
            <h1 id="fd-title" ref={heading} tabIndex={-1}>Primeira daily concluída!</h1>
            <div className="fd-bubble">
              <span>{feedback.ai ? 'Resposta da IA' : 'Exemplo de resposta do líder'}</span>
              <strong lang="en">{feedback.reply}</strong>
            </div>
            {feedback.ai && <p className="fd-copy">Você escreveu <q lang="en">{answer.trim()}</q></p>}
            <div className="fd-lesson">
              <span>{feedback.ai ? 'Sugestão para a sua daily' : 'Frase para lembrar'}</span>
              <strong lang="en">{feedback.phrase}</strong>
              <p>{feedback.tip}</p>
            </div>
            <button type="button" className="btn" onClick={exit}>Explorar o tabuleiro <Icon name="arrow-right" /></button>
            <button type="button" className="fd-secondary" onClick={onPlan}>Personalizar meu plano</button>
          </> : <>
            <h1 id="fd-title" ref={heading} tabIndex={-1}>Sua primeira daily</h1>
            <p className="fd-copy">Conte ao time o que você fez ontem.</p>
            <div className="fd-bubble">
              <span><i /> Líder da equipe</span>
              <strong lang="en">What did you work on yesterday?</strong>
            </div>
            {quiz ? <div className="fd-quiz">
              <p>Como você diria “Ontem corrigi um bug no login”?</p>
              <button className="btn alt" lang="en" onClick={() => {
                track('daily_send')
                setHint('Quase! “Yesterday” pede o verbo no passado. Tente de novo.')
              }}>Yesterday I fix a login bug.</button>
              <button className="btn alt" lang="en" onClick={() => { track('daily_send'); finish(example) }}>{example.phrase}</button>
              {hint && <p className="fd-hint" role="status">{hint}</p>}
            </div> : <form onSubmit={send} className="fd-form">
              <label htmlFor="fd-answer">Responda em inglês</label>
              <textarea id="fd-answer" maxLength={180} rows={2} value={answer} disabled={busy}
                placeholder="Yesterday I worked on…" autoCapitalize="none" autoCorrect="off" autoComplete="off" spellCheck={false}
                onChange={e => { setAnswer(e.target.value); setHint(''); if (e.target.value.trim()) track('daily_start') }} />
              <div className="fd-presets">
                {['I fixed a bug.', 'I reviewed a PR.'].map(text =>
                  <button key={text} type="button" lang="en" disabled={busy} onClick={() => {
                    setAnswer(text); setHint(''); track('daily_start')
                  }}>{text}</button>)}
              </div>
              <p className="fd-info">Uma resposta de IA por IP ao dia. Use dados fictícios. <a href="/privacidade.html" target="_blank" rel="noopener">Privacidade</a></p>
              {hint && <p className="fd-hint" role="alert">{hint}</p>}
              <button className="btn" disabled={busy || !answer.trim()} type="submit" aria-live="polite">
                {busy ? 'O líder está respondendo…' : <>Responder à IA <Icon name="arrow-right" /></>}
              </button>
              <button className="fd-secondary" disabled={busy} type="button" onClick={() => showQuiz()}>Escolher uma frase sem IA</button>
            </form>}
          </>}
        </section>
        {!feedback && <button className="fd-skip" type="button" onClick={exit}>Pular e ver o tabuleiro</button>}
      </div>
    </div>
  )
}
