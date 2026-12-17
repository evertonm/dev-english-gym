import { useState, type FormEvent } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { Id } from '../../convex/_generated/dataModel'

const subjects:Record<string,string>={refund:'Solicitar reembolso',cancel:'Cancelamento',charge:'Cobrança indevida ou duplicada',payment:'Problema com pagamento',other:'Outra dúvida'}
const statuses={open:'Recebido',review:'Em análise',closed:'Concluído'} as const
type Status=keyof typeof statuses
const date=(t:number)=>new Date(t).toLocaleString('pt-BR')

export function PaymentSupport({authed,onLogin}:{authed:boolean;onLogin:()=>void}){
  const submit=useMutation(api.account.submitPaymentSupport)
  const tickets=useQuery(api.account.myPaymentSupport,authed?{}:'skip')
  const [busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('')
  async function send(e:FormEvent<HTMLFormElement>){
    e.preventDefault();if(busy)return
    const form=e.currentTarget,fd=new FormData(form)
    setBusy(true);setError('');setNotice('')
    try{
      const t=await submit({email:String(fd.get('email')??''),phone:String(fd.get('phone')??''),subject:String(fd.get('subject')??''),message:String(fd.get('message')??'')})
      form.reset();setNotice('Solicitação recebida! Protocolo: '+t.id+'. Acompanhe a resposta abaixo.')
    }catch{setError('Não foi possível enviar. Confira os campos ou tente mais tarde. Limite de cinco solicitações por dia. Você também pode usar o e-mail de atendimento.')}finally{setBusy(false)}
  }
  return <section className="card" id="pagamentos-ajuda" style={{marginTop:16}}>
    <h3>Ajuda com pagamentos e reembolsos</h3>
    <p>Você pode consultar faturas, atualizar seu cartão e cancelar a renovação em Gerenciar assinatura. Cancelar a renovação não significa solicitar reembolso.</p>
    <details><summary>Como solicitar reembolso?</summary><p>Em contratações online, o direito de arrependimento é de sete dias a partir da contratação ou do recebimento do serviço, conforme o art. 49 do CDC. Outras situações serão analisadas conforme os direitos aplicáveis. Envie a solicitação pelo formulário ou por e-mail; o prazo de registro é considerado a partir do recebimento.</p></details>
    <details><summary>Quando recebo o dinheiro?</summary><p>Após a aprovação e o processamento do reembolso no meio de pagamento, o prazo de crédito depende da instituição financeira. O envio do formulário não confirma a devolução.</p></details>
    <details><summary>Não consigo entrar na minha conta</summary><p>Envie sua solicitação para <a href="mailto:everton.martins1995@gmail.com">everton.martins1995@gmail.com</a>. Não é necessário ter acesso à conta para exercer seus direitos.</p></details>
    <p className="note">Acompanhe seu protocolo aqui. Nunca informe senha, número completo de cartão ou código de segurança. O telefone é opcional e será usado somente para atendimento.</p>
    {!authed?<button type="button" className="btn alt" onClick={onLogin}>Entrar para abrir solicitação</button>:<>
      <form onSubmit={send} style={{display:'grid',gap:10,marginTop:12}}>
        <label>Seu e-mail de contato<input name="email" type="email" required maxLength={254} autoCorrect="off" spellCheck={false} autoCapitalize="none" /></label>
        <label>Telefone / WhatsApp (opcional)<input name="phone" type="tel" maxLength={30} placeholder="(48) 99999-9999" autoCorrect="off" spellCheck={false}/></label>
        <label>Assunto<select name="subject">{Object.entries(subjects).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>
        <label>Descreva sua solicitação<textarea name="message" rows={5} required maxLength={2000} placeholder="Informe a data e o motivo. Não envie dados de cartão." autoCorrect="off" spellCheck={false} autoCapitalize="none"/></label>
        <p className="note">Dados usados para atender a solicitação. Consulte nossa <a href="/privacidade.html">política de privacidade</a>.</p>
        <button className="btn" disabled={busy} type="submit">{busy?'Enviando…':'Enviar solicitação'}</button>
      </form>
      {notice&&<p role="status">{notice}</p>}{error&&<p role="alert">{error}</p>}
      <h3 style={{marginTop:24}}>Minhas solicitações</h3>
      {tickets===undefined?<p>Carregando…</p>:tickets.length===0?<p className="note">Nenhuma solicitação registrada.</p>:tickets.map(t=><details key={t._id}><summary>{subjects[t.subject]??t.subject} · {statuses[t.status]} · {date(t.createdAt)}</summary><p>Protocolo: {t._id}</p><p style={{whiteSpace:'pre-wrap'}}>{t.message}</p>{t.reply&&<p style={{whiteSpace:'pre-wrap'}}>Resposta: {t.reply}</p>}</details>)}
    </>}
    <p className="note">Canal alternativo: <a href="mailto:everton.martins1995@gmail.com">Enviar e-mail ao atendimento</a>.</p>
  </section>
}

export function AdminPaymentSupport(){
  const [status,setStatus]=useState<Status>('open')
  const tickets=useQuery(api.account.adminPaymentSupport,{status})
  const update=useMutation(api.account.updatePaymentSupport)
  const [busy,setBusy]=useState<string>(''),[error,setError]=useState('')
  async function save(e:FormEvent<HTMLFormElement>,id:Id<'supportTickets'>){
    e.preventDefault();if(busy)return
    const fd=new FormData(e.currentTarget);setBusy(id);setError('')
    try{await update({id,status:String(fd.get('status')) as Status,reply:String(fd.get('reply')??'')})}catch{setError('Não foi possível atualizar. Verifique seu acesso.')}finally{setBusy('')}
  }
  return <section className="adm-card wide"><h2>Solicitações de pagamentos e reembolsos</h2>
    <p className="adm-note">Atendimento privado. O protocolo e a resposta ficam disponíveis ao aluno. Reembolsos e cancelamentos financeiros são processados separadamente no Stripe.</p>
    <div className="adm-pills">{Object.entries(statuses).map(([k,label])=><button type="button" key={k} aria-pressed={status===k} onClick={()=>setStatus(k as Status)}>{label}</button>)}</div>
    {tickets===null?<p>Para proteger os contatos, use uma conta administradora com e-mail verificado e sem acesso por senha não verificada.</p>:tickets===undefined?<p>Carregando…</p>:tickets.length===0?<p>Nenhuma solicitação neste status.</p>:tickets.map(t=><details key={t._id} style={{borderBottom:'1px solid #8094b344',padding:'12px 0'}}><summary>{subjects[t.subject]??t.subject} · {date(t.createdAt)} · {t.email}</summary>
      <p>Protocolo: {t._id}</p><p>Contato: {t.email} · {t.phone||'Telefone não informado'}</p><p style={{whiteSpace:'pre-wrap'}}>{t.message}</p>
      <form onSubmit={e=>void save(e,t._id)} style={{display:'grid',gap:8}}>
        <label>Status<select name="status" defaultValue={t.status}>{Object.entries(statuses).map(([k,label])=><option key={k} value={k}>{label}</option>)}</select></label>
        <label>Resposta ao aluno<textarea name="reply" rows={4} defaultValue={t.reply??''} maxLength={3000}/></label>
        <button className="adm-close" type="submit" disabled={!!busy}>{busy===t._id?'Salvando…':'Salvar atendimento'}</button>
      </form>
    </details>)}
    {error&&<p role="alert">{error}</p>}
    <p className="adm-note">Até 50 solicitações por status, mais antigas primeiro.</p>
  </section>
}
