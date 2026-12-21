import Stripe from 'stripe'
import { StripeSubscriptions } from '@convex-dev/stripe'
import type { GenericActionCtx, GenericDataModel } from 'convex/server'
import { getAuthUserId } from '@convex-dev/auth/server'
import { v } from 'convex/values'
import { action, internalAction, internalMutation, internalQuery, query } from './_generated/server'
import { components, internal } from './_generated/api'
import type { Id } from './_generated/dataModel'
import type { BillingStatus } from '../shared/billing'
import { liveSubscription, PREMIUM_OFFER, safeStripeUrl } from '../shared/billing'
import { billingOrigin, premiumDailyLimit, premiumPriceIds, stripeConfigured, STRIPE_API_VERSION, userBilling } from './billingAccess'

import { isAdmin } from './admin'

type LinkResult = { ok: true; url: string } | { ok: false; code: string }
const sdk = () => new Stripe(process.env.STRIPE_SECRET_KEY!, { apiVersion: STRIPE_API_VERSION, httpClient: Stripe.createFetchHttpClient(), timeout: 12000, maxNetworkRetries: 1 })
const client = () => new StripeSubscriptions(components.stripe, { apiVersion: STRIPE_API_VERSION })
const testMode = () => (process.env.STRIPE_SECRET_KEY ?? '').includes('_test_')

export const recordPaidPeriod = internalMutation({
  args: { userId: v.string(), subscriptionId: v.string(), invoiceId: v.string(), paidThrough: v.number() },
  handler: async (ctx, args) => {
    const userId = ctx.db.normalizeId('users', args.userId)
    if (!userId || !await ctx.db.get(userId) || !Number.isFinite(args.paidThrough) || args.paidThrough <= 0) return
    const existing = await ctx.db.query('billingPeriods').withIndex('by_invoice', q => q.eq('invoiceId', args.invoiceId)).unique()
    if (!existing) await ctx.db.insert('billingPeriods', { ...args, userId })
  },
})

// Called only by the signature-verified route, after the official component syncs.
// Store the paid line's actual coverage, so a renewal arriving out of order cannot
// extend access using the previous month's payment.
export async function handlePaidInvoice(ctx: GenericActionCtx<GenericDataModel>, event: Stripe.InvoicePaidEvent) {
  const invoice = event.data.object
  if (invoice.status !== 'paid' || invoice.amount_paid < invoice.amount_due) return
  const subscription = invoice.parent?.subscription_details?.subscription ?? (invoice as unknown as { subscription?: string }).subscription
  const subscriptionId = typeof subscription === 'string' ? subscription : subscription?.id
  const customerId = typeof invoice.customer === 'string' ? invoice.customer : invoice.customer?.id
  if (!subscriptionId || !customerId) return
  const customer = await ctx.runQuery(components.stripe.public.getCustomer, { stripeCustomerId: customerId })
  if (!customer?.userId || customer.deleted) return
  const lines = invoice.lines.data.filter(line => {
    const raw = line.pricing?.price_details?.price ?? (line as unknown as { price?: { id: string } }).price?.id
    const priceId = typeof raw === 'string' ? raw : raw?.id
    return !!priceId && premiumPriceIds().includes(priceId)
  })
  const paidThrough = Math.max(0, ...lines.map(line => line.period.end))
  if (paidThrough) await ctx.runMutation(internal.billing.recordPaidPeriod, { userId: customer.userId, subscriptionId, invoiceId: invoice.id, paidThrough })
}

export const status = query({
  args: {},
  handler: async (ctx): Promise<BillingStatus> => {
    const userId = await getAuthUserId(ctx)
    const user = userId ? await ctx.db.get(userId) : null
    const priceId = process.env.STRIPE_PRICE_ID
    const catalog = priceId ? await ctx.db.query('stripeCatalog').withIndex('by_price', q => q.eq('priceId', priceId)).unique() : null
    const valid = !!catalog && catalog.livemode !== testMode() && catalog.amount === PREMIUM_OFFER.amount && catalog.currency === PREMIUM_OFFER.currency && catalog.intervalCount === 1
    const billing = userId ? await userBilling(ctx, userId) : null
    const customer = userId && !billing?.customer ? await ctx.runQuery(components.stripe.public.getCustomerByUserId, { userId }) : billing?.customer
    const configured = stripeConfigured()
    return {
      configured, testMode: !!catalog && !catalog.livemode, interested: !!user?.premiumInterestAt,
      checkoutAvailable: configured && valid && process.env.STRIPE_CHECKOUT_ENABLED === 'true',
      price: valid && catalog ? { amount: catalog.amount, currency: catalog.currency, interval: 'month', intervalCount: catalog.intervalCount } : null,
      subscription: billing?.access ?? null,
      canManage: !!(customer && !customer.deleted && process.env.STRIPE_SECRET_KEY), dailyLimit: premiumDailyLimit(), monthlyLimit: PREMIUM_OFFER.monthlyLimit,
    }
  },
})

