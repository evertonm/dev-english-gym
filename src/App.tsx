import { AdminDashboard } from './AdminDashboard'
import { HelpAssistant } from './features/HelpAssistant'
import { disablePush, enablePush, pushHour, pushStatus, registerSW, reportState } from './push'
import type { PushStatus } from './push'
import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { useAction, useConvexAuth, useMutation, useQuery } from 'convex/react'
import { useAuthActions } from './Session'
import { api } from '@convex/_generated/api'
import type { Id } from '@convex/_generated/dataModel'
import { mountGym } from '@/gym/engine'
import type { GymHandle } from '@/gym/engine'
import { GUEST_PRACTICE_LIMIT, parseLoginResume } from '@/gym/guest-practice'
import type { LoginResume } from '@/gym/guest-practice'
import { GUEST_LIMIT_SEEN, GUEST_LIMIT_SIGNED_IN } from '../shared/guest-metrics'
import { InterviewPanel } from './features/Interview'
import { StudyGuide } from './features/StudyGuide'
import { ChallengePanel } from './features/Challenge90'
import { PrivacyPanel } from './features/Privacy'
import { TERMS_VERSION } from '../shared/privacy'
import { ToolsPanel } from './features/Tools'
import { RehearsalPanel } from './features/Rehearsal'
import { PlansPanel } from './features/Plans'
import { CertsPanel, InvitePanel, LeaguePanel, ReportPanel } from './features/Social'
import { FirstDaily } from './features/FirstDaily'
import { anonId, newAttempt } from './features/firstDailyVisit'
import type { DailyEvent } from '../shared/firstDaily'
import { Onboarding } from './features/Onboarding'
import { Icon } from './features/Icon'
import type { OnboardChoice } from './features/Onboarding'
import { APP_ADMIN, APP_HOME, APP_PANELS, APP_TABS, normalizedPath } from '../shared/routes'
import { purposeOf } from '../shared/learning'

// Full-screen panels opened from the engine; each has its own URL.
const panelFromPath = (): string | null => {
  const path = normalizedPath(location.pathname)
  for (const key in APP_PANELS) if (APP_PANELS[key] === path) return key
  return null
}
const visit=new Map<string,string>()
const visitValue = (key:string) => visit.get(key) ?? ''
const saveForVisit = (key:string, value:string) => {
  if(value) visit.set(key,value)
  else visit.delete(key)
}
const REF_KEY = 'devenglish-ref'
const ONBOARD_KEY = 'devenglish-onboarded'
const REPORT_KEY = 'devenglish-report-week'
function returnUrl(){
  const url=new URL(location.href)
  const ref=visitValue(REF_KEY)
  if(ref && /^[a-z0-9]{6}$/.test(ref))url.searchParams.set('ref',ref)
  return url.href
}
// An invite link (?ref=CODE) is remembered until the visitor signs in, then claimed once.
{
  try {
    const u = new URL(location.href)
    const ref = u.searchParams.get('ref')
    if (ref && /^[a-z0-9]{6}$/i.test(ref)) {
      saveForVisit(REF_KEY, ref.toLowerCase())
      u.searchParams.delete('ref')
      history.replaceState(history.state, '', u.pathname + u.search + u.hash)
    }
  } catch {
    /* ignore */
  }
}

// "everton.martins@x.com" -> "EM"; "ana@x.com" -> "AN".
function initialsOf(email: string): string {
  const local = email.split('@')[0] ?? ''
  const parts = local.split(/[._-]+/).filter(Boolean)
  const s = parts.length >= 2 ? parts[0][0] + parts[1][0] : local.slice(0, 2)
  return s.toUpperCase()
}

