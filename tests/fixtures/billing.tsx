import React from 'react'
import { createRoot } from 'react-dom/client'
import { PlansView } from '../../src/features/Plans'
import '../../src/gym/gym.css'

const params=new URLSearchParams(location.search)
const state=window.__billingTest={checkout:0,portal:0,logins:0,navigations:[],fail:params.has('fail')}
const active=params.has('active')
const pending=params.has('pending')
const status={configured:!params.has('disabled'),checkoutAvailable:!params.has('disabled'),testMode:true,interested:false,price:{amount:1499,currency:'brl',interval:'month',intervalCount:1},subscription:active||pending?{status:pending?'past_due':'active',activeUntil:active?Date.now()+86400000:null,periodEnd:Date.now()+86400000,cancelAtPeriodEnd:params.has('canceling'),paid:active}:null,canManage:active||pending,dailyLimit:50}
const services={
 checkout:async()=>{state.checkout++;await new Promise(resolve=>setTimeout(resolve,100));return state.fail?{ok:false,code:'ERROR'}:{ok:true,url:params.has('bad-url')?'https://attacker.example':'https://checkout.stripe.com/c/pay/cs_test_fake'}},
 portal:async()=>{state.portal++;return {ok:true,url:'https://billing.stripe.com/p/session/fake'}},
 joinInterest:async()=>({ok:true}),navigate:url=>state.navigations.push(url),
}
createRoot(document.getElementById('root')).render(<PlansView authed={!params.has('guest')} status={status} services={services} quota={null} returned={params.get('returned')||undefined} onClose={()=>{}} onLogin={()=>{state.logins++}} />)
