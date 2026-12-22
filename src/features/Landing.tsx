import { dailyHref } from './firstDailyVisit'
import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { animate } from 'animejs/animation'
import { cubicBezier } from 'animejs/easings'
import { GUEST_PRACTICE_LIMIT } from '../gym/guest-practice'
import { APP_TABS } from '../../shared/routes'
import { LandingIntro } from './LandingIntro'
import { WORLD_NAMES, WORLD_TAGS } from '../gym/worlds'
import './landing.css'

const scenarios = [
  {
    title: 'Daily',
    prompt: 'Any blockers on your side?',
    answers: ['I have a difficulty with the API response.', 'I’m blocked on the API response.'],
    feedback: 'Use “I’m blocked on…” para dizer o que está travando seu trabalho.',
    hint: 'Na daily, “I’m blocked on…” é uma forma natural de introduzir um impedimento.',
    correct: 1,
  },
  {
    title: 'Code review',
    prompt: 'Could you add a test for this edge case?',
    answers: ['I’ll cover that case and push an update.', 'I will make a test and send a new code.'],
    feedback: '“Cover that case” é uma forma natural de dizer que o teste vai cobrir esse cenário.',
    hint: '“Add a test” ou “cover that case” soa mais natural do que “make a test”.',
    correct: 0,
  },
  {
    title: 'Entrevista',
    prompt: 'How long have you worked with Node.js?',
    answers: ['I’ve worked with Node.js for four years.', 'I work with Node.js since four years.'],
    feedback: 'Use “I’ve worked” para falar de uma experiência que começou no passado e continua. “For” indica a duração.',
    hint: 'Para indicar a duração de algo que continua até hoje, use “I’ve worked… for…”.',
    correct: 0,
  },
] as const

const worlds = [
  { title: 'Conte o que você fez na daily.', note: 'Descreva o que aconteceu, peça ajuda e responda a comentários de PR.', example: 'I fixed the login bug yesterday.', image: '/bosses/boss-1.webp' },
  { title: 'Apresente sua experiência.', note: 'Conte histórias de projetos e explique sua contribuição em entrevistas.', example: 'Let me walk you through what I built.', image: '/bosses/boss-2.webp' },
  { title: 'Defenda uma decisão técnica.', note: 'Compare opções, explique riscos e negocie alternativas.', example: 'If the build fails, we’ll roll back.', image: '/bosses/boss-3.webp' },
  { title: 'Conduza conversas difíceis.', note: 'Dê feedback, alinhe expectativas e lidere discussões de time.', example: 'I’d like to hear how you see this.', image: '/bosses/boss-4.webp' },
  { title: 'Comunique decisões complexas.', note: 'Adapte seu tom para conversas de liderança e apresentações.', example: 'Here’s the trade-off we need to consider.', image: '/bosses/boss-5.webp' },
] as const

const sections = [
  ['#desafio', '90 dias'],
  ['#conversacao', 'Conversação'],
  ['#trilha', 'Trilha'],
  ['#duvidas', 'Dúvidas'],
] as const

