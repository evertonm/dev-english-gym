import test from 'node:test'
import assert from 'node:assert/strict'
import { paidAccess, selectSubscription, safeStripeUrl, formatBillingPrice } from '../shared/billing.ts'

const now = Date.UTC(2026,11,14)
const end = now / 1000 + 86400
const subscription = { stripeSubscriptionId:'sub_test',userId:'user-test',priceId:'price_premium',status:'active',currentPeriodEnd:end,cancelAtPeriodEnd:false,quantity:1,metadata:{app:'dev-english-premium'} }
const invoice = { stripeSubscriptionId:'sub_test',status:'paid',amountDue:3990,amountPaid:3990,created:now/1000-3600,paidThrough:end }

test('only the signed-in learner and server-approved prices can obtain access', () => {
  assert.equal(selectSubscription([subscription],'other-user',['price_premium']),undefined)
  assert.equal(selectSubscription([{...subscription,priceId:'price_cheap'}],'user-test',['price_premium']),undefined)
  assert.equal(selectSubscription([{...subscription,metadata:{app:'other-app'}}],'user-test',['price_premium']),undefined)
  assert.equal(selectSubscription([subscription],'user-test',['price_premium']),subscription)
  assert.equal(paidAccess(subscription,[invoice],now).activeUntil,end*1000)
})

test('old invoices, failed renewals, incomplete checkout and missing confirmations cannot unlock Premium', () => {
  assert.equal(paidAccess(subscription,[],now).activeUntil,null)
  assert.equal(paidAccess(subscription,[{...invoice,paidThrough:undefined}],now).activeUntil,null)
  assert.equal(paidAccess({...subscription,currentPeriodEnd:end+31*86400},[{...invoice,paidThrough:now/1000-1}],now).activeUntil,null)
  assert.equal(paidAccess(subscription,[{...invoice,status:'open'}],now).activeUntil,null)
  assert.equal(paidAccess(subscription,[invoice,{...invoice,status:'open',amountPaid:0,created:invoice.created+10}],now).activeUntil,null)
  for(const status of ['incomplete','incomplete_expired','past_due','unpaid','canceled','paused','trialing']) assert.equal(paidAccess({...subscription,status},[invoice],now).activeUntil,null,status)
  assert.equal(paidAccess(subscription,[{...invoice,amountPaid:100}],now).activeUntil,null)
  assert.equal(paidAccess({...subscription,quantity:2},[invoice],now).activeUntil,null)
})

test('scheduled cancellation retains the paid period and expiry removes access', () => {
  assert.equal(paidAccess({...subscription,cancelAtPeriodEnd:true},[invoice],now).activeUntil,end*1000)
  assert.equal(paidAccess(subscription,[invoice],end*1000).activeUntil,null)
  assert.equal(paidAccess({...subscription,cancelAt:now/1000-1},[invoice],now).activeUntil,null)
  assert.equal(paidAccess({...subscription,currentPeriodEnd:NaN},[invoice],now).activeUntil,null)
})

test('redirects allow only Stripe hosts and the displayed price comes from the catalog', () => {
  assert.equal(safeStripeUrl('https://checkout.stripe.com/c/pay/cs_test_abc','checkout'),true)
  assert.equal(safeStripeUrl('https://billing.stripe.com/p/session/abc','portal'),true)
  for(const url of ['javascript:alert(1)','http://checkout.stripe.com/x','https://checkout.stripe.com.evil.example/x','https://checkout.stripe.com@evil.example/x','https://attacker.example/x']) assert.equal(safeStripeUrl(url,'checkout'),false)
  assert.equal(safeStripeUrl('https://checkout.stripe.com/c/pay/x','portal'),false)
  assert.match(formatBillingPrice({amount:3990,currency:'brl',interval:'month',intervalCount:1}),/39,90/)
})
