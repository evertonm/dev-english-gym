// This preference can mute playback only. It cannot authorize synthesis.
let muted = true
export function voiceDisabled() {
  return muted
}
async function voice(disabled?: boolean) {
  const response = await fetch('/api/session', {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'X-Dev-English': 'session' },
    body: JSON.stringify({ action: 'voice', disabled }),
  })
  if (!response.ok) throw new Error('VOICE_SETTING')
  const state = await response.json()
  return state.disabled !== false
}
export async function loadVoicePreference() {
  let previous: boolean | undefined
  try {
    if (localStorage.getItem('devenglish-voice-off') === '1') previous = true
  } catch {}
  muted = await voice(previous)
  try {
    localStorage.removeItem('devenglish-voice-off')
  } catch {}
}
export async function setVoiceDisabled(value: boolean) {
  if (value) muted = true
  muted = await voice(value)
}