const features = [
  { number:'01', tag:'SEU RITMO', title:'Plano de estudos', description:'Defina um objetivo, escolha sessões de 5, 10 ou 20 minutos e siga a próxima atividade com seu progresso sincronizado.', href:'/app/ajuda', action:'Montar meu plano' },
  { number:'02', tag:'CARREIRA GLOBAL', title:'Entrevistas com IA', description:'Treine nove modalidades: recrutador, técnica, comportamental, CTO, carreira global, autonomia, conflitos, comunicação escrita e system design.', href:'/app/entrevista', action:'Explorar entrevistas' },
  { number:'03', tag:'INGLÊS NO TRABALHO', title:'Conversação e ensaios', description:'Pratique dailies e situações de trabalho por voz ou texto. Ensaie uma reunião antes de encarar a conversa real.', href:'/app/ensaio', action:'Ensaiar uma conversa' },
  { number:'04', tag:'ESCRITA PROFISSIONAL', title:'Corretor de inglês', description:'Pratique mensagens para o trabalho, revise a escrita e receba sugestões de como se expressar com mais naturalidade.', href:'/app/corretor', action:'Conhecer o corretor' },
  { number:'05', tag:'APRENDA JOGANDO', title:'Mundos, missões e XP', description:'Avance pelos cinco mundos principais, do A2 ao C2, com aulas, desafios, revisão e certificados verificáveis ao concluir cada mundo.', href:'/app/mundos', action:'Explorar os mundos' },
  { number:'06', tag:'PONTO DE PARTIDA', title:'Teste seu inglês', description:'Responda a 12 perguntas de inglês técnico, sem cadastro. Veja sua pontuação e as explicações de cada resposta.', href:'/teste-ingles-dev', action:'Fazer teste gratuito' },
] as const

const steps = [
  ['Encontre seu ponto de partida', 'Experimente o teste gratuito ou use o nivelamento do aplicativo.'],
  ['Monte seu plano de estudos', 'Escolha seu objetivo e seu ritmo; siga a próxima aula ou atividade sugerida.'],
  ['Pratique, revise e avance', 'Use a IA para treinar situações profissionais, revise o que aprendeu e desbloqueie novos mundos.'],
] as const

const questions = [
  ['Vou ficar fluente em 90 dias?', 'Os 90 dias são uma meta de prática e não uma garantia de fluência. Com 10 minutos por dia, você terá 15 horas de treino. Seu avanço depende do nível inicial, da frequência e da prática; adapte o roteiro ao seu ritmo.'],
  ['Preciso criar conta para experimentar?', `Você pode fazer ${GUEST_PRACTICE_LIMIT} atividades sem login. Depois, crie sua conta para guardar o progresso e continuar.`],
  ['Qual nível de inglês eu preciso ter?', 'A trilha vai do A2 ao C2. O teste de nível ajuda a escolher por onde começar.'],
  ['O que acontece se eu errar uma resposta?', 'Você recebe feedback com uma forma mais natural de responder. Na demonstração, pode testar a outra opção na hora.'],
  ['Preciso usar o microfone?', 'Na entrevista simulada, você pode praticar por voz ou escrever suas respostas.'],
  ['Como desbloqueio o próximo mundo?', 'Ao vencer o chefão do seu mundo atual, você libera o seguinte.'],
  ['A trilha tem certificado?', 'Os mundos principais têm um certificado verificável após a conclusão. Não é certificação oficial de proficiência.'],
  ['Posso montar meu próprio plano?', 'Sim. Escolha objetivo e sessões de 5, 10 ou 20 minutos. O plano organiza as atividades da trilha de acordo com seu progresso.'],
  ['A entrevista é só técnica?', 'Não. São nove modalidades, incluindo conflitos, autonomia, comunicação escrita e carreira global.'],
  ['É gratuito?', 'A trilha e a revisão têm acesso gratuito. A primeira daily tem uma demonstração limitada de IA sem cadastro. Os demais recursos de IA exigem conta e possuem cotas, consulte Planos e uso da IA no app para ver as condições atuais.'],
] as const

const tagline = ['Aprenda inglês.', 'Construa sua carreira.'] as const
const orbitAngle = (position: number) => position * 72 - 90
const landEase = cubicBezier(.22, 1, .36, 1)

