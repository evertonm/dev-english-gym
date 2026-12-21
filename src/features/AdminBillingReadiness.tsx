import { useState } from 'react'
import { useAction, useQuery } from 'convex/react'
import { api } from '../../convex/_generated/api'

export function AdminBillingReadiness() {
  const info = useQuery(api.billing.adminReadiness, {})
  const validate = useAction(api.billing.validateReadiness)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  if (info === undefined) return null
  if (info === null) return <section className="adm-card wide"><h2>Stripe · cobrança real</h2><p className="adm-note">Acesse com um e-mail de administrador verificado para consultar as configurações.</p></section>
  const checks: [string, boolean][] = [
    ['STRIPE_SECRET_KEY · formato válido', info.secret],
    ['Chave de produção (live)', info.live],
    ['STRIPE_WEBHOOK_SECRET · formato válido', info.webhook],
    ['STRIPE_PRICE_ID · formato válido', info.price],
    ['Preço mensal de R$ 14,99 validado no Stripe live', info.catalog],
    ['SITE_URL · dev-english.com', info.originOk],
    ['STRIPE_CHECKOUT_ENABLED = true', info.enabled],
  ]
  const ready = checks.every(([, ok]) => ok)
  async function run() {
    setBusy(true)
    setMessage('')
    try { const result = await validate({}); setMessage(result.ok ? 'Preço de produção validado agora. Nenhuma cobrança realizada.' : 'Não foi possível validar o preço. Confira as credenciais e o produto no Stripe.') }
    catch { setMessage('Falha ao consultar Stripe. Tente novamente.') }
    finally { setBusy(false) }
  }
  return <section className="adm-card wide">
    <h2>Stripe · cobrança real</h2>
    <p className="adm-note">{ready ? 'Configurações locais e catálogo conferidos.' : 'Há configurações pendentes ou ainda não validadas.'} As chaves permanecem no Convex de produção.</p>
    <ul style={{ listStyle: 'none', padding: 0, lineHeight: 2 }}>
      {checks.map(([label, ok]) => <li key={label}><b>{ok ? '✓ OK' : '⚠ Pendente'}</b> · {label}</li>)}
    </ul>
    <button type="button" className="btn" disabled={busy || !info.live || !info.price || !info.webhook} onClick={run}>{busy ? 'Consultando…' : 'Validar preço no Stripe'}</button>
    {info.lastValidated && <p className="adm-note">Última validação registrada: {new Date(info.lastValidated).toLocaleString('pt-BR')}</p>}
    {message && <p role="status">{message}</p>}
    <p className="adm-note">Esta verificação não confirma a ativação da conta, a entrega de webhooks ou uma transação real. Confira esses itens no Stripe antes de habilitar o checkout. Atualize a página após editar as variáveis.</p>
  </section>
}
