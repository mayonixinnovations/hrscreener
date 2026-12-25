import { API_URL } from './config.js'
import { demo } from './demo.js'

export const isDemo = import.meta.env.DEV && !API_URL

const wait = (ms) => new Promise((r) => setTimeout(r, ms))

// Every request is a plain-text POST, which Apps Script accepts from any site.
// Network trouble is retried; a refusal from the server is not.
export async function call(action, data = {}, tries = 4) {
  if (isDemo) return demo(action, data)
  if (!API_URL) throw new Error('This app is not connected yet. Please contact Mayonix.')
  for (let n = 1; ; n++) {
    let reply
    try {
      const res = await fetch(API_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, ...data }),
      })
      reply = await res.json()
    } catch {
      reply = { busy: true }
    }
    if (!reply.busy) {
      if (reply.error) throw Object.assign(new Error(reply.error), { code: reply.code })
      return reply
    }
    if (n >= tries) throw Object.assign(new Error('We could not reach the server. Check your internet and try again.'), { code: 'offline' })
    await wait(1000 * 2 ** (n - 1) + Math.random() * 1000)
  }
}
