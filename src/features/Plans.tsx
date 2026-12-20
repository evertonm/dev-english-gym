import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAction, useMutation, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'
import type { BillingStatus } from '../../shared/billing'
import { billingError, formatBillingPrice, liveSubscription, PREMIUM_OFFER, safeStripeUrl } from '../../shared/billing'
import { FullPanel } from './common'
import { PaymentSupport } from './PaymentSupport'

type Props = { authed: boolean; onClose: () => void; onLogin: () => void }
type Quota = { used: number; limit: number; admin?: boolean; plan: string; resetsAt: number; premiumUntil: number | null; monthlyUsed?: number | null; monthlyLimit?: number | null; monthlyResetsAt?: number }
export type BillingServices = {
  checkout: () => Promise<{ ok: boolean; url?: string; code?: string }>
  portal: () => Promise<{ ok: boolean; url?: string; code?: string }>
  joinInterest: () => Promise<{ ok: boolean }>
  navigate?: (url: string) => void
}

export function PlansPanel(props: Props) {
  const quota = useQuery(api.ai.quota, props.authed ? {} : 'skip')
  const status = useQuery(api.billing.status, {})
  const checkout = useAction(api.billing.checkout)
  const portal = useAction(api.billing.portal)
  const refresh = useAction(api.billing.refreshOffer)
  const joinInterest = useMutation(api.account.joinPremiumInterest)
  useEffect(() => {
    if (props.authed && status?.configured && !status.price) void refresh({}).catch(() => undefined)
  }, [props.authed, status?.configured, !!status?.price, refresh])
  return <PlansView {...props} support={<PaymentSupport authed={props.authed} onLogin={props.onLogin}/>} status={status} quota={quota?.ok ? quota : null} services={{ checkout: () => checkout({}), portal: () => portal({}), joinInterest: () => joinInterest({}) }} />
}

