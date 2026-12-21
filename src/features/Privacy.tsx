import { useState } from 'react'
import { useConvex, useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { FullPanel, NeedLogin } from './common'
import { TERMS_VERSION } from '../../shared/privacy'
import { voiceDisabled, setVoiceDisabled } from '../gym/privacy-preferences'

const categories = ['mistakes','interviews','events','usage','league','certificates','billing','push','support'] as const
export function PrivacyPanel({authed,onClose,onLogin,onDelete,onDisablePush}:{authed:boolean;onClose:()=>void;onLogin:()=>void;onDelete:()=>void;onDisablePush:()=>Promise<void>}) {
  const convex=useConvex()
  const settings=useQuery(api.privacy.settings,authed?{}:'skip')
  const league=useMutation(api.privacy.setLeaguePrivate)
  const revoke=useMutation(api.privacy.revokeCertificate)
  const revokePush=useMutation(api.privacy.revokePush)
  const [busy,setBusy]=useState(false)
  const [status,setStatus]=useState('')
  const [voiceOff,setVoiceOff]=useState(voiceDisabled)
  async function run(task:()=>Promise<unknown>,success:string) {
    setBusy(true);setStatus('')
    try {await task();setStatus(success)} catch {setStatus('Não foi possível concluir. Tente novamente ou entre em contato com o suporte de privacidade.')} finally {setBusy(false)}
  }
  async function download() {
    await run(async()=>{
      const snapshot=await convex.query(api.privacy.exportAccount,{})
      const result:Record<string,unknown>={exportedAt:new Date().toISOString(),...snapshot}
      for(const kind of categories){
        const rows:unknown[]=[];let cursor:string|null=null
        for(;;){
          const page:{page:unknown[];isDone:boolean;continueCursor:string}=await convex.query(api.privacy.exportPage,{kind,paginationOpts:{cursor,numItems:50}})
          rows.push(...page.page)
          if(page.isDone)break
          if(!page.continueCursor||page.continueCursor===cursor)throw new Error('Incomplete export')
          cursor=page.continueCursor
        }
        result[kind]=rows
      }
      const blob=new Blob([JSON.stringify(result,null,2)],{type:'application/json'})
      const url=URL.createObjectURL(blob);const a=document.createElement('a')
      a.href=url;a.download='dev-english-meus-dados.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000)
    },'Exportação solicitada ao navegador. Guarde o arquivo em local seguro.')
  }
  return <FullPanel title="Meus dados e privacidade" onClose={onClose}>
    <div className="card">
      <h3>Seus direitos</h3>
      <p>Consulte o uso dos seus dados, solicite correções, informações sobre compartilhamento, portabilidade, oposição ou exclusão pelo canal de privacidade.</p>
      <p><a href="/privacidade.html" target="_blank" rel="noopener noreferrer">Política de privacidade</a> · <a href="/termos.html" target="_blank" rel="noopener noreferrer">Termos de uso</a></p>
      <a className="btn alt" href="mailto:everton.martins1995@gmail.com?subject=Dev%20English%20-%20Solicita%C3%A7%C3%A3o%20LGPD">Solicitar acesso ou correção</a>
      <p className="note">Não envie senha, documentos ou dados sensíveis sem necessidade. Podemos confirmar sua identidade antes de responder.</p>
    </div>
    <div className="card">
      <h3>Voz e microfone</h3>
      <label style={{display:'flex',alignItems:'center',gap:8}}><input type="checkbox" checked={voiceOff} disabled={busy} onChange={e=>{
        const disabled=e.target.checked
        void run(async()=>{try{await setVoiceDisabled(disabled)}finally{setVoiceOff(voiceDisabled())}},'Preferência de voz atualizada.')
      }}/> Desativar narração e voz gerada neste aparelho</label>
      <p className="note">Para revogar o microfone, use as permissões do site no navegador. Só grave quando desejar praticar. Ao enviar texto ou áudio para IA, evite dados pessoais, credenciais e informações confidenciais.</p>
    </div>
    <div className="card">
      <h3>Notificações</h3>
      <button type="button" className="btn alt" disabled={busy} onClick={()=>void run(async()=>{if(authed)await revokePush({});await onDisablePush()},authed?'Lembretes vinculados à conta removidos.':'Lembretes deste aparelho desativados.')}>Desativar lembretes{authed?' da conta':''}</button>
    </div>
    {!authed?<NeedLogin onLogin={onLogin} text="Entre para acessar os dados da sua conta e gerenciar a visibilidade."/>:settings&&<>
      <div className="card"><h3>Exportar meus dados</h3><p>Baixe um JSON com os dados da conta, progresso, exercícios guardados, entrevistas, uso, liga, certificados e referências de cobrança disponíveis no app. Para registros do Stripe ou dados de fornecedores, fale com o canal de privacidade.</p><button type="button" className="btn" disabled={busy} onClick={()=>void download()}>Baixar meus dados</button><p className="note">Versão dos termos: {settings.termsVersion??'não registrada'} {settings.termsAcceptedAt?'· '+new Date(settings.termsAcceptedAt).toLocaleDateString('pt-BR'):''}{settings.termsVersion!==TERMS_VERSION?' · versão atual disponível.':''}</p></div>
      <div className="card"><h3>Visibilidade na liga</h3><p>Você pode sair da classificação sem perder XP ou aulas. Ao voltar, a pontuação da liga começa nas novas atividades.</p><button type="button" className="btn alt" disabled={busy} onClick={()=>void run(()=>league({private:!settings.leaguePrivate}),settings.leaguePrivate?'Participação na liga habilitada.':'Participação na liga desativada.')}>{settings.leaguePrivate?'Participar da liga':'Ocultar minha participação na liga'}</button></div>
      <div className="card"><h3>Certificados públicos</h3><p>Quem possui o link de um certificado pode ver o nome informado. Você pode revogar o link a qualquer momento.</p>{settings.certificates.length===0?<p className="note">Nenhum certificado emitido.</p>:settings.certificates.map(c=><div key={c.id} style={{marginTop:12}}><p>{c.name} · Certificado {c.code}</p><button type="button" className="btn alt" disabled={busy} onClick={()=>{if(window.confirm('Revogar este certificado e invalidar seu link público?'))void run(()=>revoke({id:c.id}),'Certificado revogado.')}}>Revogar certificado</button></div>)}</div>
      <div className="card"><h3>Excluir conta</h3><p>A exclusão cancela a assinatura e remove os dados vinculados no aplicativo. Registros sujeitos a obrigações legais podem permanecer.</p><button className="linkdanger" type="button" onClick={onDelete}>Excluir minha conta e meus dados</button></div>
    </>}
    {status&&<p role="status" className="note">{status}</p>}
  </FullPanel>
}
