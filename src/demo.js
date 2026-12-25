// Used only by "npm run dev" while API_URL is empty. Nothing is saved or marked.
const ROLES = ['AI / ML', 'iOS / macOS', 'Android', 'Web', '2D UI/UX']

export async function demo(action, data) {
  await new Promise((r) => setTimeout(r, 300))
  if (action === 'config') return { state: 'open', minutes: 20, roles: ROLES }
  if (action === 'start') {
    const now = Date.now()
    return {
      attemptId: 'demo', name: 'Demo candidate', role: data.role, now, deadline: now + 20 * 60000,
      questions: Array.from({ length: 25 }, (_, i) => ({
        id: i + 1, bonus: i >= 21, text: `Demo question ${i + 1}`,
        options: ['First', 'Second', 'Third', 'Fourth'].map((text, key) => ({ key, text })),
      })),
    }
  }
  if (action === 'login') return { session: 'demo', email: 'demo@example.com', name: 'Demo interviewer' }
  if (action === 'load') {
    return {
      date: '2026-12-26', records: [],
      people: [{ id: 'demo-1', name: 'Demo candidate', contact: 'demo@example.com', college: 'Demo College', role: 'AI / ML', screening: { basics: 15, bonus: 2, suggestion: 'Invite', late: '', left: 1, missed: [{ text: 'Demo question', picked: 'First', right: 'Second' }] } }],
      questions: Object.fromEntries(ROLES.map((r) => [r, Array.from({ length: 5 }, (_, i) => [`Demo ${r} question ${i + 1}`, 'what a good answer includes'])])),
    }
  }
  if (action === 'save') return { saved: data.records.map((x) => ({ id: x.id, rev: x.rev + 1 })) }
  return { ok: true }
}