export const accountSnapshot = internalQuery({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId)
    if (!user) return null
    return { email: user.email, ...(await userBilling(ctx, userId)) }
  },
})

export const catalog = internalQuery({
  args: {},
  handler: async ctx => {
    const id = process.env.STRIPE_PRICE_ID
    return id ? await ctx.db.query('stripeCatalog').withIndex('by_price', q => q.eq('priceId', id)).unique() : null
  },
})
export const saveCatalog = internalMutation({
  args: { priceId: v.string(), amount: v.number(), currency: v.string(), intervalCount: v.number(), livemode: v.boolean() },
  handler: async (ctx, args) => {
    const existing = await ctx.db.query('stripeCatalog').withIndex('by_price', q => q.eq('priceId', args.priceId)).unique()
    const value = { ...args, validatedAt: Date.now() }
    if (existing) await ctx.db.patch(existing._id, value)
    else await ctx.db.insert('stripeCatalog', value)
  },
})

async function stripePrice() {
  const price = await sdk().prices.retrieve(process.env.STRIPE_PRICE_ID!, { expand: ['product'] })
  if (!price.active || price.type !== 'recurring' || price.currency !== PREMIUM_OFFER.currency || price.unit_amount !== PREMIUM_OFFER.amount || price.recurring?.interval !== PREMIUM_OFFER.interval || price.recurring.interval_count !== 1 || typeof price.product === 'string' || price.product.deleted || !price.product.active || price.livemode === testMode()) throw new Error('Unsupported Premium price')
  return price
}

export const syncCatalog = internalAction({
  args: {},
  handler: async (ctx): Promise<{ ok: boolean }> => {
    if (!stripeConfigured()) return { ok: false }
    const price = await stripePrice()
    await ctx.runMutation(internal.billing.saveCatalog, { priceId: price.id, amount: price.unit_amount!, currency: price.currency, intervalCount: 1, livemode: price.livemode })
    return { ok: true }
  },
})

export const refreshOffer = action({
  args: {},
  handler: async (ctx): Promise<{ ok: boolean }> => {
    if (!await getAuthUserId(ctx) || !stripeConfigured()) return { ok: false }
    const cached = await ctx.runQuery(internal.billing.catalog, {})
    if (cached && cached.livemode !== testMode() && Date.now() - cached.validatedAt < 86_400_000) return { ok: true }
    try { return await ctx.runAction(internal.billing.syncCatalog, {}) } catch { return { ok: false } }
  },
})

export const reserveCheckout = internalMutation({
  args: { userId: v.id('users'), nonce: v.string() },
  handler: async (ctx, { userId, nonce }) => {
    const now = Date.now()
    if (!await ctx.db.get(userId)) return { ok: false as const, code: 'UNAUTHENTICATED' }
    const row = await ctx.db.query('billingAttempts').withIndex('by_user', q => q.eq('userId', userId)).unique()
    if (row?.deletionPending) return { ok: false as const, code: 'UNAUTHENTICATED' }
    if (row && row.lockUntil > now) return { ok: false as const, code: 'BUSY' }
    const sameWindow = row && now - row.windowStart < 600_000
    if (sameWindow && row.attempts >= 10) return { ok: false as const, code: 'RATE_LIMIT' }
    const attempts = sameWindow ? row.attempts + 1 : 1
    const windowStart = sameWindow ? row.windowStart : now
    if (row && row.expiresAt > now) {
      await ctx.db.patch(row._id, { lockUntil: now + 60_000, attempts, windowStart })
      return { ok: true as const, nonce: row.nonce, expiresAt: row.expiresAt, sessionId: row.sessionId }
    }
    const value = { userId, nonce, createdAt: now, expiresAt: now + 35 * 60_000, windowStart, attempts, lockUntil: now + 60_000 }
    if (row) await ctx.db.replace(row._id, value)
    else await ctx.db.insert('billingAttempts', value)
    return { ok: true as const, nonce, expiresAt: value.expiresAt, sessionId: undefined }
  },
})

