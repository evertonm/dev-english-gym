import { dailyHref } from './firstDailyVisit'
import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { GUEST_PRACTICE_LIMIT } from '../gym/guest-practice'
import './landing-intro.css'

const views = [
  { id: 'plan', label: 'Plano de estudos', title: 'Saiba exatamente o que estudar agora.', detail: 'Escolha seu objetivo e ritmo. Retome a próxima atividade da sua trilha.', href: '/app/ajuda', action: 'Montar meu plano' },
  { id: 'interview', label: 'Entrevistas', title: 'Prepare-se para trabalhar na gringa.', detail: 'Nove modos de entrevista com IA, incluindo autonomia, conflitos e system design.', href: '/app/entrevista', action: 'Explorar entrevistas' },
  { id: 'conversation', label: 'Conversação', title: 'Pratique o inglês que você realmente usa.', detail: 'Responda por voz ou texto e receba sugestões de comunicação no trabalho.', href: '/app/conversa', action: 'Praticar conversação' },
] as const

// Illustrative product previews, kept as HTML so labels remain readable and
// the landing does not depend on screenshots of an earlier release.
function ProductPreview({id}:{id:typeof views[number]['id']}) {
  return <div className="lp-preview">
    <div className="lp-preview-top"><span><img src="/logo192.png" alt="" width="24" height="24"/> Dev English</span><small>Prévia ilustrativa</small></div>
    {id==='plan' ? <div className="lp-preview-content">
      <div className="lp-preview-label">MEU PLANO DE ESTUDOS</div>
      <h3>Uma atividade por vez.</h3>
      <div className="lp-preview-goal"><span>Objetivo · Vaga internacional</span><b>10 min / sessão</b></div>
      <div className="lp-preview-progress"><span/></div>
      <div className="lp-preview-label">PRÓXIMA ATIVIDADE</div>
      <div className="lp-preview-card"><b>Pratique sua próxima aula</b><span>Continue de onde parou na trilha.</span></div>
      <div className="lp-preview-row"><span>01 · Aula e vocabulário</span><b>5 min</b></div>
      <div className="lp-preview-row"><span>02 · Treino de inglês</span><b>4 min</b></div>
      <div className="lp-preview-action">Continuar meu plano →</div>
    </div> : id==='interview' ? <div className="lp-preview-content">
      <div className="lp-preview-label">ROAD TO GLOBAL CAREER</div>
      <h3>Simulador de entrevista</h3>
      <div className="lp-preview-tags"><span>Full Stack</span><span>B2</span><span>Carreira global</span></div>
      <div className="lp-preview-card"><span>Entrevistador IA · Exemplo</span><b lang="en">Tell me about a technical decision you owned. What was the impact?</b></div>
      <div className="lp-preview-tags"><span>Autonomia</span><span>System design</span><span>Comunicação escrita</span></div>
      <div className="lp-preview-row"><span>Responda em inglês</span><b>Voz ou texto</b></div>
      <div className="lp-preview-action">Treinar entrevista →</div>
    </div> : <div className="lp-preview-content">
      <div className="lp-preview-label">CONVERSAÇÃO COM IA · DAILY</div>
      <h3>Fale como parte do time.</h3>
      <div className="lp-preview-card"><span>IA</span><b lang="en">Any blockers today?</b></div>
      <div className="lp-preview-card lp-preview-own"><span>Você</span><b lang="en">I have a problem with the API.</b></div>
      <div className="lp-preview-card lp-preview-tip"><span>Uma forma de ser mais específico</span><b lang="en">I'm blocked on an API issue.</b></div>
      <div className="lp-preview-action">Praticar por voz ou texto →</div>
    </div>}
  </div>
}

const clamp = (value: number) => Math.min(1, Math.max(0, value))
const tourMedia = '(min-width: 800px) and (min-height: 700px) and (prefers-reduced-motion: no-preference)'
const stickyOffset = 96

