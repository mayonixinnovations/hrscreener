import { useCallback, useEffect, useRef, useState } from 'react'
import { call } from './api.js'
import { blankRecord, summary } from './interviewData.js'

// Everything is kept in this browser first, then copied to the Google Sheet.
// If the internet drops, work carries on and is sent when it returns.
const KEY = 'mayonix-interviewer'
const uid = () => crypto.randomUUID()
const read = () => { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } }

export function useInterviews() {
  const [, redraw] = useState(0)
  const [status, setStatus] = useState('') // '', 'offline', 'signin', or an error message
  const s = useRef(undefined)
  if (s.current === undefined) s.current = read()
  const busy = useRef(false)
  const timer = useRef(0)
  const later = useRef(null)
  const missed = useRef(false) // something changed while a sync was running
  const stored = useRef(true)

  const keep = useCallback(() => {
    try { s.current ? localStorage.setItem(KEY, JSON.stringify(s.current)) : localStorage.removeItem(KEY); stored.current = true } catch { stored.current = false }
    redraw((n) => n + 1)
  }, [])

  // Sends what has changed, then reads what others have changed.
  const sync = useCallback(async () => {
    const d = s.current
    if (!d) return
    if (busy.current) { missed.current = true; return }
    busy.current = true
    try {
      const records = Object.keys(d.dirty).filter((id) => !d.records[id].theirs)
        .map((id) => ({ id, rev: d.records[id].rev, stamp: d.dirty[id], data: d.records[id].data, summary: summary(d.records[id].data) }))
      if (records.length) {
        const { saved } = await call('save', { session: d.session, device: d.device, records }, 1)
        for (const r of saved) {
          const mine = d.records[r.id]
          if (r.conflict) mine.theirs = { rev: r.rev, by: r.by, data: r.data }
          else {
            mine.rev = r.rev
            if (d.dirty[r.id] === records.find((x) => x.id === r.id).stamp) delete d.dirty[r.id]
          }
        }
      }
      for (const [role, stamp] of Object.entries(d.dirtyQuestions)) {
        await call('questions', { session: d.session, role, list: d.questions[role] }, 1)
        if (d.dirtyQuestions[role] === stamp) delete d.dirtyQuestions[role]
      }
      const got = await call('load', { session: d.session }, 1)
      d.people = got.people
      d.date = got.date
      for (const role in got.questions) if (!d.dirtyQuestions[role]) d.questions[role] = got.questions[role]
      for (const r of got.records) {
        const mine = d.records[r.id]
        if (!d.dirty[r.id] && (!mine || r.rev > mine.rev)) d.records[r.id] = { rev: r.rev, data: r.data }
      }
      d.loaded = true
      setStatus('')
    } catch (e) {
      setStatus(e.code || e.message)
    }
    busy.current = false
    if (s.current === d) keep()
    if (missed.current) { missed.current = false; later.current?.() }
  }, [keep])

  const soon = useCallback(() => { clearTimeout(timer.current); timer.current = setTimeout(sync, 1200) }, [sync])

  useEffect(() => {
    later.current = soon
    sync()
    const again = () => { if (!document.hidden) sync() }
    const t = setInterval(again, 30000)
    window.addEventListener('online', again)
    document.addEventListener('visibilitychange', again)
    return () => { clearInterval(t); clearTimeout(timer.current); window.removeEventListener('online', again); document.removeEventListener('visibilitychange', again) }
  }, [sync, soon])

  const d = s.current
  const base = (id) => d.people.find((p) => p.id === id)
  const touch = (id) => { d.dirty[id] = uid() }

  return {
    data: d, status, stored: stored.current,
    waiting: d ? Object.keys(d.dirty).length + Object.keys(d.dirtyQuestions).length : 0,
    async login(token) {
      const who = await call('login', { token })
      const old = s.current
      // Signing in again after 12 hours keeps unsent work, but only for the same person.
      s.current = old && old.email === who.email ? { ...old, ...who }
        : { ...who, device: uid(), people: [], records: {}, dirty: {}, dirtyQuestions: {}, questions: {}, date: '', loaded: false }
      setStatus('')
      keep()
      sync()
    },
    logout() {
      call('logout', { session: d.session }, 1).catch(() => {})
      s.current = null
      keep()
    },
    list: d ? [...new Set([...d.people.map((p) => p.id), ...Object.keys(d.records)])]
      .map((id) => ({ ...blankRecord(base(id)), ...d.records[id]?.data, id, screening: base(id)?.screening, theirs: d.records[id]?.theirs }))
      .filter((p) => !p.removed)
      .map((p, i) => [p, i]).sort((a, b) => (a[0].time || '99').localeCompare(b[0].time || '99') || a[1] - b[1]).map((x) => x[0]) : [],
    change(id, patch) {
      const r = d.records[id] || (d.records[id] = { rev: 0, data: blankRecord(base(id)) })
      r.data = { ...r.data, ...patch }
      touch(id)
      keep()
      soon()
    },
    add(people) {
      const ids = people.map((p) => {
        const id = `w-${uid()}`
        d.records[id] = { rev: 0, data: blankRecord(p) }
        touch(id)
        return id
      })
      keep()
      soon()
      return ids
    },
    settle(id, mine) {
      const r = d.records[id]
      if (mine) { r.rev = r.theirs.rev; delete r.theirs; touch(id) } else { d.records[id] = { rev: r.theirs.rev, data: r.theirs.data }; delete d.dirty[id] }
      keep()
      soon()
    },
    question(role, i, j, value) {
      d.questions[role] = d.questions[role].map((q, n) => (n === i ? q.map((x, m) => (m === j ? value : x)) : q))
      d.dirtyQuestions[role] = uid()
      keep()
      soon()
    },
  }
}