export const finishCheckout = internalMutation({
  args: { userId: v.id('users'), nonce: v.string(), sessionId: v.optional(v.string()), url: v.optional(v.string()), customerId: v.optional(v.string()), expired: v.optional(v.boolean()) },
  handler: async (ctx, args): Promise<boolean> => {
    const row = await ctx.db.query('billingAttempts').withIndex('by_user', q => q.eq('userId', args.userId)).unique()
    if (!row || row.nonce !== args.nonce || row.deletionPending || !await ctx.db.get(args.userId)) return false
    await ctx.db.patch(row._id, { lockUntil: 0, ...(args.expired ? { expiresAt: 0 } : {}), ...(args.sessionId && args.url && args.customerId ? { sessionId: args.sessionId, url: args.url, customerId: args.customerId } : {}) })
    return true
  },
})

export const checkout = action({
  args: {},
  handler: async (ctx): Promise<LinkResult> => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false, code: 'UNAUTHENTICATED' }
    if (!stripeConfigured() || process.env.STRIPE_CHECKOUT_ENABLED !== 'true') return { ok: false, code: 'NOT_CONFIGURED' }
    const account = await ctx.runQuery(internal.billing.accountSnapshot, { userId })
    if (!account) return { ok: false, code: 'UNAUTHENTICATED' }
    if (account.subscription && liveSubscription(account.subscription.status)) return { ok: false, code: 'ALREADY_SUBSCRIBED' }
    const reserved = await ctx.runMutation(internal.billing.reserveCheckout, { userId, nonce: crypto.randomUUID() })
    if (!reserved.ok) return reserved
    const stripe = sdk()
    try {
      const price = await stripePrice()
      const customer = await client().getOrCreateCustomer(ctx, { userId, email: account.email, matchByEmail: false })
      if (reserved.sessionId) {
        const session = await stripe.checkout.sessions.retrieve(reserved.sessionId, { expand: ['line_items'] })
        if (session.customer !== customer.customerId || session.client_reference_id !== userId) throw new Error('Checkout owner mismatch')
        if (session.status === 'complete') return { ok: false, code: 'PENDING' }
        if (session.status === 'open' && session.line_items?.data[0]?.price?.id === price.id && session.url && safeStripeUrl(session.url, 'checkout')) return { ok: true, url: session.url }
        if (session.status === 'open') await stripe.checkout.sessions.expire(session.id)
        await ctx.runMutation(internal.billing.finishCheckout, { userId, nonce: reserved.nonce, expired: true })
        return { ok: false, code: 'EXPIRED' }
      }
      // Also read Stripe itself: a just-paid subscription can precede its webhook.
      const existing = await stripe.subscriptions.list({ customer: customer.customerId, status: 'all', limit: 100 })
      if (existing.data.some(s => s.metadata.app === 'dev-english-premium' && liveSubscription(s.status) && s.items.data.some(item => premiumPriceIds().includes(item.price.id)))) return { ok: false, code: 'ALREADY_SUBSCRIBED' }
      const url = billingOrigin() + '/app/planos'
      const session = await stripe.checkout.sessions.create({
        mode: 'subscription', customer: customer.customerId, line_items: [{ price: price.id, quantity: 1 }],
        client_reference_id: userId, metadata: { app: 'dev-english-premium', userId },
        subscription_data: { metadata: { app: 'dev-english-premium', userId } },
        success_url: url + '?checkout=success', cancel_url: url + '?checkout=canceled', locale: 'pt-BR',
        expires_at: Math.floor(reserved.expiresAt / 1000), allowed_payment_method_types: ['card'],
        adaptive_pricing: { enabled: false },
      }, { idempotencyKey: 'dev-english-checkout-' + reserved.nonce })
      if (!session.url || !safeStripeUrl(session.url, 'checkout')) throw new Error('Invalid checkout URL')
      const accepted = await ctx.runMutation(internal.billing.finishCheckout, { userId, nonce: reserved.nonce, sessionId: session.id, url: session.url, customerId: customer.customerId })
      if (!accepted) { await stripe.checkout.sessions.expire(session.id); return { ok: false, code: 'UNAUTHENTICATED' } }
      return { ok: true, url: session.url }
    } catch { console.warn('Stripe checkout could not be prepared'); return { ok: false, code: 'ERROR' } }
    finally { await ctx.runMutation(internal.billing.finishCheckout, { userId, nonce: reserved.nonce }) }
  },
})