export function PlansView({ authed, onClose, onLogin, status, quota, services, returned, support }: Props & { status?: BillingStatus; quota: Quota | null; services: BillingServices; returned?: string; support?: ReactNode }) {
  const [busy, setBusy] = useState('')
  const [registered, setRegistered] = useState(false)
  const [error, setError] = useState('')
  const [arrival] = useState(() => returned ?? new URLSearchParams(location.search).get('checkout'))
  useEffect(() => {
    if (location.hash !== '#pagamentos-ajuda') return
    const frame = requestAnimationFrame(()=>document.getElementById('pagamentos-ajuda')?.scrollIntoView({block:'start'}))
    return ()=>cancelAnimationFrame(frame)
  }, [])
  const alive = useRef(true)
  const pending = useRef(false)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const interested = registered || status?.interested
  const sub = status?.subscription
  const active = !!sub?.activeUntil && sub.activeUntil > Date.now()
  const subscribed = !!sub && liveSubscription(sub.status)

  async function openStripe(kind: 'checkout' | 'portal') {
    if (!authed) { onLogin(); return }
    if (pending.current) return
    pending.current = true; setBusy(kind); setError('')
    try {
      const result = await services[kind]()
      if (!alive.current) return
      if (!result.ok || !result.url) { setError(billingError(result.code || 'ERROR')); return }
      if (!safeStripeUrl(result.url, kind)) { setError(billingError('ERROR')); return }
      if (services.navigate) services.navigate(result.url)
      else location.assign(result.url)
    } catch { if (alive.current) setError(billingError('ERROR')) }
    finally { pending.current = false; if (alive.current) setBusy('') }
  }
  async function register() {
    if (!authed) { onLogin(); return }
    if (pending.current || interested) return
    pending.current = true; setBusy('interest'); setError('')
    try { const result = await services.joinInterest(); if (alive.current) { if (result.ok) setRegistered(true); else setError('Entre na sua conta para registrar seu interesse.') } }
    catch { if (alive.current) setError('Não consegui registrar agora. Tente novamente.') }
    finally { pending.current = false; if (alive.current) setBusy('') }
  }
  const date = (value: number) => new Date(value).toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' })

  return <FullPanel title="Planos e uso da IA" onClose={onClose}>
    <p className="note">A trilha, o tabuleiro e a revisão continuam disponíveis gratuitamente. Escolha mais prática com a IA quando precisar.</p>
    {!status && <p className="note" role="status">Carregando planos…</p>}
    {status?.testMode && <p className="practice-error" role="status">Ambiente de teste do Stripe. Estes pagamentos não cobram dinheiro real.</p>}
    {arrival === 'success' && <section className="card" role="status"><h3>{active ? 'Seu Premium está ativo' : 'Aguardando confirmação do pagamento'}</h3><p>{active ? 'O pagamento foi confirmado e sua cota já foi atualizada.' : 'Se você concluiu o pagamento no Stripe, aguarde a confirmação. Seu acesso será atualizado aqui. Evite iniciar outro pagamento enquanto isso.'}</p></section>}
    {arrival === 'canceled' && <p className="note" role="status">Você voltou do checkout. O acesso Premium será liberado somente depois de um pagamento confirmado.</p>}
    {quota && <section className="card" aria-label="Seu acesso atual"><h3>{quota.plan === 'premium' ? 'Seu acesso Premium' : 'Seu acesso gratuito'}</h3><p>{quota.admin ? 'Conta administradora' : Math.max(0, quota.limit - quota.used) + ' de ' + quota.limit + ' mensagens disponíveis hoje'}</p><small>Próxima renovação da cota: {new Date(quota.resetsAt).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}, horário de Brasília.</small>{quota.premiumUntil && <small>Premium disponível até {date(quota.premiumUntil)}.</small>}</section>}
    {sub && subscribed && <section className="card" aria-label="Sua assinatura"><h3>{active ? 'Assinatura Premium' : sub.status === 'past_due' || sub.status === 'unpaid' ? 'Pagamento pendente' : 'Assinatura aguardando confirmação'}</h3><p>{active && sub.cancelAtPeriodEnd ? 'A renovação está cancelada. Seu acesso continua até ' + date(sub.activeUntil!) + '.' : active ? 'Seu período atual vai até ' + date(sub.activeUntil!) + '.' : 'O Premium precisa de uma assinatura ativa com pagamento confirmado. Consulte sua cobrança no portal do Stripe.'}</p>{status?.canManage && <button className="btn alt" type="button" disabled={!!busy} onClick={() => void openStripe('portal')}>{busy === 'portal' ? 'Abrindo Stripe…' : 'Gerenciar assinatura'}</button>}</section>}
    <div className="plan-grid">
      <section className="card plan-card"><span className="learning-eyebrow">Disponível agora</span><h3>Gratuito</h3><p className="plan-price">R$ 0</p><ul><li>Trilha, mundos, missões e revisão dos erros.</li><li>10 mensagens de IA por dia ao criar a conta.</li><li>A cota aumenta com sua patente, até 40 por dia, além de bônus por convite.</li><li>Conversação, ensaios, ajuda para formular e feedback usam a mesma cota.</li></ul>{!authed && <button className="btn" type="button" onClick={onLogin}>Criar conta grátis</button>}</section>
      <section className="card plan-card"><span className="learning-eyebrow">{status?.checkoutAvailable ? 'Mais prática' : 'Em preparação'}</span><h3>Premium</h3><p className="plan-price">{formatBillingPrice(status?.price ?? PREMIUM_OFFER)}<small> / mês</small></p>
        <ul><li>Até {status?.dailyLimit ?? PREMIUM_OFFER.dailyLimit} mensagens de IA por dia, com {status?.monthlyLimit ?? PREMIUM_OFFER.monthlyLimit} por mês-calendário (UTC).</li><li>Ensaios personalizados, conversas e feedback na mesma cota.</li><li>Todo o conteúdo do plano gratuito.</li><li>Gerencie cartão, faturas e cancelamento no Stripe.</li></ul>
        {status?.checkoutAvailable ? <><p className="note">Assinatura mensal com renovação automática. O preço e as condições aparecem antes da confirmação no Stripe. Você pode cancelar a renovação pelo portal.</p>{!subscribed && <button className="btn" type="button" disabled={!!busy} onClick={() => void openStripe('checkout')}>{busy === 'checkout' ? 'Preparando pagamento…' : authed ? status.testMode ? 'Testar assinatura Premium' : 'Assinar Premium' : 'Entrar para assinar'}</button>}</> : <><p className="note">As assinaturas abrem em breve. Nenhuma cobrança pode ser iniciada por esta tela enquanto a configuração não estiver concluída.</p><button className="btn alt" type="button" disabled={!!busy || interested} onClick={() => void register()}>{interested ? 'Interesse registrado' : busy === 'interest' ? 'Registrando…' : 'Tenho interesse no Premium'}</button>{interested && <p className="note" role="status">Registramos seu interesse nesta conta. Isso não é uma assinatura e não gera cobrança.</p>}</>}
      </section>
    </div>
    {status?.canManage && !subscribed && <button className="btn alt" type="button" disabled={!!busy} onClick={() => void openStripe('portal')}>{busy === 'portal' ? 'Abrindo Stripe…' : 'Consultar cobranças no Stripe'}</button>}
    {error && <p role="alert" className="practice-error">{error}</p>}
    <div className="card"><h3>O que usa uma mensagem?</h3><p>Uma resposta da IA, uma preparação de ensaio, uma ajuda “Como digo isso?”, uma correção ou um feedback. Falhas do provedor e respostas inválidas nos novos recursos não descontam sua cota.</p><p>O Premium tem limite mensal por mês-calendário UTC; o uso anterior à assinatura no mesmo mês é contabilizado. O saldo não acumula.</p><p>Revisar frases guardadas e comparar sua escrita com um exemplo não usa IA. A voz tem um limite de uso separado. Também existe um limite diário para o app inteiro.</p></div>
    {quota?.monthlyLimit && <section className="card"><h3>Franquia mensal</h3><p>{Math.max(0,quota.monthlyLimit-(quota.monthlyUsed??0))} de {quota.monthlyLimit} mensagens restantes no mês. Uso anterior à assinatura neste mês também conta.</p><p className="note">O limite geral de disponibilidade do serviço continua aplicável.</p></section>}
    {support}
    <p className="note"><a href="/termos.html" target="_blank" rel="noopener">Termos de uso</a> · <a href="/privacidade.html" target="_blank" rel="noopener">Privacidade</a> · <a href="#pagamentos-ajuda">Ajuda com pagamentos e reembolsos</a></p>
  </FullPanel>
}
