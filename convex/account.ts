import { getAuthUserId } from "@convex-dev/auth/server"
import { internalAction, internalMutation, internalQuery, mutation, query } from "./_generated/server"
import type { MutationCtx } from './_generated/server'
import type { Id } from './_generated/dataModel'
import { components, internal } from './_generated/api'
import { emailConfigured, sendTransactionalEmail } from './ResendOTP'
import { v } from 'convex/values'
import { logEvent } from './analytics'
import { encrypt, decrypt } from './crypto'
import { isAdmin } from './admin'
import type { QueryCtx } from './_generated/server'

export const premiumStatus = query({
  args: {},
  handler: async ctx => {
    const userId = await getAuthUserId(ctx)
    const user = userId ? await ctx.db.get(userId) : null
    return { interested: !!user?.premiumInterestAt, checkoutAvailable: false as const }
  },
})

export const joinPremiumInterest = mutation({
  args: {},
  handler: async ctx => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const }
    const user = await ctx.db.get(userId)
    if (!user) return { ok: false as const }
    if (!user.premiumInterestAt) {
      await ctx.db.patch(userId, { premiumInterestAt: Date.now() })
      await logEvent(ctx, 'premium_interest', userId)
    }
    return { ok: true as const }
  },
})

// Which social sign-in buttons the app should show.
export const providers = query({
  args: {},
  handler: async () => ({
    google: !!(process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET),
    linkedin: !!(process.env.AUTH_LINKEDIN_ID && process.env.AUTH_LINKEDIN_SECRET),
  }),
})

// LGPD: the learner can erase their account and everything tied to it.
export const deleteAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const userId = await getAuthUserId(ctx)
    if (!userId) return { ok: false as const }
    // Old clients cannot erase a local account while Stripe could still renew it.
    const customer = await ctx.runQuery(components.stripe.public.getCustomerByUserId, { userId })
    if (customer && !customer.deleted) return { ok: false as const, code: 'USE_BILLING_DELETION' }
    return await eraseUser(ctx, userId)
  },
})

export const eraseAccountData = internalMutation({
  args: { userId: v.id('users') },
  handler: async (ctx, { userId }) => eraseUser(ctx, userId),
})

