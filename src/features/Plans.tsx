import { useState } from 'react'
import { useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import { FullPanel } from './common'

export function PlansPanel({ authed, onClose, onLogin }: { authed: boolean; onClose: () => void; onLogin: () => void }) {
  const quota = useQuery(api.ai.quota, authed ? {} : 'skip')
  const status = useQuery(api.account.premiumStatus, authed ? {} : 'skip')
  const join = useMutation(api.account.joinPremiumInterest)
  const [busy, setBusy] = useState(false)
  const [registered, setRegistered] = useState(false)
  const [error, setError] = useState('')
  const access = quota?.ok ? quota : null
  const interested = registered || status?.interested
  async function register() {
    if (!authed) { onLogin(); return }
    if (busy || interested) return
    setBusy(true); setError('')
    try {
      const result = await join({})
      if (result.ok) setRegistered(true)
      else setError('Entre na sua conta para registrar seu interesse.')
    } catch { setError('Não consegui registrar agora. Tente novamente.') }
    finally { setBusy(false) }
  }
  return <FullPanel title="Planos e uso da IA" onClose={onClose}>
    <p className="note">A trilha, o tabuleiro e a revisão continuam disponíveis gratuitamente. As ações com IA usam uma cota diária compartilhada.</p>
    {access && <section className="card" aria-label="Seu acesso atual"><h3>{access.plan === 'premium' ? 'Seu acesso Premium' : 'Seu acesso gratuito'}</h3><p>{access.admin ? 'Conta administradora' : `${Math.max(0, access.limit - access.used)} de ${access.limit} mensagens disponíveis hoje`}</p><small>Próxima renovação: {new Date(access.resetsAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}, horário de Brasília.</small>{access.premiumUntil && <small>Premium disponível até {new Date(access.premiumUntil).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })}.</small>}</section>}
    <div className="plan-grid">
      <section className="card plan-card"><span className="learning-eyebrow">Disponível agora</span><h3>Gratuito</h3><p className="plan-price">R$ 0</p><ul><li>Trilha, mundos, missões e revisão dos erros.</li><li>10 mensagens de IA por dia ao criar a conta.</li><li>A cota aumenta com sua patente, até 40 por dia, além de bônus por convite.</li><li>Conversação, ensaios, ajuda para formular e feedback usam a mesma cota.</li></ul>{!authed && <button className="btn" type="button" onClick={onLogin}>Criar conta grátis</button>}</section>
      <section className="card plan-card"><span className="learning-eyebrow">Em preparação</span><h3>Premium</h3><p>Mais espaço para praticar com a IA.</p><p className="note">Preço, cota e forma de pagamento serão apresentados antes da abertura das assinaturas.</p><button className="btn alt" type="button" disabled={busy || interested} onClick={() => void register()}>{interested ? 'Interesse registrado' : busy ? 'Registrando…' : 'Tenho interesse no Premium'}</button>{interested && <p className="note" role="status">Registramos seu interesse nesta conta. Isso não é uma assinatura e não gera cobrança.</p>}</section>
    </div>
    {error && <p role="alert" className="practice-error">{error}</p>}
    <div className="card"><h3>O que usa uma mensagem?</h3><p>Uma resposta da IA, uma preparação de ensaio, uma ajuda “Como digo isso?”, uma correção ou um feedback. Falhas do provedor e respostas inválidas nos novos recursos não descontam sua cota.</p><p>Revisar frases guardadas e comparar sua escrita com um exemplo não usa IA. A voz tem um limite de uso separado. Também existe um limite diário para o app inteiro.</p></div>
  </FullPanel>
}
