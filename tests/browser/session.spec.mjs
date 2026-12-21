import { test, expect } from '@playwright/test'

test('a real app boot discards legacy credentials and progress before showing sign-in', async ({ page }) => {
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.routeWebSocket('wss://example.convex.cloud/**', () => {})
  await page.route('https://**', (route) => route.abort())
  await page.addInitScript(() => {
    localStorage.setItem('devenglish', JSON.stringify({ xp: 1000, board: { w0t15: 1 } }))
    localStorage.setItem('devenglish-who', 'previous')
    localStorage.setItem('__convexAuthJWT_httpsexampleconvexcloud', 'old')
    localStorage.setItem('__convexAuthRefreshToken_httpsexampleconvexcloud', 'old')
    localStorage.setItem('devenglish-voice-off', '1')
  })
  const boot = page.waitForResponse(
    (r) => r.url().endsWith('/api/session') && r.request().postDataJSON().action === 'refresh',
  )
  await page.goto('/app?entrar=1')
  expect(await (await boot).json()).toEqual({ token: null })
  await expect(page.locator('input[type=email]').first()).toBeVisible()
  await expect
    .poll(() =>
      page.evaluate(() =>
        Object.keys(localStorage).filter((k) => !['devenglish-anon', 'devenglish-open'].includes(k)),
      ),
    )
    .toEqual([])
  const voice = (await page.context().cookies()).find((c) => c.name === 'dev-voice')
  expect(voice).toMatchObject({ httpOnly: true, value: 'off' })
  expect(errors).toEqual([])
})

test('rounds submit the chosen answers and display only XP confirmed by the server', async ({ page }) => {
  await page.goto('/tests/fixtures/learning.html?auth&rounds')
  await page.evaluate(() => window.__learningTest.gym.resumePractice('game:daily'))
  for (let i = 0; i < 7; i++) {
    await page.locator('#sbody [data-opt]').filter({ hasText: 'tested' }).first().click()
    await page.locator('#lnext').click()
  }
  await expect(page.locator('#sbody')).toContainText('+13')
  const results = await page.evaluate(() => window.__learningTest.rounds)
  expect(results.map((v) => v[0])).toEqual(['daily', 0, 1, 2, 3, 4, 5, 6, 'finish'])
  expect(results.at(-1)).toEqual(['finish', 'one', []])
})
