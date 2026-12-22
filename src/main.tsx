import { StrictMode, useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { SessionProvider } from './Session'
import { ConvexReactClient, useConvexAuth } from 'convex/react'
import App from './App'
import { CertificatePage } from './features/CertificatePage'
import { api } from '@convex/_generated/api'
import { anonId, dailyHref, source } from './features/firstDailyVisit'
import { Landing } from './features/Landing'
import { HelpAssistant } from './features/HelpAssistant'
import { ErrorBoundary } from './ErrorBoundary'
import { APP_HOME, legacyAppPath } from '../shared/routes'
import './gym/gym.css'

const legacyPath = legacyAppPath(location.pathname)
const returningFromLogin = location.pathname === '/' && new URLSearchParams(location.search).has('code')
if (legacyPath || returningFromLogin) {
  history.replaceState(history.state, '', (legacyPath ?? APP_HOME) + location.search + location.hash)
}

const isHome = location.pathname === '/'
const convexUrl = import.meta.env.VITE_CONVEX_URL as string | undefined
// Discard old caches and login tokens for this deployment. Never import them into a session.
try {
  const namespace = convexUrl?.replace(/[^a-zA-Z0-9]/g, '')
  for (const key of Object.keys(localStorage)) {
    if (
      key === 'gym.placed' ||
      key === 'devenglish' ||
      (key.startsWith('devenglish-') &&
        !['devenglish-voice-off', 'devenglish-anon', 'devenglish-open'].includes(key)) ||
      (namespace && key.startsWith('__convexAuth') && key.endsWith('_' + namespace))
    )
      localStorage.removeItem(key)
  }
} catch {
  /* Device storage may be disabled. */
}
const convex = convexUrl ? new ConvexReactClient(convexUrl) : null

function PublicLanding() {
  const tracked = useRef(false)
  useEffect(() => {
    if (!convex || tracked.current) return
    tracked.current = true
    void convex.mutation(api.analytics.track, { name: 'daily_landing', anon: anonId(), props: source }).catch(() => undefined)
  }, [])
  return (
    <div className="gym">
      <Landing
        onStart={() => location.assign(dailyHref)}
        onLogin={() => location.assign(APP_HOME + '?entrar=1')}
      />
      <HelpAssistant landing />
    </div>
  )
}

function Home() {
  const { isAuthenticated, isLoading } = useConvexAuth()

  useEffect(() => {
    if (isAuthenticated) location.replace(APP_HOME + location.search + location.hash)
  }, [isAuthenticated])

  if (!isLoading && !isAuthenticated) return <PublicLanding />
  return (
    <div className="gym">
      <div className="boot" role="status">
        Dev English
      </div>
    </div>
  )
}

function Entry() {
  if (!convex) {
    if (isHome) return <PublicLanding />
    throw new Error('Defina VITE_CONVEX_URL (veja o README).')
  }
  const certCode = /^\/certificado\/([a-z0-9]{10})\/?$/.exec(location.pathname)?.[1]
  return (
    <SessionProvider client={convex}>
      {isHome ? <Home /> : certCode ? <CertificatePage code={certCode} /> : <App />}
    </SessionProvider>
  )
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <Entry />
    </ErrorBoundary>
  </StrictMode>,
)
