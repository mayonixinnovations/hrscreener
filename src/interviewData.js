export const ROLES = ['AI / ML', 'iOS / macOS', 'Android', 'Web', '2D UI/UX']
export const CHECK = {
  gpu: 'RTX 3060-series GPU or higher', ram: '16 GB RAM or more', py: 'Basic Python',
  mac: 'Own or dedicated Mac', iphone: 'Own or dedicated iPhone', prog: 'Basic programming',
  studio: 'Computer that runs Android Studio', aphone: 'Android phone',
  laptop: 'Suitable computer', html: 'Basic HTML, CSS, JavaScript', uibasic: 'Basic UI design',
  net: 'Reliable internet', hours: 'Mon to Sat, 9 to 6 (classes with notice)', unpaid: 'Unpaid, remote work',
}
export const COMMON = ['net', 'hours', 'unpaid']
export const NEED = {
  'AI / ML': ['gpu', 'ram', 'py'], 'iOS / macOS': ['mac', 'iphone', 'prog'], Android: ['studio', 'aphone', 'prog'],
  Web: ['laptop', 'html'], '2D UI/UX': ['laptop', 'uibasic'],
}
export const RATE = { basics: 'Role basics', solving: 'Problem solving', learning: 'Willing to learn', comms: 'Communication' }
export const TELL = {
  classes: ['Classes', 'if you have classes during working hours, inform us in advance.'],
  hours: ['Hours', 'Monday to Saturday, 9 AM to 6 PM, remote and unpaid.'],
  result: ['Result', 'you will hear from us today, or within 2 days at most.'],
  places: ['Openings', 'the number of places depends on availability.'],
  notes: ['Notes', 'I am taking notes to help us decide. Nothing is recorded as audio.'],
}
export const blankRecord = (p = {}) => ({
  name: p.name || '', contact: p.contact || '', college: p.college || '', role: p.role || '', from: p.role || '', time: p.time || '',
  checks: {}, ratings: {}, tell: {}, months: 0, decision: '', notes: '', q: 0, done: false,
})
export const needs = (role) => (NEED[role] || []).concat(COMMON)
export const marked = (p, value) => (p.role ? needs(p.role).filter((k) => p.checks[k] === value) : [])
export const labels = (keys) => keys.map((k) => CHECK[k]).join('; ')
export const summary = (p) => [labels(marked(p, 'No')), labels(marked(p, 'Unsure')), Object.keys(TELL).filter((k) => p.tell[k]).map((k) => TELL[k][0]).join('; ')]

// Reads a pasted list or CSV: name first, then role, time and contact in any order.
const guessRole = (t) => {
  t = t.toLowerCase()
  if (t.includes('@')) return ''
  if (/\bai\b|\bml\b|machine|artificial/.test(t)) return 'AI / ML'
  if (/\bios\b|mac|apple|iphone/.test(t)) return 'iOS / macOS'
  if (/android/.test(t)) return 'Android'
  if (/\bui\b|\bux\b|design/.test(t)) return '2D UI/UX'
  return /web|front|back|cms|full/.test(t) ? 'Web' : ''
}
const guessTime = (t) => {
  const m = /^(\d{1,2})[:.](\d\d)\s*(am|pm)?$/i.exec(t)
  if (!m) return ''
  let h = +m[1]
  if (/pm/i.test(m[3]) && h < 12) h += 12
  if (/am/i.test(m[3]) && h === 12) h = 0
  return h < 24 && +m[2] < 60 ? `${String(h).padStart(2, '0')}:${m[2]}` : ''
}
export function parseList(text) {
  const sep = text.includes('\t') ? '\t' : ','
  const rows = []
  let row = [], cell = '', quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text[i]
    if (quoted) { if (c !== '"') cell += c; else if (text[i + 1] === '"') { cell += c; i++ } else quoted = false }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = '' }
    else if (c === sep) { row.push(cell); cell = '' }
    else if (c === '\n' || c === '\r') { row.push(cell); rows.push(row); row = []; cell = '' }
    else cell += c
  }
  rows.push([...row, cell])
  return rows.map((r) => r.map((x) => x.trim())).filter((r) => r[0] && !/^(full |candidate |student )?name$/i.test(r[0])).map(([name, ...rest]) => {
    const r = rest.findIndex(guessRole), t = rest.findIndex(guessTime)
    return { name: name.slice(0, 80), role: r < 0 ? '' : guessRole(rest[r]), time: t < 0 ? '' : guessTime(rest[t]), contact: rest.filter((x, i) => x && i !== r && i !== t).join(', ').slice(0, 240) }
  })
}
export function csv(list) {
  const cell = (v) => { v = String(v ?? ''); if (/^[=+\-@\t\r]/.test(v)) v = `'${v}`; return `"${v.replace(/"/g, '""')}"` }
  const rows = [['Name', 'Role', 'First role', 'Time', 'Contact', 'College', 'Screening', 'Bonus', ...Object.values(RATE), 'Preferred length', 'Missing must-haves', 'To confirm', 'Told', 'Decision', 'Finished', 'Notes']]
  for (const p of list) rows.push([p.name, p.role, p.from, p.time, p.contact, p.college, p.screening?.basics, p.screening?.bonus, ...Object.keys(RATE).map((k) => p.ratings[k]), p.months ? `${p.months} months` : '', ...summary(p), p.decision, p.done ? 'Yes' : 'No', p.notes])
  return `\ufeff${rows.map((r) => r.map(cell).join(',')).join('\r\n')}`
}
