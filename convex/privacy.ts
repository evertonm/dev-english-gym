import { getAuthUserId } from "@convex-dev/auth/server"
import { paginationOptsValidator } from "convex/server"
import { v } from "convex/values"
import { query, mutation, internalMutation } from "./_generated/server"
import { decrypt } from "./crypto"
import { TERMS_VERSION } from "../shared/privacy"

export const settings = query({
  args: {},
  handler: async ctx => {
    const id = await getAuthUserId(ctx)
    if (!id) return null
    const u = await ctx.db.get(id)
    if (!u) return null
    const certificates = await ctx.db.query("certificates").withIndex("by_user", q => q.eq("userId", id)).take(25)
    return { termsVersion:u.termsVersion, termsAcceptedAt:u.termsAcceptedAt, leaguePrivate:!!u.leaguePrivate, certificates:certificates.map(c=>({id:c._id,name:c.name,world:c.world,code:c.code})) }
  }
})
export const acceptTerms = mutation({
  args:{ version:v.literal(TERMS_VERSION) },
  handler:async(ctx,{version})=>{
    const id=await getAuthUserId(ctx)
    if(!id) throw new Error("UNAUTHENTICATED")
    const user=await ctx.db.get(id)
    if(!user) throw new Error("UNAUTHENTICATED")
    if(user.termsVersion!==version) await ctx.db.patch(id,{termsVersion:version,termsAcceptedAt:Date.now()})
    return true
  }
})
export const setLeaguePrivate = mutation({
  args:{ private:v.boolean() },
  handler:async(ctx,args)=>{
    const id=await getAuthUserId(ctx)
    if(!id) throw new Error("UNAUTHENTICATED")
    await ctx.db.patch(id,{leaguePrivate:args.private})
    if(args.private) for(const row of await ctx.db.query("league").withIndex("by_user_week",q=>q.eq("userId",id)).collect()) await ctx.db.delete(row._id)
    return true
  }
})
export const revokeCertificate = mutation({
  args:{ id:v.id("certificates") },
  handler:async(ctx,args)=>{
    const userId=await getAuthUserId(ctx)
    const c=await ctx.db.get(args.id)
    if(!userId||!c||c.userId!==userId) throw new Error("UNAUTHORIZED")
    await ctx.db.delete(c._id)
    return true
  }
})
export const revokePush = mutation({
  args:{},
  handler:async ctx=>{
    const id=await getAuthUserId(ctx)
    if(!id) throw new Error("UNAUTHENTICATED")
    for(const row of await ctx.db.query("pushSubs").withIndex("by_user",q=>q.eq("userId",id)).collect()) await ctx.db.delete(row._id)
    return true
  }
})
export const exportAccount = query({
  args:{},
  handler:async ctx=>{
    const id=await getAuthUserId(ctx)
    if(!id) throw new Error("UNAUTHENTICATED")
    const u=await ctx.db.get(id)
    if(!u) throw new Error("UNAUTHENTICATED")
    const p=await ctx.db.query("progress").withIndex("by_user",q=>q.eq("userId",id)).unique()
    const profile=await ctx.db.query("profiles").withIndex("by_user",q=>q.eq("userId",id)).unique()
    const missionEvidence=p?.missionEvidence?Object.fromEntries(await Promise.all(Object.entries(p.missionEvidence).map(async ([key,e])=>[key,{...e,firstAnswer:e.firstAnswer?await decrypt(e.firstAnswer):undefined,lastAnswer:e.lastAnswer?await decrypt(e.lastAnswer):undefined}]))):{}
    return { account:{email:u.email,createdAt:u._creationTime,termsVersion:u.termsVersion,termsAcceptedAt:u.termsAcceptedAt,leaguePrivate:!!u.leaguePrivate,premiumUntil:u.premiumUntil,premiumInterestAt:u.premiumInterestAt}, progress:p?{...p,practiceAttempt:undefined,missionEvidence}:null, profile:profile?{nick:profile.nick,refCode:profile.refCode,refCount:profile.refCount,referred:!!(profile.refBy||profile.refClaimed),bonusUntil:profile.bonusUntil}:null }
  }
})
export const exportPage = query({
  args:{ kind:v.union(v.literal("mistakes"),v.literal("interviews"),v.literal("events"),v.literal("usage"),v.literal("league"),v.literal("certificates"),v.literal("billing"),v.literal("push"),v.literal("support")), paginationOpts:paginationOptsValidator },
  handler:async(ctx,{kind,paginationOpts})=>{
    const id=await getAuthUserId(ctx)
    if(!id) throw new Error("UNAUTHENTICATED")
    const opts={...paginationOpts,numItems:Math.min(50,paginationOpts.numItems)}
    if(kind==="mistakes"){
      const r=await ctx.db.query("mistakes").withIndex("by_user_due",q=>q.eq("userId",id)).paginate(opts)
      return {...r,page:await Promise.all(r.page.map(async m=>({wrong:await decrypt(m.wrong),better:await decrypt(m.better),tip:await decrypt(m.tip),due:m.due,interval:m.interval,reps:m.reps,practicePrompt:m.practicePrompt?await decrypt(m.practicePrompt):undefined,practiceAnswer:m.practiceAnswer?await decrypt(m.practiceAnswer):undefined})))}
    }
    if(kind==="interviews") return await ctx.db.query("interviews").withIndex("by_user",q=>q.eq("userId",id)).paginate(opts)
    if(kind==="events") return await ctx.db.query("events").withIndex("by_user",q=>q.eq("userId",id)).paginate(opts)
    if(kind==="usage") return await ctx.db.query("aiUsage").withIndex("by_user_day",q=>q.eq("userId",id)).paginate(opts)
    if(kind==="league") return await ctx.db.query("league").withIndex("by_user_week",q=>q.eq("userId",id)).paginate(opts)
    if(kind==="certificates") return await ctx.db.query("certificates").withIndex("by_user",q=>q.eq("userId",id)).paginate(opts)
    if(kind==="support"){const r=await ctx.db.query("supportTickets").withIndex("by_user",q=>q.eq("userId",id)).paginate(opts);return {...r,page:await Promise.all(r.page.map(async t=>({...t,email:await decrypt(t.email),phone:await decrypt(t.phone),message:await decrypt(t.message),reply:t.reply?await decrypt(t.reply):undefined})))}}
    if(kind==="billing") return await ctx.db.query("billingPeriods").withIndex("by_user",q=>q.eq("userId",id)).paginate(opts)
    const r=await ctx.db.query("pushSubs").withIndex("by_user",q=>q.eq("userId",id)).paginate(opts)
    return {...r,page:r.page.map(s=>({hour:s.hour,tz:s.tz,last:s.last,lastSent:s.lastSent,createdAt:s._creationTime}))}
  }
})
export const retention = internalMutation({
  args:{},
  handler:async ctx=>{
    const before=(days:number)=>new Date(Date.now()-days*86400000).toISOString().slice(0,10)
    for(const row of await ctx.db.query("events").withIndex("by_day",q=>q.lt("day",before(90))).take(200)) await ctx.db.delete(row._id)
    for(const row of await ctx.db.query("aiUsage").withIndex("by_day",q=>q.lt("day",before(32))).take(200)) await ctx.db.delete(row._id)
    for(const row of await ctx.db.query("dailyTrials").withIndex("by_day",q=>q.lt("day",before(0))).take(100)) await ctx.db.delete(row._id)
    for(const row of await ctx.db.query("aiGlobal").withIndex("by_day",q=>q.lt("day",before(30))).take(50)) await ctx.db.delete(row._id)
    for(const row of await ctx.db.query("ttsDaily").withIndex("by_day",q=>q.lt("day",before(30))).take(50)) await ctx.db.delete(row._id)
    // The legacy cache mixes educational and personalized text. Purge all in bounded batches.
    for(const row of await ctx.db.query("ttsCache").take(100)){
      try { await ctx.storage.delete(row.storageId); await ctx.db.delete(row._id) } catch { console.warn("Legacy speech cache cleanup failed") }
    }
  }
})
