import { useEffect, useRef, useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { addDays, assessmentOpen, assessmentQuestions, journeyDay, journeyStats, JOURNEY_WEEKS, WEEKLY_PRACTICE_GOAL } from '../../shared/challenge90'
import type { Challenge90, JourneyResult, JourneyWeek } from '../../shared/challenge90'
import { FullPanel } from './common'
import './challenge90.css'

type PracticeTarget = JourneyWeek['target']
type Props = { authed: boolean; onClose: () => void; onLogin: () => void; onPractice: (target: PracticeTarget) => void }
type Services = { start: () => Promise<Challenge90>; submit: (id: string, answers: number[]) => Promise<JourneyResult> }
const dateLabel = (date: string) => new Intl.DateTimeFormat('pt-BR', { day:'2-digit', month:'short', year:'numeric', timeZone:'UTC' }).format(new Date(date + 'T00:00:00Z'))
const targetLabel: Record<PracticeTarget,string> = { help:'Estudar na trilha', chat:'Praticar conversação', rehearsal:'Ensaiar uma conversa', interview:'Simular entrevista', tools:'Praticar escrita' }
const assessmentTitle = (id: string) => id === 'baseline' ? 'Diagnóstico inicial' : id === 'final' ? 'Avaliação final' : 'Checkpoint da semana ' + id.slice(5)

export function ChallengePanel(props: Props) {
  const [refreshDay, setRefreshDay] = useState(journeyDay)
  useEffect(() => {
    const refresh = () => setRefreshDay(journeyDay())
    const timer = window.setInterval(refresh, 30_000)
    window.addEventListener('focus', refresh)
    return () => { window.clearInterval(timer); window.removeEventListener('focus', refresh) }
  }, [])
  const status = useQuery(api.progress.challengeStatus, props.authed ? { refreshDay } : 'skip')
  const start = useMutation(api.progress.startChallenge)
  const submit = useMutation(api.progress.submitChallengeAssessment)
  return <ChallengeView {...props} loading={props.authed && status === undefined} state={status?.challenge ?? null} today={status?.today ?? refreshDay} services={{start:()=>start({}),submit:(id,answers)=>submit({id,answers})}} />
}

export function ChallengeView({ authed, onClose, onLogin, onPractice, loading, state, today, services }: Props & { loading?: boolean; state: Challenge90 | null; today: string; services: Services }) {
  const [local, setLocal] = useState<Challenge90 | null>(null)
  const current = state ?? local
  const [selected, setSelected] = useState<number | null>(null)
  const [active, setActive] = useState<string | null>(null)
  const [answers, setAnswers] = useState<number[]>([])
  const [saved, setSaved] = useState<JourneyResult | null>(null)
  const [busy,setBusy] = useState(false)
  const pending = useRef(false)
  const alive = useRef(true)
  const [err,setErr] = useState('')
  const quizHead = useRef<HTMLHeadingElement>(null)
  useEffect(()=>{alive.current=true; return()=>{alive.current=false}},[])
  useEffect(()=>{if(active)quizHead.current?.focus({preventScroll:false})},[active])

  async function enroll() {
    if (!authed) { onLogin(); return }
    if (pending.current) return
    pending.current=true;setBusy(true);setErr('')
    try { const result=await services.start(); if(alive.current)setLocal(result) }
    catch { if(alive.current)setErr('Não consegui começar a jornada. Tente novamente.') }
    finally {pending.current=false;if(alive.current)setBusy(false)}
  }
  function openAssessment(id:string) {
    setActive(id);setAnswers((assessmentQuestions(id)??[]).map(()=>-1));setSaved(null);setErr('')
  }
  async function finish() {
    if (!active || answers.some(a=>a<0) || pending.current) return
    pending.current=true;setBusy(true);setErr('')
    try { const result=await services.submit(active,answers); if(alive.current)setSaved(result) }
    catch { if(alive.current)setErr('Não consegui salvar. Confira sua conexão ou tente novamente.') }
    finally {pending.current=false;if(alive.current)setBusy(false)}
  }

  if (active && current) {
    const items = assessmentQuestions(active) ?? []
    const result = current.results[active] ?? saved
    return <FullPanel title="Desafio de 90 dias" onClose={onClose}>
      <section className="card ch90-quiz">
        <button className="linkbtn ch90-back" type="button" disabled={busy} onClick={()=>{setActive(null);setErr('')}}>← Voltar à jornada</button>
        <h3 tabIndex={-1} ref={quizHead}>{assessmentTitle(active)}</h3>
        {result ? <div className="ch90-score" role="status"><strong>{result.correct}/{result.total}</strong><span>respostas corretas · {dateLabel(result.day)}</span><p>Revise as explicações e continue praticando.</p></div> :
          <p className="note">Escolha a resposta mais natural para cada situação. O resultado é salvo uma vez, sem consumir IA.</p>}
        {items.map((question,i)=><fieldset key={i} className="ch90-question" disabled={busy||!!result}>
          <legend>{i+1}. {question.prompt}</legend>
          {question.options.map((option,j)=><label className={'ch90-option'+((result?.answers[i]??answers[i])===j?' selected':'')+(result&&question.correct===j?' correct':'')} key={j}>
            <input type="radio" name={'ch90-'+i} checked={(result?.answers[i]??answers[i])===j} onChange={()=>setAnswers(old=>old.map((value,k)=>k===i?j:value))}/>
            <span lang="en">{option}</span>{result&&question.correct===j&&<span aria-label="Resposta correta">✓</span>}
          </label>)}
          {result&&<p className="note ch90-explanation">{question.explanation}</p>}
        </fieldset>)}
        {err&&<p role="alert" className="practice-error">{err}</p>}
        {!result?<button type="button" className="btn" disabled={busy||answers.length!==items.length||answers.some(a=>a<0)} onClick={()=>void finish()}>{busy?'Salvando…':'Concluir avaliação'}</button>:
          <button type="button" className="btn" onClick={()=>setActive(null)}>Continuar jornada</button>}
      </section>
    </FullPanel>
  }
  if (!current) return <FullPanel title="Desafio de 90 dias" onClose={onClose}>
    <section className="card ch90-hero">
      <div className="ch90-intro"><img src="/favicon.svg" width="72" height="72" alt=""/><div><p className="ch90-kicker">DA DAILY À VAGA NA GRINGA</p><h3>Destrave seu inglês, uma semana de cada vez.</h3></div></div>
      <p>13 semanas de prática aplicada ao trabalho: comece com apresentações e dailies, avance para reuniões e code reviews e prepare-se para entrevistas.</p>
      <div className="ch90-metrics"><div><strong>90</strong><span>dias</span></div><div><strong>10 min</strong><span>por dia (sugestão)</span></div><div><strong>5 dias</strong><span>meta semanal</span></div></div>
      <p className="note">Faça o diagnóstico inicial, conclua checkpoints gratuitos e compare sua pontuação ao final. Sua prática nas atividades do app conta automaticamente. A jornada não garante fluência e não exige Premium; a IA usa a cota do plano.</p>
      {err&&<p role="alert" className="practice-error">{err}</p>}
      <button type="button" className="btn" disabled={busy||loading} onClick={()=>void enroll()}>{loading?'Carregando sua jornada…':busy?'Começando…':authed?'Começar desafio grátis':'Entrar para começar grátis'}</button>
    </section>
    <section className="card ch90-preview">
      <h3>O que você vai praticar</h3>
      {JOURNEY_WEEKS.map((w,i)=><div className="ch90-preview-row" key={w.title}><span className="ch90-week-index">{i+1}</span><div><strong>{w.title}</strong><p className="note">{w.goal}</p></div></div>)}
    </section>
  </FullPanel>
  const stats = journeyStats(current,today)
  const chosen = selected ?? stats.week
  const week = JOURNEY_WEEKS[chosen-1]
  const record = stats.weeks[chosen-1]
  const locked = chosen>stats.week
  const baseline = current.results.baseline
  const final = current.results.final
  const delta = baseline&&final? Math.round((final.correct/final.total-baseline.correct/baseline.total)*100):null
  const displayDay = Math.max(1, stats.elapsed)
  const end = addDays(current.startedOn,89)
  const expired = today>end
  return <FullPanel title="Desafio de 90 dias" onClose={onClose}>
    <section className="card ch90-hero">
      <div className="ch90-intro"><img src="/favicon.svg" width="62" height="62" alt=""/><div><p className="ch90-kicker">{expired?'CICLO DE 90 DIAS ENCERRADO':'SUA JORNADA DE INGLÊS'}</p><h3>{expired?'Você chegou ao fim do ciclo!':'Dia '+displayDay+' de 90'}</h3></div></div>
      <p className="note">{dateLabel(current.startedOn)} – {dateLabel(end)} · horário de Brasília</p>
      <progress className="ch90-progress" value={stats.elapsed} max={90} aria-label="Dias decorridos do desafio"/>
      <div className="ch90-metrics"><div><strong>{stats.days}/90</strong><span>dias de prática</span></div><div><strong>{stats.goals}/13</strong><span>metas semanais</span></div><div><strong>{stats.checkpoints}/13</strong><span>checkpoints</span></div></div>
      <p className="note">Meta: 5 dias de prática e 1 checkpoint por semana. Treinos registrados em dias distintos contam automaticamente; não medimos minutos. Se perder um dia, continue de onde parou.</p>
      {err&&<p role="alert" className="practice-error">{err}</p>}
      {!baseline ? <button className="btn" type="button" onClick={()=>openAssessment('baseline')}>Fazer diagnóstico inicial</button> : <button className="btn alt" type="button" onClick={()=>onPractice(week.target)}>Continuar praticando</button>}
    </section>
    <section className="card ch90-week-card">
      <div className="ch90-card-head"><h3>Seu roteiro</h3><span className="note">Semana {stats.week} de 13</span></div>
      <div className="ch90-week-grid" role="group" aria-label="Semanas da jornada">
        {stats.weeks.map(w=><button key={w.number} type="button" className={'ch90-week'+(w.done?' done':'')} aria-label={'Semana '+w.number+(w.done?', meta concluída':w.number>stats.week?', futura':'')} aria-pressed={chosen===w.number} onClick={()=>setSelected(w.number)}>{w.done?'✓ ':''}{w.number}</button>)}
      </div>
      <div className="ch90-week-detail">
        <p className="ch90-kicker">SEMANA {chosen} · DIAS {record.first}–{record.last}</p>
        <h3>{week.title}</h3><p>{week.goal}</p><p className="ch90-example" lang="en">“{week.example}”</p>
        <div className="ch90-days" aria-label={record.days+' dias de prática nesta semana'}>
          {Array.from({length:record.last-record.first+1},(_,i)=>{
            const date=addDays(current.startedOn,record.first-1+i), done=current.practiceDays.includes(date)
            return <span key={date} className={done?'done':''} title={dateLabel(date)+(done?' · prática registrada':'')} aria-label={dateLabel(date)+(done?', praticado':', sem registro')}>{done?'✓':record.first+i}</span>
          })}
        </div>
        <p className="note">{record.days} de {WEEKLY_PRACTICE_GOAL} dias da meta · {record.result?'Checkpoint feito ('+record.result.correct+'/'+record.result.total+')':'Checkpoint pendente'}{record.done?' · Meta concluída!':''}</p>
        {locked?<p className="note">Disponível em {dateLabel(addDays(current.startedOn,record.first-1))}. Você pode explorar os temas desde já.</p>:<>
          <button className="btn" type="button" onClick={()=>onPractice(week.target)}>{targetLabel[week.target]}</button>
          <button className="btn alt" type="button" disabled={!baseline} onClick={()=>openAssessment('week-'+chosen)}>{record.result?'Revisar checkpoint':'Fazer checkpoint gratuito'}</button>
          {!baseline&&<p className="note">Faça o diagnóstico inicial para liberar os checkpoints.</p>}
        </>}
      </div>
    </section>
    <section className="card ch90-compare">
      <h3>Veja sua evolução</h3>
      <p className="note">Os dois testes têm 6 situações de inglês profissional equivalentes. Medem acertos nessas situações, não sua fluência oral nem nível oficial.</p>
      <div className="ch90-metrics">
        <div><span>Diagnóstico</span><strong>{baseline?baseline.correct+'/'+baseline.total:'—'}</strong>{baseline&&<small>{dateLabel(baseline.day)}</small>}</div>
        <div><span>Final</span><strong>{final?final.correct+'/'+final.total:'—'}</strong>{final&&<small>{dateLabel(final.day)}</small>}</div>
        <div><span>Diferença</span><strong>{delta===null?'—':(delta>0?'+':'')+delta+' p.p.'}</strong></div>
      </div>
      {baseline&&<button className="btn alt" type="button" onClick={()=>openAssessment('baseline')}>Revisar diagnóstico</button>}
      <button className="btn" type="button" disabled={!final&&!assessmentOpen(current,'final',today)} onClick={()=>openAssessment('final')}>{final?'Revisar avaliação final':'Fazer avaliação final'}</button>
      {!final&&<p className="note">Libera no dia 90, após o diagnóstico inicial. Você pode terminar os checkpoints depois do prazo.</p>}
    </section>
  </FullPanel>
}