function Header({ onLogin }: { onLogin: () => void }) {
  const menu = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)

  const openMenu = () => {
    menu.current?.showModal()
    setOpen(true)
  }

  return (
    <header className="lp-header">
      <div className="lp-header-bar">
        <a href="/" aria-current="page"><Brand /></a>
        <nav aria-label="Seções da página">
          {sections.map(([href, label]) => <a key={href} href={href}>{label}</a>)}
        </nav>
        <button className="lp-login button-sm" type="button" onClick={onLogin}>Entrar</button>
        <button className="lp-menu-toggle" type="button" aria-label="Abrir menu" aria-controls="lp-menu" aria-expanded={open} onClick={openMenu}>
          <span /><span />
        </button>
      </div>
      <dialog id="lp-menu" className="lp-menu" ref={menu} onClose={() => setOpen(false)} aria-label="Menu">
        <div className="lp-menu-top">
          <Brand />
          <button className="lp-menu-toggle" type="button" aria-label="Fechar menu" data-close onClick={() => menu.current?.close()}>
            <span /><span />
          </button>
        </div>
        <nav aria-label="Seções da página">
          {sections.map(([href, label], index) => (
            <a key={href} href={href} className="heading-4" style={{ '--index': index } as CSSProperties} onClick={() => menu.current?.close()}>{label}</a>
          ))}
        </nav>
      </dialog>
    </header>
  )
}

function Brand() {
  return (
    <span className="lp-brand body-4">
      <img src="/logo192.png" width="38" height="38" alt="" />
      <span>Dev English<span className="lp-brand-gym">Gym</span></span>
    </span>
  )
}

function StartButton({ onStart }: { onStart: () => void }) {
  return (
    <button className="lp-button button-md" type="button" onClick={onStart}>
      Começar treino grátis <span className="lp-arrow" aria-hidden="true">↗</span>
    </button>
  )
}

const challenge = [
  { period: 'Dias 1–30', goal: 'Destrave o básico', description: 'Pratique sua apresentação, updates de daily e como pedir ajuda quando estiver bloqueado.', example: 'Yesterday I fixed a bug. Today I’ll add tests.', href: '/app/ajuda', action: 'Montar meu plano' },
  { period: 'Dias 31–60', goal: 'Converse com o time', description: 'Ensaie reuniões, explique problemas, responda a code reviews e pratique conversação por voz ou texto.', example: 'Could you walk me through this change?', href: '/app/conversa', action: 'Treinar conversação' },
  { period: 'Dias 61–90', goal: 'Prepare sua próxima entrevista', description: 'Conte sua experiência, explique decisões técnicas e simule entrevistas internacionais com IA.', example: 'Let me explain the trade-offs.', href: '/app/entrevista', action: 'Simular uma entrevista' },
] as const

function ChallengeRoadmap() {
  return (
    <section className="lp-wrap lp-challenge" id="desafio" aria-labelledby="challenge-title">
      <div className="lp-challenge-head">
        <div>
          <h2 id="challenge-title" className="heading-2">90 dias. Um objetivo real.</h2>
          <p className="body-2">Sua jornada acompanha os dias de prática, 13 metas semanais e dois testes para comparar sua evolução.</p>
        </div>
        <div className="lp-challenge-duration">
          <strong>10 min</strong><span>por dia · 15 horas em 90 dias</span>
        </div>
      </div>
      <ol className="lp-challenge-grid">
        {challenge.map(phase => (
          <li key={phase.period}>
            <p className="lp-challenge-period caption-3">{phase.period}</p>
            <h3 className="heading-6">{phase.goal}</h3>
            <p className="body-5">{phase.description}</p>
            <p className="lp-challenge-example body-4" lang="en">“{phase.example}”</p>
            <a href={phase.href} className="button-sm">{phase.action} <span aria-hidden="true">↗</span></a>
          </li>
        ))}
      </ol>
      <div className="lp-challenge-bottom">
        <div>
          <p className="body-1">Comece grátis. Evolua no seu ritmo.</p>
          <p className="caption-1">A trilha e a revisão são gratuitas. Depois da demonstração, a IA exige conta e tem cotas; <a href="/app/planos">consulte os planos</a>.</p>
          <p className="caption-1">O desafio é uma meta de prática, não uma garantia de fluência. Resultados variam conforme seu nível e dedicação.</p>
        </div>
        <a className="lp-button button-md" href="/app/desafio">Começar desafio grátis <span aria-hidden="true">↗</span></a>
      </div>
    </section>
  )
}

