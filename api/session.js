import { ConvexHttpClient } from 'convex/browser'

// Vercel runs this separately from the Vite build. Never accept a backend URL from the page.
const production = 'https://shiny-emu-443.convex.cloud'
const hosts = new Set([
  'dev-english.com',
  'www.dev-english.com',
  'dev-english-br.vercel.app',
  'dev-english-gym-sepia.vercel.app',
])
const providers = new Set(['password', 'google', 'linkedin'])
const flows = new Set(['signIn', 'signUp', 'email-verification', 'reset', 'reset-verification'])

export default async function session(req, res) {
  res.setHeader('Cache-Control', 'private, no-store')
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  const send = (code, body) => {
    res.statusCode = code
    res.end(JSON.stringify(body))
  }
  const host = req.headers.host
  const local = !process.env.VERCEL && /^(localhost|127\.0\.0\.1):\d+$/.test(host)
  const origin = (local ? 'http://' : 'https://') + host
  if (
    req.method !== 'POST' ||
    (!local && !hosts.has(host) && host !== process.env.VERCEL_URL) ||
    req.headers.origin !== origin ||
    req.headers['x-dev-english'] !== 'session' ||
    req.headers['content-type']?.split(';')[0] !== 'application/json' ||
    (req.headers['sec-fetch-site'] && req.headers['sec-fetch-site'] !== 'same-origin')
  )
    return send(403, { error: 'ORIGIN' })
  const url =
    process.env.VITE_CONVEX_URL ||
    process.env.CONVEX_URL ||
    (process.env.VERCEL_ENV === 'production' || (!process.env.VERCEL_ENV && hosts.has(host))
      ? production
      : null)
  const prefix = local ? 'dev-' : '__Host-dev-'
  const cookies = []
  const read = (name) => {
    const key = prefix + name + '='
    const entry = (req.headers.cookie ?? '').split(/;\s*/).find((x) => x.startsWith(key))
    return entry ? decodeURIComponent(entry.slice(key.length)) : undefined
  }
  const write = (name, value, age) => {
    cookies.push(
      prefix +
        name +
        '=' +
        encodeURIComponent(value || '') +
        '; Path=/; HttpOnly; SameSite=Lax; ' +
        (local ? '' : 'Secure; ') +
        'Max-Age=' +
        (value ? age : 0),
    )
    res.setHeader('Set-Cookie', cookies)
  }
  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body
    if (!body || JSON.stringify(body).length > 8192) return send(400, { error: 'INVALID' })
    const { action, provider, params } = body
    if (action === 'voice') {
      if (body.disabled !== undefined && typeof body.disabled !== 'boolean')
        return send(400, { error: 'INVALID' })
      if (typeof body.disabled === 'boolean') write('voice', body.disabled ? 'off' : 'on', 365 * 86400)
      return send(200, { disabled: body.disabled ?? read('voice') === 'off' })
    }
    if (action === 'logout') {
      write('refresh', '', 0)
      write('verifier', '', 0)
      if (url && req.headers.authorization?.startsWith('Bearer ')) {
        const client = new ConvexHttpClient(url, { logger: false })
        client.setAuth(req.headers.authorization.slice(7))
        await client.action('auth:signOut', {}).catch(() => {})
      }
      return send(200, { token: null })
    }
    let args
    if (action === 'refresh') {
      const refreshToken = read('refresh')
      if (!refreshToken) return send(200, { token: null })
      args = { refreshToken }
    } else if (action === 'callback') {
      const verifier = read('verifier')
      write('verifier', '', 0)
      if (!verifier || typeof body.code !== 'string' || !body.code) return send(400, { error: 'OAUTH' })
      args = { params: { code: body.code }, verifier }
    } else if (action === 'login' && providers.has(provider)) {
      if (provider === 'password') {
        if (!flows.has(params?.flow)) return send(400, { error: 'FLOW' })
        const fields = ['flow', 'email', 'password', 'code', 'newPassword']
        args = {
          provider,
          params: Object.fromEntries(
            fields.filter((k) => typeof params[k] === 'string').map((k) => [k, params[k]]),
          ),
        }
      } else {
        const destination = new URL(params.redirectTo)
        if (destination.origin !== origin || destination.username || destination.password)
          return send(400, { error: 'REDIRECT' })
        args = { provider, params: { redirectTo: destination.href } }
      }
    } else return send(400, { error: 'ACTION' })
    if (!url) return send(503, { error: 'NOT_CONFIGURED' })
    const client = new ConvexHttpClient(url, { logger: false })
    const result = await client.action('auth:signIn', args)
    if (result.redirect) {
      if (!result.verifier || new URL(result.redirect).protocol !== 'https:') throw new Error('REDIRECT')
      write('verifier', result.verifier, 900)
      return send(200, { redirect: result.redirect })
    }
    if (result.tokens !== undefined) {
      write('refresh', result.tokens?.refreshToken, 30 * 86400)
      return send(200, { token: result.tokens?.token ?? null })
    }
    return send(200, { pending: true })
  } catch (err) {
    return send(400, {
      error: /EMAIL_IN_USE|already exists/i.test(String(err)) ? 'EMAIL_IN_USE' : 'AUTH_FAILED',
    })
  }
}
