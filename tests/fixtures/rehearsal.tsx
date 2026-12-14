import React, { useState } from 'react'
import { createRoot } from 'react-dom/client'
import { RehearsalView } from '../../src/features/Rehearsal'
import { setCoachMuted } from '../../src/gym/spoken-reply'
import '../../src/gym/gym.css'

setCoachMuted(true)
const params = new URLSearchParams(location.search)
const state = window.__rehearsalTest = { prepare: [], turns: [], help: [], feedback: [], saved: [], logins: 0, failTurn: params.has('turn-error'), failSave: params.has('save-error') }
const preparation = { title: 'Explique o atraso no deploy', phrases: [{ en: 'The tests failed in CI.', pt: 'Os testes falharam no CI.', use: 'Explique o impedimento.' }], opening: { reply: 'What is blocking the release?', pt: 'O que está impedindo a entrega?', hint: 'The tests failed in CI.' } }
function Harness() {
  const [remaining, setRemaining] = useState(10)
  const charge = () => setRemaining(value => value - 1)
  const services = {
    prepare: async args => { state.prepare.push(args); if (params.has('limited')) return { ok: false, code: 'LIMIT' }; charge(); return { ok: true, text: JSON.stringify(preparation) } },
    turn: async args => { state.turns.push(args); if (state.failTurn) return { ok: false, code: 'ERROR' }; charge(); return { ok: true, text: JSON.stringify({ reply: 'What will you check next?', pt: 'O que você vai verificar em seguida?', hint: 'I will check the logs.', better: 'I will fix the bug.', tip: 'Use fix depois de will.' }) } },
    help: async args => { state.help.push(args); charge(); return { ok: true, text: JSON.stringify({ phrase: 'Could you help me check the logs?', pt: 'Você poderia me ajudar a conferir os logs?', tip: 'Could you torna o pedido educado.' }) } },
    feedback: async args => { state.feedback.push(args); charge(); return { ok: true, text: JSON.stringify({ clarity: 3, grammar: 3, task: 4, goalMet: true, praise: 'Você comunicou o impedimento e pediu ajuda.', improvements: ['Use a forma base depois de will.'], better: 'I will fix the bug.', reviewPrompt: 'Avise que vai revisar os testes amanhã.', reviewAnswer: 'I will review the tests tomorrow.', score: 83, review: { wrong: 'I will fixed the bug.', better: 'I will fix the bug.', tip: 'Depois de will, use fix.', practicePrompt: 'Avise que vai revisar os testes amanhã.', practiceAnswer: 'I will review the tests tomorrow.' } }) } },
    savePhrase: async args => { state.saved.push(args); return state.failSave ? { ok: false, code: 'ERROR' } : { ok: true } },
    transcribe: async () => ({ ok: false, code: 'ERROR' }),
  }
  return <RehearsalView authed={!params.has('guest')} services={services} remaining={remaining} onClose={() => {}} onLogin={() => { state.logins++ }} />
}
createRoot(document.getElementById('root')).render(<Harness />)