async function eraseUser(ctx: MutationCtx, userId: Id<'users'>) {
    for(const t of await ctx.db.query('supportTickets').withIndex('by_user',q=>q.eq('userId',userId)).collect()) await ctx.db.delete(t._id)
    for (const row of await ctx.db.query('billingPeriods').withIndex('by_user', q => q.eq('userId', userId)).collect()) await ctx.db.delete(row._id)
    for (const row of await ctx.db.query('billingAttempts').withIndex('by_user', q => q.eq('userId', userId)).collect()) await ctx.db.delete(row._id)
    for (const p of await ctx.db.query("progress").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(p._id)
    for (const m of await ctx.db.query("mistakes").withIndex("by_user_due", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(m._id)
    for (const u of await ctx.db.query("aiUsage").withIndex("by_user_day", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(u._id)
    for (const e of await ctx.db.query("events").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(e._id)
    for (const profile of await ctx.db.query("profiles").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(profile._id)
    for (const entry of await ctx.db.query("league").withIndex("by_user_week", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(entry._id)
    for (const certificate of await ctx.db.query("certificates").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(certificate._id)
    for (const interview of await ctx.db.query("interviews").withIndex("by_user", (q) => q.eq("userId", userId)).collect())
      await ctx.db.delete(interview._id)
    for (const s of await ctx.db.query("authSessions").withIndex("userId", (q) => q.eq("userId", userId)).collect()) {
      for (const t of await ctx.db.query("authRefreshTokens").withIndex("sessionId", (q) => q.eq("sessionId", s._id)).collect())
        await ctx.db.delete(t._id)
      await ctx.db.delete(s._id)
    }
    for (const a of await ctx.db.query("authAccounts").withIndex("userIdAndProvider", (q) => q.eq("userId", userId)).collect()) {
      for (const c of await ctx.db.query("authVerificationCodes").withIndex("accountId", (q) => q.eq("accountId", a._id)).collect())
        await ctx.db.delete(c._id)
      await ctx.db.delete(a._id)
    }
    for (const sub of await ctx.db.query("pushSubs").withIndex("by_user", q => q.eq("userId", userId)).collect()) await ctx.db.delete(sub._id)
    for (const p of await ctx.db.query("profiles").withIndex("by_ref", q => q.eq("refBy", userId)).collect()) await ctx.db.patch(p._id, { refBy: undefined, refClaimed: true })
    await ctx.db.delete(userId)
    return { ok: true as const }
}

const SUPPORT_SUBJECTS = ['refund','cancel','charge','payment','other']
const supportStatus = v.union(v.literal('open'),v.literal('review'),v.literal('closed'))
// Keep the existing conservative restriction for sensitive support data, including legacy
// password accounts and sessions that predate mandatory email verification.
async function supportAdmin(ctx: Pick<QueryCtx,'db'>,id: Id<'users'>|null) {
  if(!id || !await isAdmin(ctx,id)) return false
  if(!(await ctx.db.get(id))?.emailVerificationTime) return false
  const accounts=await ctx.db.query('authAccounts').withIndex('userIdAndProvider',q=>q.eq('userId',id)).collect()
  return accounts.length>0 && !accounts.some(a=>a.provider==='password')
}
export const submitPaymentSupport = mutation({
  args:{email:v.string(),phone:v.string(),subject:v.string(),message:v.string()},
  handler:async(ctx,args)=>{
    const id=await getAuthUserId(ctx)
    if(!id||!await ctx.db.get(id))throw new Error('UNAUTHENTICATED')
    const email=args.email.trim().toLowerCase(),phone=args.phone.trim(),message=args.message.trim()
    if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||phone.length>30||(phone&&!/^[+\d\s().-]{8,30}$/.test(phone))||!SUPPORT_SUBJECTS.includes(args.subject)||message.length>2000||message.length<1)throw new Error('INVALID')
    const recent=await ctx.db.query('supportTickets').withIndex('by_user',q=>q.eq('userId',id)).order('desc').take(6)
    const now=Date.now()
    if(recent.filter(t=>t.createdAt>now-86400000).length>=5)throw new Error('RATE_LIMIT')
    const ticket=await ctx.db.insert('supportTickets',{userId:id,email:await encrypt(email),phone:await encrypt(phone),subject:args.subject,message:await encrypt(message),status:'open',createdAt:now,updatedAt:now})
    // Save the request first. Mail is a background notification, not a condition for accepting the ticket.
    if (emailConfigured()) await ctx.scheduler.runAfter(0, internal.account.notifyPaymentSupport, { id: ticket })
    return {id:ticket,createdAt:now}
  }
})
async function decodeTicket<T extends {email:string;phone:string;message:string;reply?:string}>(t:T) {
  return {...t,email:await decrypt(t.email),phone:await decrypt(t.phone),message:await decrypt(t.message),reply:t.reply?await decrypt(t.reply):undefined}
}
export const myPaymentSupport = query({
  args:{},
  handler:async ctx=>{
    const id=await getAuthUserId(ctx)
    if(!id)return []
    const rows=await ctx.db.query('supportTickets').withIndex('by_user',q=>q.eq('userId',id)).order('desc').take(30)
    return await Promise.all(rows.map(decodeTicket))
  }
})
export const adminPaymentSupport = query({
  args:{status:supportStatus},
  handler:async(ctx,{status})=>{
    if(!await supportAdmin(ctx,await getAuthUserId(ctx)))return null
    const rows=await ctx.db.query('supportTickets').withIndex('by_status',q=>q.eq('status',status)).order('asc').take(50)
    return await Promise.all(rows.map(decodeTicket))
  }
})
export const updatePaymentSupport = mutation({
  args:{id:v.id('supportTickets'),status:supportStatus,reply:v.string()},
  handler:async(ctx,args)=>{
    if(!await supportAdmin(ctx,await getAuthUserId(ctx)))throw new Error('UNAUTHORIZED')
    const ticket=await ctx.db.get(args.id)
    if(!ticket||args.reply.length>3000)throw new Error('INVALID')
    await ctx.db.patch(ticket._id,{status:args.status,reply:args.reply.trim()?await encrypt(args.reply.trim()):undefined,updatedAt:Date.now()})
    return true
  }
})

 
// Only a verified account's own email receives the receipt; never mail an arbitrary form address.
export const paymentSupportMailContext = internalQuery({
  args: { id: v.id('supportTickets') },
  handler: async (ctx, { id }): Promise<{ recipient: string | null } | null> => {
    const ticket = await ctx.db.get(id)
    if (!ticket) return null
    const user = await ctx.db.get(ticket.userId)
    return { recipient: user?.emailVerificationTime ? (user.email ?? null) : null }
  },
})
export const notifyPaymentSupport = internalAction({
  args: { id: v.id('supportTickets') },
  handler: async (ctx, { id }): Promise<void> => {
    const info: { recipient: string | null } | null = await ctx.runQuery(internal.account.paymentSupportMailContext, { id })
    if (!info) return
    const notify = async (to: string, subject: string, body: string, kind: string) => {
      try {
        await sendTransactionalEmail(to, subject, body, `support/${id}/${kind}`)
      } catch {
        // No contact or ticket content goes to logs. The ticket remains in the admin panel.
        console.warn('Payment support email could not be delivered:', kind)
      }
    }
    const admin = process.env.SUPPORT_NOTIFICATION_EMAIL?.trim() || 'everton.martins1995@gmail.com'
    await notify(admin, 'Novo chamado de pagamentos | Dev English',
      'Você recebeu uma nova solicitação de suporte. Acesse o painel administrativo para conferir os detalhes: https://dev-english.com/app/admin', 'admin')
    if (info.recipient) await notify(info.recipient, 'Recebemos sua solicitação | Dev English',
      'Sua solicitação de pagamentos ou reembolso foi registrada e será analisada. Você pode acompanhar o atendimento em https://dev-english.com/app/planos#pagamentos-ajuda. Este aviso não confirma um reembolso.', 'receipt')
  },
})
