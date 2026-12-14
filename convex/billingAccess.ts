import { components } from './_generated/api'
import type { QueryCtx } from './_generated/server'
import { paidAccess, PREMIUM_OFFER, selectSubscription } from '../shared/billing'

export const STRIPE_API_VERSION = '2026-11-18.endive' as const
export function premiumPriceIds() {
  return [...new Set([process.env.STRIPE_PRICE_ID, ...(process.env.STRIPE_PREMIUM_PRICE_IDS ?? '').split(',')].filter((value): value is string => !!value && /^price_[a-zA-Z0-9_]+$/.test(value)))]
}
export const premiumDailyLimit = () => {
  const n = Number(process.env.AI_PREMIUM_DAILY_LIMIT ?? PREMIUM_OFFER.dailyLimit)
  return Number.isInteger(n) && n >= 40 && n <= 1000 ? n : PREMIUM_OFFER.dailyLimit
}
export function stripeConfigured() {
  return !!(process.env.STRIPE_SECRET_KEY && process.env.STRIPE_WEBHOOK_SECRET && /^price_[a-zA-Z0-9_]+$/.test(process.env.STRIPE_PRICE_ID ?? ''))
}
export function billingOrigin() {
  const url = new URL(process.env.SITE_URL || 'https://dev-english-br.vercel.app')
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Invalid application URL')
  return url.origin
}

export async function userBilling(ctx: Pick<QueryCtx, 'runQuery' | 'db'>, userId: string) {
  const priceIds = premiumPriceIds()
  if (!priceIds.length) return { subscription: null, customer: null, access: null }
  const subscriptions = await ctx.runQuery(components.stripe.public.listSubscriptionsByUserId, { userId, limit: 25 })
  const customer = await ctx.runQuery(components.stripe.public.getCustomerByUserId, { userId })
  const subscription = selectSubscription(subscriptions, userId, priceIds)
  const invoices = subscription ? await ctx.runQuery(components.stripe.public.listInvoices, { stripeCustomerId: subscription.stripeCustomerId, limit: 50 }) : []
  const periods = subscription ? await ctx.db.query('billingPeriods').withIndex('by_subscription', q => q.eq('subscriptionId', subscription.stripeSubscriptionId)).order('desc').take(50) : []
  const verified = new Map(periods.filter(p => p.userId === userId).map(p => [p.invoiceId, p.paidThrough]))
  return { subscription: subscription ?? null, customer, access: paidAccess(subscription, invoices.map(i => ({ ...i, paidThrough: verified.get(i.stripeInvoiceId) }))) }
}