function ConversationFeature() {
  return (
    <section className="lp-wrap lp-conversation" id="conversacao" aria-labelledby="conversation-title" data-lp-reveal>
      <div className="lp-conversation-copy">
        <h2 id="conversation-title" className="heading-2">A próxima daily pode ser em inglês.</h2>
        <p className="body-2">Simule conversas de trabalho por voz ou texto, receba sugestões de inglês e pratique situações que fazem parte da rotina de um time internacional.</p>
        <div className="lp-conversation-action">
          <a className="lp-button button-md" href={APP_TABS.chat}>Ir para conversação <span className="lp-arrow" aria-hidden="true">↗</span></a>
          <p className="caption-1">Entre na sua conta para iniciar uma conversa.</p>
        </div>
      </div>
      <figure className="lp-chat-preview lp-glass-panel">
        <figcaption className="caption-3">Exemplo de conversa na daily</figcaption>
        <div className="lp-chat-turn">
          <span className="caption-3">IA</span>
          <p className="body-1" lang="en">Any blockers today?</p>
        </div>
        <div className="lp-chat-turn lp-chat-you">
          <span className="caption-3">Você</span>
          <p className="body-1" lang="en">I’m with a problem in the API.</p>
        </div>
        <div className="lp-chat-tip">
          <span className="caption-3">Mais natural</span>
          <p className="body-1" lang="en">I’m blocked on an API issue.</p>
        </div>
      </figure>
    </section>
  )
}

function PracticeDemo() {
  const [demo, setDemo] = useState<{ selected: number; answer: number | null }>({
    selected: 0, answer: null,
  })
  const example = scenarios[demo.selected]
  const solved = demo.answer === example.correct
  return (
    <section className="lp-stage lp-glass-panel" id="demo" aria-label="Experimente um treino">
      <div className="lp-demo-switch" role="group" aria-label="Situação de trabalho">
        {scenarios.map((item, selected) => (
          <button key={item.title} type="button" aria-pressed={demo.selected === selected}
            onClick={() => {
              if (demo.selected !== selected || demo.answer !== null) setDemo({ selected, answer: null })
            }}>
            <span className="body-5">{item.title}</span>
          </button>
        ))}
      </div>
      <div className="lp-exercise">
        <div className="lp-exercise-copy" key={demo.selected}>
          <p className="lp-exercise-prompt heading-4" lang="en">“{example.prompt}”</p>
          <p className="lp-choose caption-1">Como você responderia?</p>
        </div>
        <div className="lp-exercise-interaction">
          <div className="lp-choices" role="group" aria-label="Opções de resposta">
            {example.answers.map((answer, index) => (
              <button className="button-sm" key={answer} type="button" lang="en" aria-pressed={demo.answer === index}
                data-outcome={demo.answer === index ? (solved ? 'correct' : 'retry') : undefined}
                onClick={() => setDemo({ ...demo, answer: index })}>
                <span>{answer}</span>
                <span className="lp-arrow" aria-hidden="true">{demo.answer === index && solved ? '✓' : '→'}</span>
              </button>
            ))}
          </div>
          <div className="lp-exercise-feedback caption-1" role="status">
            {demo.answer !== null && <p><strong>{solved ? 'Boa resposta.' : 'Tente outra opção.'}</strong> {solved ? example.feedback : example.hint}</p>}
          </div>
        </div>
      </div>
    </section>
  )
}

