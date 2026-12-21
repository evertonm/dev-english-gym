import { test, expect } from '@playwright/test'

test('mobile login fits both providers and keeps visible keyboard focus on controls', async ({ page }) => {
  await page.setViewportSize({ width: 384, height: 697 })
  await page.route('https://**', (route) => route.abort())
  await page.routeWebSocket('wss://example.convex.cloud/**', (socket) => {
    socket.onMessage((message) => {
      const request = JSON.parse(message)
      if (request.type !== 'ModifyQuerySet') return
      const version = (querySet) => ({ querySet, ts: 'AAAAAAAAAAA=', identity: 0 })
      socket.send(JSON.stringify({
        type: 'Transition',
        startVersion: version(request.baseVersion),
        endVersion: version(request.newVersion),
        modifications: request.modifications.filter(q => q.udfPath === 'account:providers').map(q => ({
          type: 'QueryUpdated', queryId: q.queryId, value: { google: true, linkedin: true }, logLines: [],
        })),
      }))
    })
  })
  await page.goto('/app?entrar=1')
  const login = page.getByRole('dialog', { name: 'Entrar' })
  const title = login.locator('.sheet-title')
  await expect(login.locator('.social-btn')).toHaveCount(2)
  await page.evaluate(() => document.fonts.ready)
  await expect(title).toBeFocused()
  await expect(title).toHaveCSS('outline-style', 'none')
  await expect(login.locator('.legal')).toBeInViewport({ ratio: 1 })
  await page.keyboard.press('Tab')
  const google = login.getByRole('button', { name: 'Continuar com Google' })
  await expect(google).toBeFocused()
  await expect(google).not.toHaveCSS('outline-style', 'none')
})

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
