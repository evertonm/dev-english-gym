import { loadVoicePreference } from './gym/privacy-preferences'
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { ConvexProviderWithAuth, type ConvexReactClient } from 'convex/react'

type Actions = {
  signIn: (provider: string, input: FormData | { redirectTo: string }) => Promise<{ signingIn: boolean }>
  signOut: () => Promise<void>
}
type State = Actions & {
  isLoading: boolean
  isAuthenticated: boolean
  fetchAccessToken: (options: { forceRefreshToken: boolean }) => Promise<string | null>
}
const Context = createContext<State | null>(null)
export function useAuthActions() {
  const ctx = useContext(Context)
  if (!ctx) throw new Error('Session unavailable')
  return ctx
}
type ResponseData = { token?: string | null; redirect?: string; error?: string }
async function call(body: object, token?: string | null): Promise<ResponseData> {
  const run = async () => {
    const res = await fetch('/api/session', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      redirect: 'error',
      headers: {
        'Content-Type': 'application/json',
        'X-Dev-English': 'session',
        ...(token ? { Authorization: 'Bearer ' + token } : {}),
      },
      body: JSON.stringify(body),
    })
    const result = await res.json()
    if (!res.ok) throw new Error(result.error || 'AUTH_FAILED')
    return result
  }
  return navigator.locks ? navigator.locks.request('dev-english-session', run) : run()
}
export function SessionProvider({ client, children }: { client: ConvexReactClient; children: ReactNode }) {
  const access = useRef<string | null>(null)
  const [ready, setReady] = useState(false)
  const [active, setActive] = useState(false)
  const [failed, setFailed] = useState(false)
  const boot = useRef(false)
  const channel = useRef<BroadcastChannel | null>(null)
  const apply = useCallback((token: string | null) => {
    access.current = token
    setActive(!!token)
    setReady(true)
    return token
  }, [])
  const fetchAccessToken = useCallback(
    async ({ forceRefreshToken }: { forceRefreshToken: boolean }) => {
      if (!forceRefreshToken) return access.current
      const old = access.current
      const data = await call({ action: 'refresh' })
      if (access.current !== old) return access.current
      return apply(data.token ?? null)
    },
    [apply],
  )
  useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return
    const c = new BroadcastChannel('dev-english-account')
    channel.current = c
    c.onmessage = () => location.reload()
    return () => {
      channel.current = null
      c.close()
    }
  }, [])
  useEffect(() => {
    if (boot.current) return
    boot.current = true
    void loadVoicePreference().catch(() => undefined)
    const url = new URL(location.href)
    const code = url.searchParams.get('code')
    if (code) {
      url.searchParams.delete('code')
      history.replaceState(history.state, '', url)
    }
    void call(code ? { action: 'callback', code } : { action: 'refresh' })
      .then((result) => {
        if (code && !result.token) throw new Error('OAUTH')
        apply(result.token ?? null)
        if (code) channel.current?.postMessage('changed')
      })
      .catch(() => {
        apply(null)
        setFailed(true)
      })
  }, [apply])
  const signIn = useCallback<Actions['signIn']>(
    async (provider, input) => {
      const params = input instanceof FormData ? Object.fromEntries(input.entries()) : input
      const result = await call({ action: 'login', provider, params })
      if (result.redirect) location.assign(result.redirect)
      if (result.token) {
        apply(result.token)
        channel.current?.postMessage('changed')
      }
      return { signingIn: !!result.token }
    },
    [apply],
  )
  const signOut = useCallback(async () => {
    await call({ action: 'logout' }, access.current)
    apply(null)
    channel.current?.postMessage('changed')
  }, [apply])
  const state = useMemo(
    () => ({ signIn, signOut, isLoading: !ready, isAuthenticated: active, fetchAccessToken }),
    [signIn, signOut, ready, active, fetchAccessToken],
  )
  return (
    <Context.Provider value={state}>
      {failed && (
        <div role="alert">
          Não foi possível restaurar a sessão.{' '}
          <button onClick={() => location.assign('/app?entrar=1')}>Entrar novamente</button>
        </div>
      )}
      <ConvexProviderWithAuth client={client} useAuth={useAuthActions}>
        {children}
      </ConvexProviderWithAuth>
    </Context.Provider>
  )
}