type Modal = 'none' | 'login' | 'guest-login' | 'account' | 'admin'
const LOGIN_RESUME_KEY = 'devenglish-resume-after-login'

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null)
  const gymRef = useRef<GymHandle | null>(null)
  const loginResume = useRef<LoginResume | null>(null)
  const loginTrigger = useRef<HTMLElement | null>(null)
  const [mounted, setMounted] = useState(false)
  const { isAuthenticated, isLoading } = useConvexAuth()
  const { signOut } = useAuthActions()
  const progress = useQuery(api.progress.get, isAuthenticated ? {} : 'skip')
  const me = useQuery(api.progress.me, isAuthenticated ? {} : 'skip')
  const preferences = useMutation(api.progress.preferences)
  const begin = useMutation(api.progress.begin)
  const answer = useMutation(api.progress.answer)
  const finish = useMutation(api.progress.finish)
  const activity = useMutation(api.progress.activity)
  const lastPrefs = useRef('')
  const chat = useAction(api.ai.chat)
  const askHelp = useAction(api.ai.helpAssistant)
  const correct = useAction(api.ai.correct)
  const assessMission = useAction(api.ai.assessMission)
  const conversationFeedback = useAction(api.ai.conversationFeedback)
  const formulate = useAction(api.ai.formulate)
  const savePhrase = useMutation(api.mistakes.savePhrase)
  const transcribe = useAction(api.ai.transcribe)
  const dueQuery = useQuery(api.mistakes.due, isAuthenticated ? {} : 'skip')
  const quotaQuery = useQuery(api.ai.quota, isAuthenticated ? {} : 'skip')
  const initials = initialsOf(me && me.ok ? me.email : '')
  const quota = quotaQuery && quotaQuery.ok ? quotaQuery : null
  const addMistake = useMutation(api.mistakes.add)
  const reviewMistake = useMutation(api.mistakes.review)
  const track = useMutation(api.analytics.track)
  const tts = useAction(api.tts.speak)
  const vapid = useQuery(api.push.publicKey)
  const pushSubscribe = useMutation(api.push.subscribe)
  const pushUnsubscribe = useMutation(api.push.unsubscribe)
  const pushState = useMutation(api.push.state)
  const pushInfo = useRef<{ status: PushStatus; hour: number }>({ status: 'unsupported', hour: pushHour() })
  const deleteAccount = useAction(api.billing.deleteAccount)
  const [deleteError, setDeleteError] = useState('')
  const [deletingAccount, setDeletingAccount] = useState(false)
  const isAdmin = !!(quota && quota.admin)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const due = dueQuery && dueQuery.ok ? dueQuery.items : []
  const [requestedLogin] = useState(() => new URLSearchParams(location.search).get('entrar') === '1')
  const [modal, setModal] = useState<Modal>(requestedLogin ? 'login' : 'none')
  const [panel, setPanel] = useState<string | null>(null)
  const panelBack = useRef(APP_HOME)
  const [onboard, setOnboard] = useState(() => {
    if (normalizedPath(location.pathname) !== APP_HOME || requestedLogin || new URLSearchParams(location.search).has('code') || visitValue(ONBOARD_KEY)) return false
    // A returning visitor can explicitly replay the demo from the landing page.
    if (new URLSearchParams(location.search).get('daily') === '1') return true
    try { return !localStorage.getItem('devenglish-open') } catch { return true }
  })
  const [attempt] = useState(newAttempt)
  const [customize, setCustomize] = useState(false)
  const dailyEvent = (name: DailyEvent) => {
    void track({ name, anon: anonId(), props: attempt }).catch(() => undefined)
  }
  useEffect(() => {
    const url = new URL(location.href)
    if (url.searchParams.get('daily') === '1') {
      url.searchParams.delete('daily')
      url.searchParams.delete('utm_source')
      history.replaceState(history.state, '', url)
    }
  }, [])
  useEffect(() => {
    if (!requestedLogin) return
    const url = new URL(location.href)
    url.searchParams.delete('entrar')
    history.replaceState(history.state, '', url)
  }, [requestedLogin])
  const [notice, setNotice] = useState('')
  const claimReferral = useMutation(api.social.claimReferral)
  const weekly = useQuery(api.social.weeklyReport, isAuthenticated ? {} : 'skip')
  const openPanel = (name: string) => {
    const key = name.split(':')[0]
    if (!APP_PANELS[key]) return
    if (!panelFromPath()) panelBack.current = location.pathname
    try {
      history.pushState({ panel: name }, '', APP_PANELS[key])
    } catch {
      /* ignore */
    }
    setPanel(name)
  }
  const closePanel = () => {
    setPanel(null)
    try {
      history.replaceState({}, '', panelBack.current)
      window.dispatchEvent(new PopStateEvent('popstate'))
      if (panel === 'interview' && panelBack.current === APP_TABS.chat) {
        requestAnimationFrame(() => hostRef.current?.querySelector<HTMLElement>('[data-panel="interview"]')?.focus())
      }
    } catch {
      /* ignore */
    }
  }
  useEffect(() => {
    const onPop = () => {
      const key = panelFromPath()
      const stored = history.state?.panel
      setPanel(key && typeof stored === 'string' && stored.split(':')[0] === key ? stored : key)
    }
    window.addEventListener('popstate', onPop)
    onPop()
    return () => window.removeEventListener('popstate', onPop)
  }, [])
  // Claim a saved invite once signed in.
  useEffect(() => {
    const code = visitValue(REF_KEY)
    if (!isAuthenticated || !code) return
    void claimReferral({ code })
      .then((r) => {
        saveForVisit(REF_KEY, '')
        if (r.ok) setNotice(`Convite aceito: você ganhou +${r.ai} mensagens por dia com a IA durante ${r.days} dias.`)
      })
      .catch(() => undefined)
  }, [isAuthenticated, claimReferral])
  // Once a week, show how last week went (only to people who trained last week).
  useEffect(() => {
    if (!weekly || weekly.lastXp <= 0 || visitValue(REPORT_KEY) === weekly.week || panel || modal !== 'none' || onboard) return
    saveForVisit(REPORT_KEY, weekly.week)
    openPanel('report')
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weekly])
  const finishOnboarding = (c: OnboardChoice) => {
    if (!c.placement) revealBoard()
    saveForVisit(ONBOARD_KEY, c.purpose || '1')
    setOnboard(false)
    void track({ name: 'onboard', anon: anonId(), props: (c.purpose || 'none') + ':' + c.goal }).catch(() => undefined)
    gymRef.current?.patch({ goal: c.goal, purpose: purposeOf(c.purpose), purposeUpdatedAt: Date.now() })
    if (c.placement) gymRef.current?.startPlacement()
  }
  // The admin URL opens the metrics panel for administrators.
  useEffect(() => {
    const onPop = () => {
      const adminRoute = normalizedPath(location.pathname) === APP_ADMIN
      setModal(current => (adminRoute && isAdmin ? 'admin' : current === 'admin' ? 'none' : current))
    }
    onPop()
    window.addEventListener('popstate', onPop)
    return () => window.removeEventListener('popstate', onPop)
  }, [isAdmin])
  const mergedFor = useRef<string | null>(null)
  const lastServer = useRef('')
  const email = me && me.ok ? me.email : ''
  const conversationAccount = isAuthenticated && me?.ok && progress?.ok ? me.userId : null

  // The engine is mounted once; it reads the latest values through this ref.
  const live = useRef({ vapid, pushSubscribe, pushUnsubscribe, pushState, isAuthenticated, isLoading, preferences, begin, answer, finish, activity, chat, correct, assessMission, conversationFeedback, formulate, savePhrase, transcribe, tts, due, addMistake, reviewMistake, quota, initials, track, conversationAccount })
  live.current = { vapid, pushSubscribe, pushUnsubscribe, pushState, isAuthenticated, isLoading, preferences, begin, answer, finish, activity, chat, correct, assessMission, conversationFeedback, formulate, savePhrase, transcribe, tts, due, addMistake, reviewMistake, quota, initials, track, conversationAccount }

  useEffect(() => {
    const host = hostRef.current
    if (!host) return
    const handle = mountGym(host, {
      initial: () => null,
      rounds: {
        begin: target => live.current.begin({target}),
        answer: (id,index,choice) => live.current.answer({id,index,choice}),
        finish: (id,answers) => live.current.finish({id,answers}),
        activity: (target,answers) => live.current.activity({target,answers}),
      },
      save: p => {
        if (!live.current.conversationAccount || mergedFor.current !== live.current.conversationAccount) return
        const goal=p.goal??50,purpose=purposeOf(p.purpose)
        const m=p.dailyMission
        const mission=m && m.steps!==7 ? {id:m.missionId,steps:m.steps} : undefined
        const key=JSON.stringify([goal,purpose,mission])
        if(lastPrefs.current===key)return
        lastPrefs.current=key
        void live.current.preferences({goal,purpose,mission}).catch(()=>{
          lastPrefs.current=''
          setNotice('Não foi possível salvar as preferências.')
        })
      },
      isAuthed: () => !!live.current.conversationAccount,
      practiceAccess: () => live.current.conversationAccount ? 'member' : live.current.isLoading || live.current.isAuthenticated ? 'restoring' : 'guest',
      login: (target, limited = false) => {
        const pending = target ? { target, limited } : null
        if (limited && document.activeElement instanceof HTMLElement) loginTrigger.current = document.activeElement
        if (limited && loginResume.current?.target !== target) {
          void live.current.track({ name: GUEST_LIMIT_SEEN, anon: anonId() }).catch(() => undefined)
        }
        loginResume.current = pending
        try {
          if (pending) sessionStorage.setItem(LOGIN_RESUME_KEY, JSON.stringify(pending))
          else sessionStorage.removeItem(LOGIN_RESUME_KEY)
        } catch {}
        setModal(limited ? 'guest-login' : 'login')
      },
      account: () => {
        if (live.current.isLoading) return
        setModal(live.current.isAuthenticated ? 'account' : 'login')
      },
      accountLabel: () => live.current.isAuthenticated ? live.current.initials || 'Conta' : live.current.isLoading ? '…' : 'Entrar',
      chat: (scenario, history, level) => live.current.chat({ scenario, history, level }),
      conversationAccount: () => live.current.conversationAccount,
      correct: (lessonId, text) => live.current.correct({ lessonId, text }),
      assessMission: (missionId, text, level) => live.current.assessMission({ missionId, text, level }),
      conversationFeedback: (scenario, history, level) => live.current.conversationFeedback({ scenario, history, level }),
      formulate: (scenario, history, intention, level) => live.current.formulate({ scenario, history, intention, level }),
      savePhrase: (phrase) => live.current.savePhrase(phrase),
      transcribe: (audio, mime) => live.current.transcribe({ audio, mime }),
      tts: (text, lang) => live.current.tts({ text, lang }),
      push: () => pushInfo.current,
      pushEnable: async (hour) => {
        if(!live.current.conversationAccount){setModal('login');return pushInfo.current}
        const key = live.current.vapid
        if (!key) return pushInfo.current
        const status = await enablePush(key, anonId(), hour, live.current.pushSubscribe).catch(() => 'off' as PushStatus)
        pushInfo.current = { status, hour }
        if (status === 'on') {
          const p = gymRef.current?.getState()
          if (p) void reportState(p.last || '', p.streak || 0, live.current.pushState)
        }
        return pushInfo.current
      },
      pushDisable: async () => {
        const status = await disablePush(live.current.pushUnsubscribe)
        pushInfo.current = { ...pushInfo.current, status }
        return pushInfo.current
      },
      addMistake: (wrong, better, tip, practicePrompt, practiceAnswer) => {
        if (!live.current.isAuthenticated) return
        void live.current.addMistake({ wrong, better, tip, practicePrompt, practiceAnswer }).catch(() => undefined)
      },
      dueMistakes: () => {
        const now = Date.now()
        return live.current.due.filter((m) => m.due <= now)
      },
      quota: () => {
        const q = live.current.quota
        return q ? { used: q.used, limit: q.limit, monthlyUsed:q.monthlyUsed, monthlyLimit:q.monthlyLimit, rank: q.rank, next: q.next, admin: q.admin } : null
      },
      open: (name) => openPanel(name),
      track: (name, props) => {
        void live.current.track({ name, anon: anonId(), props }).catch(() => undefined)
      },
      reviewMistake: (id, ok) => {
        void live.current.reviewMistake({ id: id as Id<'mistakes'>, ok }).catch(() => undefined)
      },
    })
    gymRef.current = handle
    setMounted(true)
    // Service worker for reminders; then read whether this browser already has them on.
    void registerSW().then(async () => {
      const status = await pushStatus()
      if (gymRef.current !== handle) return
      pushInfo.current = { status, hour: pushHour() }
      handle.refresh()
    })
    // One "open" per device per day: daily actives and retention.
    try {
      const d = new Date().toISOString().slice(0, 10)
      if (localStorage.getItem('devenglish-open') !== d) {
        localStorage.setItem('devenglish-open', d)
        void live.current.track({ name: 'open', anon: anonId() }).catch(() => undefined)
      }
    } catch {
      /* storage unavailable */
    }
    return () => {
      handle.destroy()
      gymRef.current = null
    }
  }, [])

  // Keep the header button and AI panel in sync with the sign-in state.
  useEffect(() => {
    gymRef.current?.refresh()
    if (isAuthenticated) setModal((m) => (m === 'login' || m === 'guest-login' ? 'none' : m))

  }, [isAuthenticated, isLoading, mounted])

  // Show the review card as soon as the due list changes.
  const dueCount = due.length
  const quotaKey = quota ? `${quota.used}/${quota.limit}/${quota.admin}/${quota.monthlyUsed}` : ''
  useEffect(() => {
    gymRef.current?.refresh()
  }, [dueCount, quotaKey, initials, isAuthenticated, isLoading, conversationAccount])
  // Never merge guest data, another account or browser snapshots into the account.
  useEffect(() => {
    if (isLoading || !mounted) return
    if (!isAuthenticated) {
      if(mergedFor.current) gymRef.current?.reset()
      mergedFor.current=null
      lastPrefs.current=lastServer.current=''
      return
    }
    if (!progress?.ok || !me?.ok) return
    const p=progress.progress
    const snapshot=JSON.stringify(p)
    if(mergedFor.current===me.userId && lastServer.current===snapshot)return
    if(mergedFor.current!==me.userId)gymRef.current?.reset()
    mergedFor.current=me.userId
    lastServer.current=snapshot
    const m=p?.dailyMission
    lastPrefs.current=JSON.stringify([p?.goal??50,purposeOf(p?.purpose),m&&m.steps!==7?{id:m.missionId,steps:m.steps}:null])
    gymRef.current?.setState(structuredClone(p??{}))
    if(p&&pushInfo.current.status==='on')void reportState(p.last,p.streak,live.current.pushState)
  },[isAuthenticated,isLoading,mounted,progress,me])

  // Resume only after Convex confirms authentication and the account data has loaded.
  useEffect(() => {
    const gym = gymRef.current
    if (!gym || !isAuthenticated || !progress?.ok || !me?.ok || mergedFor.current !== me.userId || modal === 'login' || modal === 'guest-login') return
    let pending = loginResume.current
    loginResume.current = null
    try {
      pending ??= parseLoginResume(sessionStorage.getItem(LOGIN_RESUME_KEY))
      sessionStorage.removeItem(LOGIN_RESUME_KEY)
    } catch {}
    if (!pending) return
    loginTrigger.current = null
    if (pending.limited) void track({ name: GUEST_LIMIT_SIGNED_IN, anon: anonId() }).catch(() => undefined)
    gym.resumePractice(pending.target)
  }, [isAuthenticated, progress, me, mounted, modal, track])

  const privacySettings = useQuery(api.privacy.settings, isAuthenticated ? {} : 'skip')
  const acceptTerms = useMutation(api.privacy.acceptTerms)
  const [termsError,setTermsError] = useState('')
  const [termsBusy,setTermsBusy] = useState(false)
  const needsTerms = isAuthenticated && !!privacySettings && privacySettings.termsVersion !== TERMS_VERSION
  const termsOpen = needsTerms && modal === 'none' && panel !== 'privacy'
  const authed = isAuthenticated
  const showIntro = onboard && !authed && modal === 'none' && !panel
  const revealBoard = (completed = true) => {
    requestAnimationFrame(() => {
      if (hostRef.current?.hidden || !gymRef.current) return
      gymRef.current.revealBoard()
      if (completed) dailyEvent('daily_board')
    })
  }
  const endIntro = (action: 'skip' | 'login' | 'board') => {
    if (action !== 'board') dailyEvent(action === 'skip' ? 'daily_skip' : 'daily_login')
    saveForVisit(ONBOARD_KEY, action)
    setOnboard(false)
    if (action === 'login') setModal('login')
    else revealBoard(action === 'board')
  }
  const toLogin = () => {
    if (document.activeElement instanceof HTMLElement) loginTrigger.current = document.activeElement
    setModal('login')
  }
  // Use the same existing app routes without reloading the learner's in-memory progress.
  const navigateHelp = (href: string): boolean => {
    if (!href.startsWith('/app')) return false
    const url = new URL(href, location.origin)
    if (url.searchParams.get('entrar') === '1') {
      if (authed) setModal('account')
      else toLogin()
      return true
    }
    const name = Object.keys(APP_PANELS).find(key => APP_PANELS[key] === url.pathname)
    if (name) {
      if (panel !== name) openPanel(name)
      if (url.hash) {
        history.replaceState(history.state, '', url.pathname+url.hash)
        requestAnimationFrame(()=>document.getElementById(url.hash.slice(1))?.scrollIntoView({block:'start'}))
      }
      return true
    }
    if (Object.values(APP_TABS).some(path=>path===url.pathname)) {
      history.pushState({}, '', url.pathname)
      window.dispatchEvent(new PopStateEvent('popstate'))
      return true
    }
    return false
  }
  const panelTrack = (name: string) => (what: string) => void track({ name, anon: anonId(), props: what }).catch(() => undefined)
  const gs = progress?.ok ? progress.progress : null
  const certFocus = panel?.startsWith('cert:') ? Number(panel.split(':')[1]) : null

  return (
    <div className="gym">
      {!mounted && (
        <div className="boot" aria-hidden="true">
          Dev English
        </div>
      )}
      <div ref={hostRef} style={{ height: '100%' }} inert={showIntro || modal !== 'none' || panel !== null || termsOpen} hidden={showIntro} />
      {(modal === 'login' || modal === 'guest-login') && <LoginSheet key={modal} limited={modal === 'guest-login'} onClose={() => {
        loginResume.current = null
        try { sessionStorage.removeItem(LOGIN_RESUME_KEY) } catch {}
        setModal('none')
        if (modal === 'login' || modal === 'guest-login') {
          const trigger = loginTrigger.current
          loginTrigger.current = null
          requestAnimationFrame(() => {
            if (trigger?.isConnected) trigger.focus({ preventScroll: true })
            else hostRef.current?.querySelector<HTMLElement>('.today-practice .btn')?.focus({ preventScroll: true })
          })
        }
      }} />}
      <div style={{display:'contents'}} inert={modal !== 'none' || termsOpen}>
      {panel === 'privacy' && <PrivacyPanel key={conversationAccount ?? 'guest'} authed={authed} onClose={closePanel} onLogin={toLogin}
        onDelete={()=>{closePanel();setConfirmDelete(false);setModal('account')}}
        onDisablePush={async()=>{const status=await disablePush(pushUnsubscribe);pushInfo.current={...pushInfo.current,status};gymRef.current?.refresh()}} />}
      {panel === 'challenge' && <ChallengePanel key={conversationAccount ?? 'guest'} authed={authed} onClose={closePanel} onLogin={toLogin}
        onPractice={target => { closePanel(); requestAnimationFrame(()=>{ if(target==='chat')navigateHelp(APP_TABS.chat);else openPanel(target) }) }} />}
      {panel === 'help' && <StudyGuide
        key={conversationAccount ?? 'guest'}
        plan={gymRef.current?.getStudyPlan()}
        onSave={(purpose, goal) => {
          gymRef.current?.patch({ purpose: purposeOf(purpose), purposeUpdatedAt: Date.now(), goal })
          return gymRef.current?.getStudyPlan()
        }}
        onStart={key => {
          closePanel()
          requestAnimationFrame(() => gymRef.current?.startStudyStep(key))
        }}
        onPlacement={() => {
          closePanel()
          requestAnimationFrame(() => gymRef.current?.startPlacement())
        }}
        onOpen={name => { closePanel(); requestAnimationFrame(() => openPanel(name)) }}
        onClose={closePanel}
      />}
      {panel === 'interview' && <InterviewPanel authed={authed} onClose={closePanel} onLogin={toLogin} />}
      {panel === 'tools' && <ToolsPanel authed={authed} onClose={closePanel} onLogin={toLogin} />}
      {panel === 'rehearsal' && <RehearsalPanel key={conversationAccount ?? 'guest'} authed={authed} onClose={closePanel} onLogin={toLogin} />}
      {panel === 'plans' && <PlansPanel key={conversationAccount ?? 'guest'} authed={authed} onClose={closePanel} onLogin={toLogin} />}
      {panel === 'league' && <LeaguePanel authed={authed} onClose={closePanel} onLogin={toLogin} />}
      {panel === 'report' && <ReportPanel authed={authed} streak={gs?.streak ?? 0} onClose={closePanel} onLogin={toLogin} />}
      {panel === 'invite' && <InvitePanel authed={authed} onClose={closePanel} onLogin={toLogin} onTrack={panelTrack('ref_share')} />}
      {(panel === 'certs' || panel?.startsWith('cert:')) && (
        <CertsPanel authed={authed} verifiedBosses={progress?.ok ? progress.progress?.verifiedBosses ?? [] : []} focus={certFocus} onClose={closePanel} onLogin={toLogin} onTrack={panelTrack('cert_share')} />
      )}
      </div>
      {showIntro && isLoading && <div className="boot" role="status">Dev English</div>}
      {showIntro && !isLoading && (customize
        ? <Onboarding onDone={finishOnboarding} onSkip={() => endIntro('board')} />
        : <FirstDaily onTrack={dailyEvent} onExit={endIntro} onPlan={() => {
            dailyEvent('daily_plan')
            setCustomize(true)
          }} />
      )}
      {notice && (
        <div className="sheet-bg" role="dialog" aria-label="Aviso" onClick={() => setNotice('')}>
          <div className="sheet">
            <p style={{ margin: 0 }}>{notice}</p>
            <button className="btn" type="button" onClick={() => setNotice('')}>
              Valeu!
            </button>
          </div>
        </div>
      )}
      {termsOpen && <div className="sheet-bg" role="dialog" aria-modal="true" aria-label="Atualização dos termos"><div className="sheet">
        <p className="sheet-title">Termos de uso atualizados</p>
        <p>Leia os <a href="/termos.html" target="_blank" rel="noopener noreferrer">Termos de uso</a> e a <a href="/privacidade.html" target="_blank" rel="noopener noreferrer">Política de privacidade</a>. O aceite dos termos não substitui as bases legais de tratamento nem limita seus direitos.</p>
        <button type="button" className="btn" disabled={termsBusy} onClick={async()=>{setTermsBusy(true);setTermsError('');try{await acceptTerms({version:TERMS_VERSION})}catch{setTermsError('Não foi possível registrar o aceite. Tente novamente.')}finally{setTermsBusy(false)}}}>Tenho 18 anos ou mais e aceito os termos</button>
        <button type="button" className="btn alt" onClick={()=>openPanel('privacy')}>Meus dados e privacidade</button>
        <button type="button" className="linkbtn" onClick={()=>setModal('account')}>Gerenciar ou sair da conta</button>
        {termsError&&<p role="alert">{termsError}</p>}
      </div></div>}
      {modal === 'account' && (
        <div className="sheet-bg" role="dialog" aria-label="Sua conta">
          <div className="sheet">
            <p className="sheet-title">Sua conta</p>
            <p className="note">
              Conectado como <b>{email || '…'}</b>. Seu progresso fica salvo e sincroniza em qualquer
              aparelho.
            </p>
            {isAdmin && (
              <button
                className="btn alt"
                type="button"
                onClick={() => {
                  try {
                    history.pushState({}, '', APP_ADMIN)
                  } catch {
                    /* ignore */
                  }
                  setModal('admin')
                }}
              >
                <Icon name="chart-bar" /> Painel de métricas
              </button>
            )}
            <button
              className="btn alt"
              type="button"
              onClick={async () => {
                // Leaving clears this device, so the next person starts fresh.
                // The account keeps everything on the server and comes back on the next sign-in.
                try { await signOut() } catch { setNotice('Não foi possível sair. Verifique sua conexão e tente novamente.'); return }
                gymRef.current?.reset()
                setModal('none')
              }}
            >
              Sair da conta
            </button>
            <button className="btn" type="button" onClick={() => setModal('none')}>
              Fechar
            </button>
            <button type="button" className="btn alt" onClick={()=>{setModal('none');openPanel('privacy')}}>Meus dados e privacidade</button>
            <p className="legal">
              <a href="/privacidade.html" target="_blank" rel="noopener">Privacidade</a> ·{' '}
              <a href="/termos.html" target="_blank" rel="noopener">Termos de uso</a>
            </p>
            <button
              className={'linkdanger' + (confirmDelete ? ' armed' : '')}
              type="button"
              disabled={deletingAccount}
              onClick={async () => {
                if (!confirmDelete) {
                  setConfirmDelete(true)
                  return
                }
                setDeletingAccount(true)
                setDeleteError('')
                try {
                  const result = await deleteAccount({})
                  if (!result.ok) {
                    setDeleteError('Não consegui cancelar a cobrança no Stripe. Sua conta foi preservada. Tente novamente ou fale com o suporte.')
                    return
                  }
                } catch { setDeleteError('Não consegui excluir a conta agora. Tente novamente.'); return }
                finally { setDeletingAccount(false) }
                await disablePush(pushUnsubscribe).catch(()=>undefined)
                await signOut().catch(()=>undefined)
                gymRef.current?.reset()
                try { for(const key of Object.keys(localStorage)) if(key.startsWith('devenglish')||key.startsWith('gym.')) localStorage.removeItem(key) } catch {}
                try { for(const key of Object.keys(sessionStorage)) if(key.startsWith('devenglish')||key.startsWith('gym.')) sessionStorage.removeItem(key) } catch {}
                setConfirmDelete(false)
                setModal('none')
              }}
            >
              {deletingAccount ? 'Cancelando assinatura e excluindo…' : confirmDelete ? 'Confirmar exclusão e cancelar assinatura (não dá para desfazer)' : 'Excluir minha conta e meus dados'}
            </button>
            {deleteError && <p role="alert" className="practice-error">{deleteError}</p>}
          </div>
        </div>
      )}
      <HelpAssistant
        key={conversationAccount ?? (authed ? 'auth-loading' : 'guest')}
        authed={authed}
        hidden={!mounted || modal !== 'none' || termsOpen || (onboard && !authed) || !!notice || (authed && !privacySettings)}
        askAi={authed ? question=>askHelp({question}) : undefined}
        onNavigate={navigateHelp}
      />
      {modal === 'admin' && isAdmin && (
        <AdminDashboard
          onClose={() => {
            try {
              history.replaceState({}, '', APP_TABS.me)
              window.dispatchEvent(new PopStateEvent('popstate'))
            } catch {
              /* ignore */
            }
            setModal('none')
          }}
        />
      )}
    </div>
  )
}

