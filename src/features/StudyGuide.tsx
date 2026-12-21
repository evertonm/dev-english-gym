import { useState } from 'react'
import type { StudyPlan, StudyStep } from '../gym/engine'
import { FullPanel, Seg } from './common'
import { PURPOSES, purposeOf } from '../../shared/learning'

const GOALS: [string, string][] = [['30','5 min'],['50','10 min'],['100','20 min']]
const PURPOSE_OPTIONS = Object.entries(PURPOSES) as [string, string][]
const FOCUS: Record<string,string> = {
  job:'Além da trilha, pratique apresentações, histórias profissionais e entrevistas internacionais.',
  team:'Além da trilha, pratique dailies, pedidos de ajuda, code reviews e comunicação assíncrona.',
  travel:'Siga o intensivo de inglês para situações de viagem e mudança para os EUA.',
  grow:'Combine gramática, vocabulário, revisão e prática de conversação para consolidar seu nível.',
}
const dailyMinutes = (goal: number) => goal === 100 ? 20 : goal === 30 ? 5 : 10
function sessions(steps: StudyStep[], budget: number) {
  const result: StudyStep[][] = []
  let current: StudyStep[] = [], minutes = 0
  for (const step of steps) {
    if (current.length && minutes + step.minutes > budget) { result.push(current); current = []; minutes = 0 }
    current.push(step); minutes += step.minutes
  }
  if (current.length) result.push(current)
  return result
}

type Props = {
  plan: StudyPlan | undefined
  onSave: (purpose: string, goal: number) => StudyPlan | undefined
  onStart: (key: string) => void
  onPlacement: () => void
  onClose: () => void
  onOpen: (panel: string) => void
}
export function StudyGuide({plan, onSave, onStart, onPlacement, onClose, onOpen}: Props) {
  const [draftPurpose, setPurpose] = useState<string>(purposeOf(plan?.purpose))
  const [draftGoal, setGoal] = useState(String(plan?.goal || 50))
  const [editing,setEditing] = useState(false)
  const [savedPlan,setSavedPlan] = useState<StudyPlan>()
  const p = savedPlan ?? plan
  if (!p) return <FullPanel title="Ajuda e plano de estudos" onClose={onClose}><p role="status">Carregando seu progresso…</p></FullPanel>
  const pending = p.steps.filter(s=>!s.done)
  const next = pending[0]
  const completed = p.steps.length - pending.length
  const budget = dailyMinutes(p.goal)
  const groups = sessions(pending,budget)
  const showSettings = () => {setPurpose(purposeOf(p.purpose));setGoal(String(p.goal || 50));setEditing(true)}
  return <FullPanel title="Ajuda e plano de estudos" onClose={onClose}>
    <div className="card">
      <h3>Seu roteiro de aprendizado</h3>
      <p>Não precisa adivinhar o que estudar. Seu plano acompanha a sequência de aulas e atividades já existentes, respeita seu nível e avança conforme você conclui cada etapa.</p>
      <p><strong>{PURPOSES[purposeOf(p.purpose)]}</strong> · {budget} min por sessão</p>
      <p className="note">{FOCUS[p.purpose] ?? FOCUS.grow}</p>
      <button className="btn alt" onClick={showSettings} type="button">{editing?'Editar objetivo':'Montar ou ajustar meu plano'}</button>
      {editing && <div style={{display:'grid',gap:10,marginTop:12}}>
        <label htmlFor="study-purpose">Qual é seu objetivo?</label>
        <select id="study-purpose" value={draftPurpose} onChange={e=>setPurpose(e.target.value)}>
          {PURPOSE_OPTIONS.map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
        <p className="lbl">Quanto tempo por sessão?</p>
        <Seg label="Tempo de estudo" value={draftGoal} options={GOALS} onChange={setGoal}/>
        <button type="button" className="btn" onClick={()=>{const updated=onSave(draftPurpose,Number(draftGoal));if(updated)setSavedPlan(updated);setEditing(false)}}>Salvar plano</button>
        <button type="button" className="linkbtn" onClick={()=>setEditing(false)}>Cancelar</button>
      </div>}
    </div>
    <div className="card">
      <h3>{p.world} · {p.level}</h3>
      <p>{completed} de {p.steps.length} etapas concluídas neste mundo</p>
      <progress style={{width:'100%'}} value={completed} max={p.steps.length} aria-label="Progresso do plano"/>
      {next ? <>
        <p className="lbl">Próxima atividade</p>
        <h3>{next.title}</h3>
        <p>{next.detail}</p>
        <p className="note">Cerca de {next.minutes} min · {next.kind === 'bau' ? 'Recompensa da trilha' : 'Prática guiada'}</p>
        <button type="button" className="btn" disabled={!next.available} onClick={()=>onStart(next.key)}>{next.kind==='bau'?'Abrir recompensa':next.kind==='aula'?'Começar próxima aula':'Continuar próxima atividade'}</button>
      </> : <p>Você concluiu este mundo! Continue praticando conversação, revisão ou entrevistas.</p>}
    </div>
    {groups.length>0&&<div className="card">
      <h3>Próximas sessões</h3>
      <p className="note">Estimativa de estudo, não um calendário obrigatório. As etapas seguintes serão liberadas conforme você progride.</p>
      {groups.map((group,i)=><details key={group[0].key} open={i===0}>
        <summary>Sessão {i+1} · ~{group.reduce((n,s)=>n+s.minutes,0)} min</summary>
        <ol style={{paddingLeft:22}}>
          {group.map(s=><li key={s.key} style={{margin:'8px 0'}}>{s.title} <small>· {s.minutes} min {s.key===next?.key?'· próxima':''}</small></li>)}
        </ol>
      </details>)}
    </div>}
    {completed>0&&<details className="card"><summary>Etapas concluídas ({completed})</summary><ul style={{paddingLeft:22}}>{p.steps.filter(s=>s.done).map(s=><li key={s.key}>{s.title}</li>)}</ul></details>}
    <div className="card">
      <h3>Complementar os estudos</h3>
      <button type="button" className="btn alt" onClick={()=>onOpen('challenge')}>Desafio de inglês em 90 dias</button>
      <button type="button" className="btn alt" onClick={onPlacement}>Descobrir meu nível de inglês</button>
      {p.purpose==='job'&&<button type="button" className="btn alt" onClick={()=>onOpen('interview')}>Treinar entrevista internacional</button>}
      <button type="button" className="btn alt" onClick={()=>onOpen('rehearsal')}>Ensaiar uma situação de trabalho</button>
      <button type="button" className="btn alt" onClick={()=>onOpen('tools')}>Praticar escrita e correção</button>
    </div>
    <div className="card">
      <h3>Como funciona?</h3>
      <details><summary>Por onde começo?</summary><p>Defina seu objetivo, faça o teste de nível se já tem conhecimentos e siga a próxima atividade do seu plano.</p></details>
      <details><summary>Como libero novas aulas?</summary><p>Conclua as atividades na ordem da trilha e vença o desafio final do mundo. O plano usa o mesmo progresso do tabuleiro.</p></details>
      <details><summary>Preciso concluir tudo no mesmo dia?</summary><p>Não. As sessões são sugestões. Pare quando precisar e retome de onde parou.</p></details>
    </div>
  </FullPanel>
}
