import { test, expect } from '@playwright/test'

test('an authenticated learner sees the actual price and repeated clicks open one Stripe checkout',async({page})=>{
  await page.setViewportSize({width:390,height:844})
  await page.goto('/tests/fixtures/billing.html')
  await expect(page.getByText(/14,99/)).toBeVisible()
  const button=page.getByRole('button',{name:'Testar assinatura Premium',exact:true})
  await button.dblclick()
  await expect.poll(()=>page.evaluate(()=>window.__billingTest.navigations.length)).toBe(1)
  expect(await page.evaluate(()=>window.__billingTest.checkout)).toBe(1)
  expect(await page.evaluate(()=>window.__billingTest.navigations[0])).toMatch(/^https:\/\/checkout.stripe.com\//)
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true)
})

test('a success query parameter does not claim a payment or unlock access',async({page})=>{
  await page.goto('/tests/fixtures/billing.html?returned=success')
  await expect(page.getByRole('heading',{name:'Aguardando confirmação do pagamento',exact:true})).toBeVisible()
  await expect(page.getByRole('heading',{name:'Seu Premium está ativo',exact:true})).toHaveCount(0)
  expect(await page.evaluate(()=>window.__billingTest.checkout)).toBe(0)
})

test('scheduled cancellation keeps the paid period and directs management to the learner portal',async({page})=>{
  await page.goto('/tests/fixtures/billing.html?active=1&canceling=1')
  await expect(page.getByText(/A renovação está cancelada/)).toBeVisible()
  await expect(page.getByRole('button',{name:'Testar assinatura Premium',exact:true})).toHaveCount(0)
  await page.getByRole('button',{name:'Gerenciar assinatura',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>window.__billingTest.navigations.length)).toBe(1)
  expect(await page.evaluate(()=>window.__billingTest.navigations[0])).toMatch(/^https:\/\/billing.stripe.com\//)
})

test('unconfigured billing, guests and an unexpected redirect cannot start a payment',async({page})=>{
  await page.goto('/tests/fixtures/billing.html?disabled=1')
  await expect(page.getByRole('button',{name:'Testar assinatura Premium',exact:true})).toHaveCount(0)
  await page.goto('/tests/fixtures/billing.html?guest=1')
  await page.getByRole('button',{name:'Entrar para assinar',exact:true}).click()
  expect(await page.evaluate(()=>window.__billingTest.logins)).toBe(1)
  expect(await page.evaluate(()=>window.__billingTest.checkout)).toBe(0)
  await page.goto('/tests/fixtures/billing.html?bad-url=1')
  await page.getByRole('button',{name:'Testar assinatura Premium',exact:true}).click()
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await page.evaluate(()=>window.__billingTest.navigations.length)).toBe(0)
})

test('a failed checkout can be retried without a second automatic request',async({page})=>{
  await page.goto('/tests/fixtures/billing.html?fail=1')
  await page.getByRole('button',{name:'Testar assinatura Premium',exact:true}).click()
  await expect(page.getByRole('alert')).toBeVisible()
  expect(await page.evaluate(()=>window.__billingTest.checkout)).toBe(1)
  await page.evaluate(()=>{window.__billingTest.fail=false})
  await page.getByRole('button',{name:'Testar assinatura Premium',exact:true}).click()
  await expect.poll(()=>page.evaluate(()=>window.__billingTest.navigations.length)).toBe(1)
  expect(await page.evaluate(()=>window.__billingTest.checkout)).toBe(2)
})
