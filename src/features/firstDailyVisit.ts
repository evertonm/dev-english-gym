import { dailySource } from '../../shared/firstDaily'

// Attribution and deduplication only. No entitlement relies on a browser value.
export const source = dailySource(document.referrer, new URLSearchParams(location.search).get('utm_source'))
export const dailyHref = '/app?daily=1&utm_source=' + source
export function newAttempt() {
  const bytes = crypto.getRandomValues(new Uint8Array(8))
  return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('') + '.' + source
}

let transient = ''
// Random id for this browser, used only for anonymous usage metrics.
export function anonId(): string {
  try {
    let id = localStorage.getItem('devenglish-anon')
    if (!id || !/^[a-z0-9]{12}$/.test(id)) {
      id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('')
      localStorage.setItem('devenglish-anon', id)
    }
    return id
  } catch {
    return transient ||= crypto.randomUUID().replaceAll('-', '')
  }
}