export function LandingIntro({ action }: { action: ReactNode }) {
  const tour = useRef<HTMLElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const stage = useRef<HTMLDivElement>(null)
  const [selected, setSelected] = useState(0)

  useEffect(() => {
    const section = tour.current
    const card = frame.current
    const root = section?.closest<HTMLElement>('.lp')
    if (!root || !section || !card) return
    const media = window.matchMedia(tourMedia)
    const motion = window.matchMedia('(prefers-reduced-motion: no-preference)')
    let request = 0
    let previous = -1

    const update = () => {
      request = 0
      if (!motion.matches) {
        card.style.removeProperty('--tour-entrance')
        return
      }
      const distance = section.getBoundingClientRect().top - root.getBoundingClientRect().top
      const entrance = clamp((root.clientHeight - distance) / (root.clientHeight * .85))
      card.style.setProperty('--tour-entrance', String(entrance))
      if (!media.matches) return
      const travel = section.offsetHeight - card.offsetHeight
      const progress = clamp((stickyOffset - distance) / Math.max(travel, 1))
      const chapter = Math.min(views.length - 1, Math.floor(progress * views.length))
      card.style.setProperty('--tour-progress', String(progress))
      if (chapter !== previous) {
        previous = chapter
        setSelected(chapter)
      }
    }
    const queue = () => {
      if (!request && motion.matches) request = requestAnimationFrame(update)
    }
    const changePreference = () => {
      if (motion.matches) queue()
      else card.style.removeProperty('--tour-entrance')
    }
    root.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('resize', queue)
    media.addEventListener('change', queue)
    motion.addEventListener('change', changePreference)
    queue()
    return () => {
      if (request) cancelAnimationFrame(request)
      root.removeEventListener('scroll', queue)
      window.removeEventListener('resize', queue)
      media.removeEventListener('change', queue)
      motion.removeEventListener('change', changePreference)
    }
  }, [])

  useEffect(() => {
    const surface = stage.current
    if (!surface) return
    const media = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)')
    let point: PointerEvent | null = null
    let request = 0

    const clear = () => {
      if (request) cancelAnimationFrame(request)
      request = 0
      point = null
      for (const key of ['--light-x', '--light-y', '--shift-x', '--shift-y', '--tilt-x', '--tilt-y']) surface.style.removeProperty(key)
    }
    const paint = () => {
      request = 0
      if (!media.matches || !point) return
      const bounds = surface.getBoundingClientRect()
      const x = clamp((point.clientX - bounds.left) / bounds.width)
      const y = clamp((point.clientY - bounds.top) / bounds.height)
      surface.style.setProperty('--light-x', `${x * 100}%`)
      surface.style.setProperty('--light-y', `${y * 100}%`)
      surface.style.setProperty('--shift-x', `${(x - .5) * 18}px`)
      surface.style.setProperty('--shift-y', `${(y - .5) * 12}px`)
      surface.style.setProperty('--tilt-x', `${(.5 - y) * 5}deg`)
      surface.style.setProperty('--tilt-y', `${(x - .5) * 7}deg`)
    }
    const move = (event: PointerEvent) => {
      if (!media.matches || event.pointerType === 'touch') return
      point = event
      if (!request) request = requestAnimationFrame(paint)
    }
    surface.addEventListener('pointermove', move, { passive: true })
    surface.addEventListener('pointerleave', clear)
    media.addEventListener('change', clear)
    return () => {
      clear()
      surface.removeEventListener('pointermove', move)
      surface.removeEventListener('pointerleave', clear)
      media.removeEventListener('change', clear)
    }
  }, [])

  function openView(index: number) {
    setSelected(index)
    const section = tour.current
    const card = frame.current
    const root = section?.closest<HTMLElement>('.lp')
    if (!root || !section || !card || !window.matchMedia(tourMedia).matches) return
    const travel = section.offsetHeight - card.offsetHeight
    const firstFrame = root.scrollTop + section.getBoundingClientRect().top - root.getBoundingClientRect().top - stickyOffset
    root.scrollTo({ top: firstFrame + travel * (index + .15) / views.length, behavior: 'instant' })
  }

  const view = views[selected]
  return (
    <section className="lp-product-intro" aria-labelledby="hero-title">
      <div className="lp-wrap lp-product-copy">
        <h1 id="hero-title">Desafio de 90 dias: <br className="lp-title-break" /><strong>fale inglês no trabalho.</strong></h1>
        <div>
          <p className="body-2">Treine 10 minutos por dia para ganhar confiança nas dailies, explicar seu código e se preparar para entrevistas na gringa. Inglês feito para quem desenvolve.</p>
          <div className="lp-product-actions">
            {action}
            <a href="/teste-ingles-dev" className="button-sm">Testar meu inglês <span aria-hidden="true">↗</span></a>
          </div>
          <p className="caption-1"><a className="lp-challenge-link" href={dailyHref}>Experimente {GUEST_PRACTICE_LIMIT} atividades sem login.</a> · <a className="lp-challenge-link" href="#desafio">Veja o roteiro de 90 dias.</a></p>
        </div>
      </div>
      <section ref={tour} className="lp-wrap lp-product-tour" data-view={view.id} aria-label="Conheça o Dev English por dentro">
        <div className="lp-product-frame" ref={frame}>
          <div className="lp-product-stage" ref={stage}>
            <div className="lp-product-light" aria-hidden="true" />
            <div className="lp-product-rail" role="group" aria-label="Telas do Dev English">
              {views.map((item, index) => (
                <button key={item.id} type="button" className="button-sm" aria-pressed={selected === index} onClick={() => openView(index)}>
                  {item.label}
                </button>
              ))}
            </div>
            <div className="lp-product-deck">
              {views.map((item, index) => (
                <div key={item.id} className="lp-product-shot" data-position={(index - selected + views.length) % views.length} aria-hidden={index !== selected ? true : undefined}>
                  <ProductPreview id={item.id} />
                </div>
              ))}
            </div>
          </div>
          <div className="lp-product-caption">
            <div key={view.id}>
              <h2 className="heading-6">{view.title}</h2>
              <p className="body-5">{view.detail}</p>
              <a className="lp-preview-link button-sm" href={view.href}>{view.action} ↗</a>
            </div>
            <div className="lp-product-progress" aria-hidden="true" />
          </div>
        </div>
      </section>
    </section>
  )
}