export const portal = action({
  args: {},
  handler: async (ctx): Promise<LinkResult> => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false, code: 'UNAUTHENTICATED' }
    if (!process.env.STRIPE_SECRET_KEY) return { ok: false, code: 'NOT_CONFIGURED' }
    const customer = await ctx.runQuery(components.stripe.public.getCustomerByUserId, { userId })
    if (!customer || customer.deleted) return { ok: false, code: 'NOT_CONFIGURED' }
    try {
      const session = await sdk().billingPortal.sessions.create({ customer: customer.stripeCustomerId, return_url: billingOrigin() + '/app/planos', locale: 'pt-BR', ...(process.env.STRIPE_PORTAL_CONFIG_ID ? { configuration: process.env.STRIPE_PORTAL_CONFIG_ID } : {}) })
      return safeStripeUrl(session.url, 'portal') ? { ok: true, url: session.url } : { ok: false, code: 'ERROR' }
    } catch { console.warn('Stripe customer portal could not be opened'); return { ok: false, code: 'ERROR' } }
  },
})

export const beginDeletion = internalMutation({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => {
    const row = await ctx.db.query('billingAttempts').withIndex('by_user', q => q.eq('userId', userId)).unique()
    if (row) await ctx.db.patch(row._id, { deletionPending: true })
    else await ctx.db.insert('billingAttempts', { userId, nonce: 'deletion', createdAt: Date.now(), expiresAt: 0, windowStart: 0, attempts: 0, lockUntil: 0, deletionPending: true })
  },
})

export const cancelDeletion = internalMutation({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => {
    const row = await ctx.db.query('billingAttempts').withIndex('by_user', q => q.eq('userId', userId)).unique()
    if (row) await ctx.db.patch(row._id, { deletionPending: false })
  },
})

export const deleteAccount = action({
  args: {},
  handler: async (ctx): Promise<{ ok: boolean; code?: string }> => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false, code: 'UNAUTHENTICATED' }
    await ctx.runMutation(internal.billing.beginDeletion, { userId })
    const customer = await ctx.runQuery(components.stripe.public.getCustomerByUserId, { userId })
    if (customer && !customer.deleted) {
      if (!process.env.STRIPE_SECRET_KEY) {
        await ctx.runMutation(internal.billing.cancelDeletion, { userId })
        return { ok: false, code: 'BILLING_UNAVAILABLE' }
      }
      try { await sdk().customers.del(customer.stripeCustomerId) }
      catch {
        await ctx.runMutation(internal.billing.cancelDeletion, { userId })
        return { ok: false, code: 'BILLING_UNAVAILABLE' }
      }
    }
    await ctx.runMutation(internal.account.eraseAccountData, { userId })
    return { ok: true }
  },
})

// Diagnostics are deliberately limited to flags; never return credentials or raw provider errors.
async function authorizedBillingAdmin(ctx: import('./_generated/server').QueryCtx) {
  const id = await getAuthUserId(ctx)
  if (!id || !await isAdmin(ctx, id)) return false
  const user = await ctx.db.get(id)
  return !!user?.emailVerificationTime
}

export const mayValidateReadiness = internalQuery({
  args: {},
  handler: authorizedBillingAdmin,
})

export const adminReadiness = query({
  args: {},
  handler: async ctx => {
    if (!await authorizedBillingAdmin(ctx)) return null
    const key = process.env.STRIPE_SECRET_KEY ?? ''
    const priceId = process.env.STRIPE_PRICE_ID ?? ''
    const priceSet = /^price_[a-zA-Z0-9_]+$/.test(priceId)
    const catalog = priceSet ? await ctx.db.query('stripeCatalog').withIndex('by_price', q => q.eq('priceId', priceId)).unique() : null
    let originOk = false
    try { originOk = billingOrigin() === 'https://dev-english.com' } catch { /* invalid origin */ }
    return {
      secret: /^(sk|rk)_(live|test)_/.test(key),
      live: /^(sk|rk)_live_/.test(key),
      webhook: /^whsec_/.test(process.env.STRIPE_WEBHOOK_SECRET ?? ''),
      price: priceSet,
      enabled: process.env.STRIPE_CHECKOUT_ENABLED === 'true',
      catalog: !!catalog && catalog.livemode && catalog.amount === PREMIUM_OFFER.amount && catalog.currency === PREMIUM_OFFER.currency && catalog.intervalCount === 1,
      lastValidated: catalog?.validatedAt ?? null,
      originOk,
    }
  },
})

export const validateReadiness = action({
  args: {},
  handler: async (ctx): Promise<{ ok: boolean }> => {
    if (!await ctx.runQuery(internal.billing.mayValidateReadiness, {})) return { ok: false }
    if (!/^(sk|rk)_live_/.test(process.env.STRIPE_SECRET_KEY ?? '') || !stripeConfigured()) return { ok: false }
    try { return await ctx.runAction(internal.billing.syncCatalog, {}) } catch { return { ok: false } }
  },
})