function LoginSheet({ limited, onClose }: { limited: boolean; onClose: () => void }) {
  const { signIn } = useAuthActions()
  const providers = useQuery(api.account.providers)
  const [flow, setFlow] = useState<'signIn' | 'signUp' | 'email-verification' | 'reset' | 'reset-verification'>(limited ? 'signUp' : 'signIn')
  const [email, setEmail] = useState('')
  const [notice, setNotice] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const titleRef = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true })
  }, [])

  const initial = flow === 'signIn' || flow === 'signUp'
  const signUp = flow === 'signUp'
  const codeStep = flow === 'email-verification' || flow === 'reset-verification'
  const resetStep = flow === 'reset' || flow === 'reset-verification'
  const changeFlow = (next: typeof flow) => {
    setError(null)
    setNotice(null)
    setFlow(next)
  }

  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (busy) return
    setError(null)
    setNotice(null)
    const fd = new FormData(e.currentTarget)
    const address = email.trim().toLowerCase()
    fd.set('email', address)
    fd.set('flow', flow)
    if (codeStep) {
      const code = String(fd.get('code') ?? '').trim()
      if (!/^\d{8}$/.test(code)) {
        setError('Digite os 8 números do código recebido.')
        return
      }
      fd.set('code', code)
    }
    if (initial || flow === 'reset-verification') {
      const password = String(fd.get(flow === 'reset-verification' ? 'newPassword' : 'password') ?? '')
      if (password.length < 8) {
        setError('A senha precisa ter pelo menos 8 caracteres.')
        return
      }
    }
    setBusy(true)
    try {
      const result = await signIn('password', fd)
      if (result.signingIn) return
      if (initial) {
        setFlow('email-verification')
        setNotice('Enviamos um código para seu e-mail. Confira também a caixa de spam.')
      } else if (flow === 'reset') {
        setFlow('reset-verification')
        setNotice('Se este e-mail tiver cadastro com senha, você receberá um código. Confira também o spam.')
      } else {
        setError('Código inválido ou expirado. Solicite outro e tente novamente.')
      }
    } catch (err) {
      const msg = String((err as Error)?.message ?? '')
      if (flow === 'signUp' && /EMAIL_IN_USE|already exists/i.test(msg)) {
        setError('Esse e-mail já tem conta. Entre com sua senha ou com o Google/LinkedIn usado antes.')
      } else if (flow === 'reset') {
        // Do not distinguish unknown accounts from mail delivery failures.
        setFlow('reset-verification')
        setNotice('Se este e-mail tiver cadastro com senha, você receberá um código. Confira também o spam.')
      } else if (codeStep) {
        setError('Código inválido ou expirado. Confira o e-mail ou solicite outro código.')
      } else if (flow === 'signUp') {
        setError('Não consegui concluir o cadastro. Se a conta já foi criada, tente entrar para receber o código.')
      } else {
        setError('Não consegui entrar. Confira e-mail e senha ou tente recuperar o acesso.')
      }
    } finally {
      setBusy(false)
    }
  }

  const title = flow === 'email-verification' ? 'Confirme seu e-mail'
    : flow === 'reset' ? 'Recuperar senha'
    : flow === 'reset-verification' ? 'Definir nova senha'
    : limited ? 'Continue treinando com uma conta grátis' : signUp ? 'Criar conta grátis' : 'Entrar'
  return (
    <div className="sheet-bg login-sheet-bg" role="dialog" aria-label={title} aria-modal="true" onKeyDown={(event) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose() }
    }}>
      <div className="sheet">
        <p className="sheet-title" ref={titleRef} tabIndex={-1}>{title}</p>
        {limited && initial && (
          <p className="note">
            Você concluiu suas {GUEST_PRACTICE_LIMIT} atividades grátis. Entre para começar a acumular XP na sua conta. O treino de visitante é uma demonstração.
          </p>
        )}
        {initial && (providers?.google || providers?.linkedin) && (
          <div className="social">
            {providers?.google && (
              <button className="btn social-btn" type="button" onClick={() => {
                void signIn('google', { redirectTo: returnUrl() }).catch(()=>setError("Não foi possível iniciar o login. Tente novamente."))
              }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#EA4335" d="M12 10.2v3.9h5.5c-.2 1.3-1.6 3.9-5.5 3.9-3.3 0-6-2.7-6-6.1s2.7-6.1 6-6.1c1.9 0 3.1.8 3.8 1.5l2.6-2.5C16.8 3.3 14.6 2.3 12 2.3 6.6 2.3 2.3 6.6 2.3 12s4.3 9.7 9.7 9.7c5.6 0 9.3-3.9 9.3-9.5 0-.6-.1-1.1-.2-1.6H12z"/></svg>
                Continuar com Google
              </button>
            )}
            {providers?.linkedin && (
              <button className="btn social-btn" type="button" onClick={() => {
                void signIn('linkedin', { redirectTo: returnUrl() }).catch(()=>setError("Não foi possível iniciar o login. Tente novamente."))
              }}>
                <svg viewBox="0 0 24 24" aria-hidden="true"><rect width="24" height="24" rx="4" fill="#0A66C2"/><path fill="#fff" d="M7 9.5h2.6V18H7zM8.3 5.5a1.5 1.5 0 1 1 0 3 1.5 1.5 0 0 1 0-3zM11.2 9.5h2.5v1.2c.4-.7 1.3-1.4 2.7-1.4 2.8 0 3.3 1.8 3.3 4.2V18h-2.6v-4c0-1 0-2.2-1.3-2.2s-1.6 1-1.6 2.1V18h-2.6z"/></svg>
                Continuar com LinkedIn
              </button>
            )}
            <p className="or"><span>ou com e-mail</span></p>
          </div>
        )}
        <form onSubmit={submit} className="sheet-form">
          {initial && !limited && <p className="note">Salve seu progresso em qualquer aparelho e converse com a IA.</p>}
          {codeStep ? <p className="note">E-mail: <strong>{email}</strong>. O código vale por 15 minutos.</p> :
            <input name="email" type="email" required autoComplete="email" autoCorrect="off" autoCapitalize="none" spellCheck={false} placeholder="seu@email.com" aria-label="E-mail" value={email} onChange={e=>setEmail(e.target.value)} disabled={busy} />}
          {codeStep && <input key={flow} name="code" type="text" inputMode="numeric" autoComplete="one-time-code" autoCorrect="off" autoCapitalize="none" spellCheck={false} required pattern="[0-9]{8}" maxLength={8} placeholder="Código de 8 dígitos" aria-label="Código de verificação" disabled={busy} />}
          {(initial || flow === 'reset-verification') && <input
            key={flow}
            name={flow === 'reset-verification' ? 'newPassword' : 'password'}
            type="password"
            required
            minLength={8}
            autoComplete={signUp || resetStep ? 'new-password' : 'current-password'}
            autoCorrect="off"
            autoCapitalize="none"
            spellCheck={false}
            placeholder={signUp ? 'Crie uma senha (mín. 8 caracteres)' : resetStep ? 'Nova senha (mín. 8 caracteres)' : 'Sua senha'}
            aria-label={resetStep ? 'Nova senha' : 'Senha'}
            disabled={busy}
          />}
          <button className="btn" type="submit" disabled={busy}>
            {busy ? 'Aguarde…' : flow === 'reset' ? 'Enviar código' : flow === 'reset-verification' ? 'Salvar nova senha' : codeStep ? 'Confirmar e-mail' : signUp ? 'Criar conta' : 'Entrar'}
          </button>
          {initial ? <>
            <button className="link" type="button" disabled={busy} onClick={() => changeFlow(signUp ? 'signIn' : 'signUp')}>
              {signUp ? 'Já tenho conta' : 'Não tem conta? Criar agora'}
            </button>
            {!signUp && <button className="link" type="button" disabled={busy} onClick={() => changeFlow('reset')}>Esqueci minha senha</button>}
          </> : <>
            {codeStep && <button className="link" type="button" disabled={busy} onClick={() => changeFlow(resetStep ? 'reset' : 'signIn')}>
              {resetStep ? 'Solicitar outro código' : 'Entrar novamente para receber outro código'}
            </button>}
            <button className="link" type="button" disabled={busy} onClick={() => changeFlow('signIn')}>Voltar ao login</button>
          </>}
        </form>
        {notice && <p className="note" role="status">{notice}</p>}
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn alt" type="button" onClick={onClose}>
          Agora não
        </button>
        <p className="legal">
          Após entrar, confirme o aceite dos <a href="/termos.html" target="_blank" rel="noopener">Termos de uso</a>. Consulte a{' '}
          <a href="/privacidade.html" target="_blank" rel="noopener">Política de privacidade</a>.
        </p>
      </div>
    </div>
  )
}