function TrainingTrack() {
  const [selected, setSelected] = useState(0)
  const stage = worlds[selected]
  const arm = useRef<HTMLDivElement>(null)
  const bearing = useRef({ angle: orbitAngle(0) })

  useEffect(() => {
    const pointer = arm.current
    if (!pointer) return
    const state = bearing.current
    const diff = ((orbitAngle(selected) - state.angle) % 360 + 540) % 360 - 180
    if (!diff) return
    const angle = state.angle + diff
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      state.angle = angle
      pointer.style.rotate = `${angle}deg`
      return
    }
    const rotation = animate(state, {
      angle,
      duration: 500,
      ease: landEase,
      onRender: () => { pointer.style.rotate = `${state.angle}deg` },
    })
    return () => { rotation.cancel() }
  }, [selected])

  return (
    <section className="lp-track" id="trilha" aria-labelledby="track-title" data-lp-reveal>
      <div className="lp-wrap">
        <div className="lp-section-intro">
          <h2 id="track-title" className="heading-2">Todo mundo tem um chefão.</h2>
          <p className="body-2">Explore o que você pratica em cada nível, do A2 ao C2.</p>
        </div>
        <div className="lp-world lp-glass-panel">
          <div className="lp-orbit" role="group" aria-label="Prévia dos níveis de inglês">
            <div className="lp-orbit-ring" aria-hidden="true" />
            <div className="lp-orbit-arm" ref={arm} aria-hidden="true" />
            <div className="lp-orbit-core">
              <img key={selected} src={stage.image} width="320" height="320" loading="lazy" decoding="async" alt={`Chefão de ${WORLD_NAMES[selected]}`} />
            </div>
            {worlds.map((_, index) => {
              const angle = orbitAngle(index) * Math.PI / 180
              const point = {
                '--x': `${50 + Math.cos(angle) * 36}%`,
                '--y': `${50 + Math.sin(angle) * 36}%`,
              } as CSSProperties
              return (
                <button key={WORLD_TAGS[index]} className="lp-orbit-node button-sm" type="button" style={point}
                  aria-label={`${WORLD_TAGS[index]} ${WORLD_NAMES[index]}`} aria-pressed={index === selected}
                  onClick={() => setSelected(index)}>
                  {WORLD_TAGS[index]}
                </button>
              )
            })}
          </div>
          <article className="lp-world-copy" aria-live="polite" aria-atomic="true">
            <div key={selected}>
              <p className="caption-3">{WORLD_TAGS[selected]} · {WORLD_NAMES[selected]}</p>
              <h3 className="heading-3">{stage.title}</h3>
              <p className="body-5">{stage.note}</p>
              <p className="lp-world-example body-4" lang="en">“{stage.example}”</p>
            </div>
          </article>
        </div>
        <p className="lp-track-detail caption-1">Certificado verificável ao concluir cada mundo principal.</p>
      </div>
    </section>
  )
}

function Tagline() {
  return (
    <section className="lp-tagline" aria-label={tagline.join(' ')}>
      <div className="lp-wrap lp-tagline-sticky">
        <p className="heading-1" aria-hidden="true">
          {tagline.map(line => (
            <span className="lp-tagline-line" key={line}>
              {line.split(' ').map(word => <span key={word} className="lp-tagline-word">{word}</span>)}
            </span>
          ))}
        </p>
      </div>
    </section>
  )
}

