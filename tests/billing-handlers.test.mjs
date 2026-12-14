import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import { build } from 'esbuild'
import { mkdir, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { pathToFileURL } from 'node:url'
import Stripe from 'stripe'

await mkdir(new URL('../test-results/',import.meta.url),{recursive:true})
const directory = await mkdtemp(new URL('../test-results/billing-runtime-',import.meta.url))
async function load(entry,name) {
  const built=await build({entryPoints:[entry],bundle:true,packages:'external',platform:'node',format:'esm',write:false})
  const path=directory+'/'+name+'.mjs';await writeFile(path,built.outputFiles[0].text);return import(pathToFileURL(path))
}
const billing = await load('convex/billing.ts','billing')
const http = (await load('convex/http.ts','http')).default
const webhook = http.lookup('/stripe/webhook','POST')[0]
const realFetch=globalThis.fetch
const keys=['STRIPE_SECRET_KEY','STRIPE_WEBHOOK_SECRET','STRIPE_PRICE_ID','STRIPE_CHECKOUT_ENABLED','SITE_URL']
const originals=Object.fromEntries(keys.map(k=>[k,process.env[k]]))
Object.assign(process.env,{STRIPE_SECRET_KEY:'sk_test_fake',STRIPE_WEBHOOK_SECRET:'whsec_fake',STRIPE_PRICE_ID:'price_configured',STRIPE_CHECKOUT_ENABLED:'true',SITE_URL:'https://dev-english-br.vercel.app'})
after(async()=>{globalThis.fetch=realFetch;for(const k of keys)if(originals[k]===undefined)delete process.env[k];else process.env[k]=originals[k];await rm(directory,{recursive:true,force:true})})
const identity={auth:{getUserIdentity:async()=>({subject:'user_test'})}}
const json=value=>new Response(JSON.stringify(value),{status:200,headers:{'Content-Type':'application/json'}})
const price={id:'price_configured',active:true,type:'recurring',currency:'brl',unit_amount:1499,recurring:{interval:'month',interval_count:1},product:{id:'prod_test',active:true},livemode:false}

test('checkout and billing management require authentication and an enabled configuration',async()=>{
  const unauth={auth:{getUserIdentity:async()=>null}}
  assert.equal((await billing.checkout._handler(unauth,{})).code,'UNAUTHENTICATED')
  assert.equal((await billing.portal._handler(unauth,{})).code,'UNAUTHENTICATED')
  assert.equal((await billing.deleteAccount._handler(unauth,{})).code,'UNAUTHENTICATED')
  process.env.STRIPE_CHECKOUT_ENABLED='false'
  assert.equal((await billing.checkout._handler(identity,{})).code,'NOT_CONFIGURED')
  process.env.STRIPE_CHECKOUT_ENABLED='true'
})

test('checkout binds the server price, account and idempotency key; caller-supplied fields cannot replace them',async()=>{
  let queryCount=0,created=0,body,idempotency
  const context={...identity,runQuery:async()=>++queryCount===1?{email:'test@example.test',subscription:null}:{stripeCustomerId:'cus_bound'},runMutation:async(ref,args)=>args.nonce&&!args.sessionId&&queryCount===1?{ok:true,nonce:'nonce_test',expiresAt:Date.now()+35*60000}:true}
  globalThis.fetch=async(input,options)=>{
    const url=String(input)
    if(url.includes('/prices/'))return json(price)
    if(url.includes('/subscriptions'))return json({data:[],has_more:false})
    if(url.includes('/checkout/sessions')){created++;body=new URLSearchParams(options.body);idempotency=new Headers(options.headers).get('Idempotency-Key');return json({id:'cs_test_one',url:'https://checkout.stripe.com/c/pay/cs_test_one'})}
    throw new Error('Unexpected Stripe call')
  }
  const result=await billing.checkout._handler(context,{priceId:'price_cheap',userId:'victim',returnUrl:'https://attacker.example'})
  assert.equal(result.ok,true)
  assert.equal(created,1)
  assert.equal(idempotency,'dev-english-checkout-nonce_test')
  assert.equal(body.get('line_items[0][price]'),'price_configured')
  assert.equal(body.get('customer'),'cus_bound')
  assert.equal(body.get('client_reference_id'),'user_test')
  assert.equal(body.get('subscription_data[metadata][userId]'),'user_test')
  assert.match(body.get('success_url'),/^https:\/\/dev-english-br\.vercel\.app\/app\/planos/)
})

test('the customer portal always uses the authenticated learner customer',async()=>{
  let customer
  globalThis.fetch=async(input,options)=>{customer=new URLSearchParams(options.body).get('customer');return json({url:'https://billing.stripe.com/p/session/fake'})}
  const result=await billing.portal._handler({...identity,runQuery:async()=>({stripeCustomerId:'cus_bound'})},{customerId:'cus_victim'})
  assert.equal(result.ok,true);assert.equal(customer,'cus_bound')
})

test('a Stripe price with a different amount cannot start the approved launch checkout',async()=>{
  let calls=0
  const ctx={...identity,runQuery:async()=>({subscription:null}),runMutation:async()=>({ok:true,nonce:'wrong_price',expiresAt:Date.now()+35*60000})}
  globalThis.fetch=async()=>{calls++;return json({...price,unit_amount:3990})}
  assert.equal((await billing.checkout._handler(ctx,{})).code,'ERROR')
  assert.equal(calls,1)
})

test('a completed checkout pending its webhook cannot create a duplicate subscription',async()=>{
  let queries=0,created=0
  const ctx={...identity,runQuery:async()=>++queries===1?{subscription:null}:{stripeCustomerId:'cus_bound'},runMutation:async(ref,args)=>queries===1?{ok:true,nonce:'old_nonce',expiresAt:Date.now()+60000,sessionId:'cs_test_done'}:true}
  globalThis.fetch=async(input)=>{
    const url=String(input)
    if(url.includes('/prices/'))return json(price)
    if(url.includes('/checkout/sessions/cs_test_done'))return json({id:'cs_test_done',customer:'cus_bound',client_reference_id:'user_test',status:'complete'})
    created++;throw new Error('A completed payment must not create another checkout')
  }
  assert.equal((await billing.checkout._handler(ctx,{})).code,'PENDING')
  assert.equal(created,0)
})

test('a paid invoice records only its approved plan coverage for the linked customer',async()=>{
  const saved=[]
  const ctx={runQuery:async()=>({userId:'user_test'}),runMutation:async(ref,args)=>saved.push(args)}
  const invoice={id:'in_paid',customer:'cus_bound',status:'paid',amount_due:1499,amount_paid:1499,parent:{subscription_details:{subscription:'sub_bound'}},lines:{data:[{pricing:{price_details:{price:'price_configured'}},period:{start:1000,end:2000}},{pricing:{price_details:{price:'price_other_app'}},period:{start:1000,end:999999}}]}}
  await billing.handlePaidInvoice(ctx,{data:{object:invoice}})
  assert.deepEqual(saved,[{userId:'user_test',subscriptionId:'sub_bound',invoiceId:'in_paid',paidThrough:2000}])
  await billing.handlePaidInvoice(ctx,{data:{object:{...invoice,status:'open'}}})
  assert.equal(saved.length,1)
})

test('invalid or stale webhook signatures never reach database mutations',async()=>{
  let writes=0
  const ctx={runMutation:async()=>{writes++;return 'claimed'}}
  const payload=JSON.stringify({id:'evt_fake',type:'account.updated',created:Math.floor(Date.now()/1000),data:{object:{}}})
  for(const signature of ['t=1,v1=invalid',Stripe.webhooks.generateTestHeaderString({payload,secret:'whsec_fake',timestamp:1})]){
    const result=await webhook._handler(ctx,new Request('https://example.test/stripe/webhook',{method:'POST',body:payload,headers:{'stripe-signature':signature}}))
    assert.equal(result.status,400)
  }
  assert.equal(writes,0)
})

test('processed webhook duplicates are acknowledged without applying effects again',async()=>{
  let writes=0
  const payload=JSON.stringify({id:'evt_processed',type:'account.updated',created:Math.floor(Date.now()/1000),data:{object:{}}})
  const signature=Stripe.webhooks.generateTestHeaderString({payload,secret:'whsec_fake'})
  const result=await webhook._handler({runMutation:async()=>{writes++;return 'processed'}},new Request('https://example.test/stripe/webhook',{method:'POST',body:payload,headers:{'stripe-signature':signature}}))
  assert.equal(result.status,200);assert.equal(writes,1)
})

test('an in-flight webhook delivery asks Stripe to retry without running its effects twice',async()=>{
  const payload=JSON.stringify({id:'evt_running',type:'account.updated',created:Math.floor(Date.now()/1000),data:{object:{}}})
  const signature=Stripe.webhooks.generateTestHeaderString({payload,secret:'whsec_fake'})
  let writes=0
  const result=await webhook._handler({runMutation:async()=>{writes++;return 'in_progress'}},new Request('https://example.test/stripe/webhook',{method:'POST',body:payload,headers:{'stripe-signature':signature}}))
  assert.equal(result.status,409);assert.equal(writes,1)
})

test('account data is preserved if Stripe cannot stop its future billing',async()=>{
  const calls=[]
  const ctx={...identity,runMutation:async(ref)=>{calls.push(ref[Symbol.for('functionName')]);return true},runQuery:async()=>({stripeCustomerId:'cus_bound'})}
  globalThis.fetch=async()=>{throw new Error('Stripe unavailable')}
  const before=process.env.STRIPE_SECRET_KEY;delete process.env.STRIPE_SECRET_KEY
  try{assert.equal((await billing.deleteAccount._handler(ctx,{})).code,'BILLING_UNAVAILABLE');assert.equal(calls.includes('account:eraseAccountData'),false);assert.equal(calls.includes('billing:cancelDeletion'),true)}
  finally{process.env.STRIPE_SECRET_KEY=before}
})
