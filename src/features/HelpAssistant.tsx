import { useEffect, useId, useRef, useState } from 'react'
import type { FormEvent, MouseEvent } from 'react'
import {
  answerHelpQuestion, hasSensitiveHelpText, HELP_ACTIONS, HELP_QUESTION_MAX,
  HELP_SENSITIVE_REPLY, HELP_SUGGESTIONS, HELP_WELCOME,
} from '../../shared/helpAssistant'
import type { HelpAction, HelpReply } from '../../shared/helpAssistant'
import './help-assistant.css'

type AiResult = { ok: true; text: string } | { ok: false; code: string }
type Props = { authed?: boolean; hidden?: boolean; landing?: boolean; askAi?: (question: string) => Promise<AiResult>; onNavigate?: (href: string) => boolean }
type Message = HelpReply & { id: number; role: 'user' | 'assistant'; source?: 'ai' }

const AI_ERRORS: Record<string,string> = {
  UNAUTHENTICATED: 'Entre na sua conta para consultar a IA. As dúvidas prontas continuam disponíveis.',
  LIMIT: 'Você atingiu sua cota de IA. Ainda posso ajudar com as dúvidas prontas, e você pode conferir seus limites em Planos.',
  BUSY: 'A IA está temporariamente ocupada. Tente novamente mais tarde ou use os atalhos de ajuda.',
  BAD_INPUT: 'Não consegui consultar essa pergunta. Evite informações pessoais ou dados confidenciais.',
}

