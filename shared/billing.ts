export type StripeSubscription = { stripeSubscriptionId: string; userId?: string; priceId: string; status: string; currentPeriodEnd: number; cancelAtPeriodEnd: boolean; cancelAt?: number; quantity?: number; metadata?: Record<string, unknown> }
export type StripeInvoice = { stripeInvoiceId?: string; stripeSubscriptionId?: string; status: string; amountDue: number; amountPaid: number; created: number; paidThrough?: number }
export type BillingSubscription = { status: string; activeUntil: number | null; periodEnd: number; cancelAtPeriodEnd: boolean; paid: boolean }
export type BillingPrice = { amount: number; currency: string; interval: 'month'; intervalCount: number }
export const PREMIUM_OFFER = { amount: 1499, currency: 'brl', interval: 'month' as const, intervalCount: 1, dailyLimit: 150, monthlyLimit: 1500 }
export type BillingStatus = {
  checkoutAvailable: boolean; configured: boolean; testMode: boolean; interested: boolean
  price: BillingPrice | null; subscription: BillingSubscription | null; canManage: boolean; dailyLimit: number; monthlyLimit?: number
}

const TERMINAL = new Set(['canceled', 'incomplete_expired'])
export const liveSubscription = (status: string) => !TERMINAL.has(status)

export function selectSubscription<T extends StripeSubscription>(subscriptions: T[], userId: string, priceIds: readonly string[]) {
  return subscriptions.filter(s => s.userId === userId && priceIds.includes(s.priceId) && s.metadata?.app === 'dev-english-premium')
    .sort((a, b) => Number(liveSubscription(b.status)) - Number(liveSubscription(a.status)) || b.currentPeriodEnd - a.currentPeriodEnd)[0]
}

// Access requires a signed-webhook subscription AND its latest confirmed paid invoice.
// A return URL, an unfinished Checkout or an old paid invoice never grants access.
export function paidAccess(subscription: StripeSubscription | undefined, invoices: StripeInvoice[], now = Date.now()): BillingSubscription | null {
  if (!subscription) return null
  const relevant = invoices.filter(i => i.stripeSubscriptionId === subscription.stripeSubscriptionId).sort((a, b) => b.created - a.created)
  const latest = relevant[0]
  const paid = !!latest && relevant.filter(i => i.created === latest.created).every(i => i.status === 'paid' && i.amountPaid >= i.amountDue && Number.isFinite(i.paidThrough) && i.paidThrough! > 0)
  const periodEnd = subscription.currentPeriodEnd * 1000
  const until = Math.min(periodEnd, (latest?.paidThrough ?? 0) * 1000, subscription.cancelAt ? subscription.cancelAt * 1000 : periodEnd)
  const active = subscription.status === 'active' && paid && (subscription.quantity ?? 1) === 1 && Number.isFinite(until) && until > now
  return { status: subscription.status, activeUntil: active ? until : null, periodEnd, cancelAtPeriodEnd: subscription.cancelAtPeriodEnd, paid }
}

export function safeStripeUrl(value: string, kind: 'checkout' | 'portal') {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password && url.hostname === (kind === 'checkout' ? 'checkout.stripe.com' : 'billing.stripe.com') } catch { return false }
}

export const formatBillingPrice = (price: BillingPrice) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: price.currency.toUpperCase() }).format(price.amount / 100)

export const billingError = (code: string) => ({
  UNAUTHENTICATED: 'Entre na sua conta para continuar.',
  NOT_CONFIGURED: 'As assinaturas ainda estão sendo configuradas. Nenhuma cobrança foi iniciada.',
  ALREADY_SUBSCRIBED: 'Você já tem uma assinatura. Use Gerenciar assinatura para consultar ou alterar o pagamento.',
  PENDING: 'Seu pagamento está aguardando confirmação. O acesso aparece aqui após a confirmação do Stripe.',
  BUSY: 'Já estamos preparando seu pagamento. Aguarde alguns instantes e tente novamente.',
  RATE_LIMIT: 'Você tentou abrir o pagamento muitas vezes. Aguarde alguns minutos.',
  EXPIRED: 'O link anterior expirou. Toque novamente em Assinar Premium para preparar outro.',
  ERROR: 'Não consegui abrir o Stripe agora. Tente novamente. Se já pagou, não faça outro pagamento: aguarde a confirmação.',
}[code] || 'Não consegui concluir agora. Tente novamente.')