export function Landing({ onStart, onLogin }: { onStart: () => void; onLogin: () => void }) {
  const page = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const root = page.current
    if (!root || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const quote = root.querySelector<HTMLElement>('.lp-tagline')
    if (!quote) return
    const words = [...quote.querySelectorAll<HTMLElement>('.lp-tagline-word')]
    let frame = 0
    let revealed = 0
    quote.dataset.motion = 'true'
    const update = () => {
      frame = 0
      const viewport = root.getBoundingClientRect()
      const distance = quote.getBoundingClientRect().top - viewport.top
      const progress = (viewport.height * .65 - distance) / (viewport.height * .68)
      const count = Math.min(words.length, Math.floor(progress * words.length))
      while (revealed < count) words[revealed++].dataset.lit = 'true'
      if (revealed === words.length) root.removeEventListener('scroll', schedule)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update)
    }
    root.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    schedule()

    const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.setAttribute('data-visible', '')
        observer?.unobserve(entry.target)
      }
    }, { root, threshold: .08 })
    root.querySelectorAll('[data-lp-reveal]').forEach(section => observer?.observe(section))

    return () => {
      observer?.disconnect()
      if (frame) cancelAnimationFrame(frame)
      root.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
      delete quote.dataset.motion
    }
  }, [])

  return (
    <div className="lp" ref={page}>
      <a className="lp-skip button-sm" href="#lp-main">Pular para o conteúdo</a>
      <Header onLogin={onLogin} />

      <main id="lp-main" tabIndex={-1}>
        <LandingIntro action={<a className="lp-button button-md" href={dailyHref}>Treinar minha primeira daily <span aria-hidden="true">↗</span></a>} />
        <ChallengeRoadmap />

        <section className="lp-wrap lp-resources" id="recursos" aria-labelledby="resources-title" data-lp-reveal>
          <div className="lp-section-intro">
            <p className="caption-3">APRENDA. PRATIQUE. EVOLUA.</p>
            <h2 id="resources-title" className="heading-2">Não decore inglês. Use inglês no seu trabalho.</h2>
            <p className="body-2">Pratique comunicação técnica, receba feedback e siga uma trilha que acompanha sua evolução.</p>
          </div>
          <div className="lp-resource-grid">
            {features.map(feature => <article className="lp-resource" key={feature.number}>
              <div className="lp-resource-meta"><span>{feature.number}</span><small>{feature.tag}</small></div>
              <h3 className="heading-6">{feature.title}</h3><p className="body-5">{feature.description}</p>
              <a className="button-sm" href={feature.href}>{feature.action} <span aria-hidden="true">↗</span></a>
            </article>)}
          </div>
        </section>
        <ConversationFeature />

        <section className="lp-wrap lp-demo-section" aria-labelledby="demo-title">
          <div className="lp-demo-section-head">
            <h2 id="demo-title" className="heading-2">Experimente um exercício.</h2>
            <p className="body-2">Escolha a situação e veja como soa uma resposta natural em inglês.</p>
          </div>
          <PracticeDemo />
        </section>

        <Tagline />

        <section className="lp-wrap lp-practice" aria-labelledby="steps-title" data-lp-reveal>
          <div className="lp-section-intro">
            <h2 id="steps-title" className="heading-2">Um caminho claro para evoluir.</h2>
          </div>
          <ol className="lp-feature-list lp-steps">
            {steps.map(([title, description]) => (
              <li key={title}>
                <h3 className="heading-6">{title}</h3>
                <p className="body-5">{description}</p>
              </li>
            ))}
          </ol>
        </section>

        <TrainingTrack />

        <section className="lp-wrap lp-practice lp-faq" id="duvidas" aria-labelledby="faq-title" data-lp-reveal>
          <h2 id="faq-title" className="heading-2">Perguntas frequentes</h2>
          <div className="lp-faq-list lp-glass-panel">
            {questions.map(([question, answer]) => (
              <details key={question}>
                <summary className="body-1">{question}<span aria-hidden="true">+</span></summary>
                <p className="body-5">{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section className="lp-wrap lp-end-wrap" aria-labelledby="finish-title">
          <div className="lp-end lp-glass-panel">
            <div>
              <h2 id="finish-title" className="heading-2">Sua carreira global começa com o primeiro treino.</h2>
              <p className="body-2">Experimente {GUEST_PRACTICE_LIMIT} atividades sem login ou faça o teste gratuito de inglês técnico.</p>
            </div>
            <StartButton onStart={onStart} />
          </div>
        </section>
      </main>

      <footer className="lp-wrap lp-footer">
        <Brand />
        <div className="caption-1"><a href="/teste-ingles-dev">Teste de inglês</a><a href="/app/planos">Planos</a><a href="/privacidade.html">Privacidade</a><a href="/termos.html">Termos</a></div>
      </footer>
    </div>
  )
}