export function HelpAssistant({authed=false,hidden=false,landing=false,askAi,onNavigate}: Props) {
  const [open,setOpen] = useState(false)
  const [messages,setMessages] = useState<Message[]>([])
  const [draft,setDraft] = useState('')
  const [pending,setPending] = useState<{id:number; question:string} | null>(null)
  const [busy,setBusy] = useState(false)
  const nextId = useRef(0)
  const waiting = useRef(false)
  const alive = useRef(true)
  const launcher = useRef<HTMLButtonElement>(null)
  const closeButton = useRef<HTMLButtonElement>(null)
  const log = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const inputId = useId()

  useEffect(() => { alive.current=true; return () => { alive.current=false } }, [])
  useEffect(() => { if (hidden) setOpen(false) }, [hidden])
  useEffect(() => {
    if (open) closeButton.current?.focus({preventScroll:true})
  }, [open])
  useEffect(() => {
    if (open && log.current) log.current.scrollTop=log.current.scrollHeight
  }, [open,messages,busy])

  function add(role: Message['role'], reply: HelpReply, source?: 'ai') {
    const id=++nextId.current
    setMessages(previous=>[...previous.slice(-35), { id, role, ...reply, source }])
    return id
  }
  function close(restoreFocus=true) {
    setOpen(false)
    if (restoreFocus) requestAnimationFrame(()=>launcher.current?.focus({preventScroll:true}))
  }
  function send(question: string) {
    const text=question.trim()
    if (!text || text.length>HELP_QUESTION_MAX || waiting.current) return
    setDraft('')
    setPending(null)
    if (hasSensitiveHelpText(text)) { add('assistant',HELP_SENSITIVE_REPLY); return }
    add('user',{text})
    const reply=answerHelpQuestion(text)
    if (reply) { add('assistant',reply); return }
    if (authed && askAi) {
      const id=add('assistant',{text:'Ainda não tenho uma resposta pronta para essa dúvida. Quer que eu consulte a IA? Você usa uma mensagem da sua cota apenas se escolher essa opção.',actions:['contact']})
      setPending({id,question:text})
    } else {
      add('assistant',{text:'Ainda não tenho uma resposta pronta. Entre na sua conta para consultar a IA ou, se preferir, fale com nosso atendimento.',actions:['login','contact']})
    }
  }
  async function consult() {
    if (!pending || !askAi || !authed || waiting.current) return
    const question=pending.question
    waiting.current=true
    setPending(null)
    setBusy(true)
    try {
      const result=await askAi(question)
      if (!alive.current) return
      if (result.ok) add('assistant',{text:result.text},'ai')
      else add('assistant',{text:AI_ERRORS[result.code] ?? 'Não consegui consultar a IA agora. Você pode tentar novamente ou falar com o atendimento.',actions:result.code==='UNAUTHENTICATED'?['login','contact']:['plans','contact']})
    } catch {
      if (alive.current) add('assistant',{text:'Não consegui conectar à IA agora. Tente novamente mais tarde ou fale com o atendimento.',actions:['contact']})
    } finally {
      waiting.current=false
      if (alive.current) setBusy(false)
    }
  }
  function follow(event: MouseEvent<HTMLAnchorElement>, action: HelpAction) {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return
    const href=HELP_ACTIONS[action].href
    if (onNavigate?.(href)) event.preventDefault()
    close(false)
  }
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); send(draft) }
  if (hidden) return null
  return <aside className={'bolha-widget'+(landing?' bolha-landing':'')} aria-label="Ajuda do Dev English">
    {open && <section className="bolha-panel" id={panelId} role="region" aria-labelledby={panelId+'-title'} onKeyDown={event=>{if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close()}}}>
      <div className="bolha-header">
        <img src="/favicon.svg" alt="" width="44" height="44" />
        <div className="bolha-heading"><h2 id={panelId+'-title'}>Bolha</h2><p>Assistente do Dev English</p></div>
        <button type="button" className="bolha-close" ref={closeButton} onClick={()=>close()} aria-label="Fechar ajuda"><span aria-hidden="true">×</span></button>
      </div>
      <div className="bolha-log" ref={log} role="log" aria-label="Conversa com o Bolha" aria-live="polite" aria-relevant="additions text">
        <div className="bolha-row"><img src="/favicon.svg" alt="" width="30" height="30" /><div className="bolha-bubble"><p>{HELP_WELCOME}</p></div></div>
        {messages.length===0 && <div className="bolha-suggestions" aria-label="Dúvidas sugeridas">
          {HELP_SUGGESTIONS.map(question=><button key={question} type="button" onClick={()=>send(question)}>{question}<span aria-hidden="true">›</span></button>)}
        </div>}
        {messages.map(message=><div key={message.id} className={'bolha-row'+(message.role==='user'?' bolha-user':'')}>
          {message.role==='assistant'&&<img src="/favicon.svg" alt="" width="30" height="30"/>}
          <div className="bolha-bubble"><p>{message.text}</p>
            {message.source==='ai'&&<small className="bolha-source">Resposta gerada por IA</small>}
            {!!message.actions?.length&&<div className="bolha-actions">{message.actions.map(action=><a key={action} href={HELP_ACTIONS[action].href} onClick={event=>follow(event,action)}>{HELP_ACTIONS[action].label}<span aria-hidden="true">↗</span></a>)}</div>}
            {pending?.id===message.id&&<div className="bolha-ai-choice">
              <button type="button" onClick={()=>void consult()} disabled={busy}>Consultar IA · 1 mensagem</button>
              <small>Somente esta pergunta será enviada ao provedor de IA.</small>
            </div>}
          </div>
        </div>)}
        {busy && <div className="bolha-row"><img src="/favicon.svg" alt="" width="30" height="30"/><div className="bolha-bubble" role="status">Bolha está consultando a IA…</div></div>}
      </div>
      <div className="bolha-footer">
        <form className="bolha-compose" onSubmit={submit}>
          <input id={inputId} aria-label="Sua dúvida" type="text" value={draft} onChange={event=>setDraft(event.target.value)} maxLength={HELP_QUESTION_MAX} placeholder="Escreva sua dúvida…" autoComplete="off" autoCorrect="off" autoCapitalize="none" spellCheck={false} disabled={busy} />
          <button type="submit" disabled={!draft.trim()||busy} aria-label="Enviar pergunta"><svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="m22 2-7 20-4-9-9-4 20-7Z"/><path d="m22 2-11 11"/></svg></button>
        </form>
        <small className="bolha-footnote">Dúvidas comuns não gastam IA. Não envie dados pessoais ou senhas.</small>
      </div>
    </section>}
    <button type="button" ref={launcher} className={'bolha-launch'+(open?' bolha-launch-open':'')} aria-expanded={open} aria-controls={open?panelId:undefined} aria-label={open?'Fechar ajuda do Bolha':'Abrir ajuda do Bolha'} onClick={()=>{if(open)close();else setOpen(true)}}>
      <img src="/favicon.svg" alt="" width="49" height="49" />
      <span>{open?'Fechar':'Precisa de ajuda?'}</span>
    </button>
  </aside>
}
