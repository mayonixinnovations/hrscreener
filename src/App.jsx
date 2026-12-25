import { useCallback, useEffect, useRef, useState } from 'react'
import GoogleButton from './GoogleButton.jsx'
import Interviewer from './Interviewer.jsx'
import { call, isDemo } from './api.js'

const KEY = 'mayonix-screening'
const store = {
  get() { try { return JSON.parse(localStorage.getItem(KEY)) } catch { return null } },
  set(v) { try { localStorage.setItem(KEY, JSON.stringify(v)) } catch { /* private window: carry on */ } },
  clear() { try { localStorage.removeItem(KEY) } catch { /* nothing to clear */ } },
}
const when = (ms) => new Date(ms).toLocaleString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', minute: '2-digit' })

// The address remembers the choice: share the link ending in #intern with candidates.
const side = () => ({ '#intern': 'intern', '#interviewer': 'interviewer' })[window.location.hash] || ''

export default function App() {
  const [as, setAs] = useState(side)
  useEffect(() => {
    const change = () => setAs(side())
    window.addEventListener('hashchange', change)
    return () => window.removeEventListener('hashchange', change)
  }, [])
  if (as === 'interviewer') return <Interviewer />
  if (as === 'intern' || store.get()) return <Intern /> // someone in the middle of a quiz goes straight back to it
  return (
    <div className="page">
      <header><img src="/logo.png" alt="Mayonix Innovations" width="156" height="36" /></header>
      <main>
        <h1>Mayonix internships</h1>
        <p>How would you like to sign in?</p>
        <div className="choose">
          <a href="#intern"><strong>Intern</strong><span>Take the screening for the role you want</span></a>
          <a href="#interviewer"><strong>Interviewer</strong><span>Interview candidates and make the shortlist</span></a>
        </div>
      </main>
    </div>
  )
}

function Intern() {
  const [quiz, setQuiz] = useState(() => store.get()) // a reload carries on where it stopped
  const [done, setDone] = useState(false)

  const begin = (reply) => {
    const q = { ...reply, skew: reply.now - Date.now(), answers: {}, left: 0 }
    store.set(q)
    setQuiz(q)
  }
  const finish = useCallback(() => { store.clear(); setQuiz(null); setDone(true) }, [])

  return (
    <div className="page">
      <header><img src="/logo.png" alt="Mayonix Innovations" width="156" height="36" /></header>
      {isDemo && <p className="note">Demo only. Nothing is saved until you connect the Google Sheet (see README.md).</p>}
      <main>
        {done ? <Done again={() => setDone(false)} /> : quiz ? <Quiz start={quiz} onDone={finish} /> : <Welcome onStart={begin} />}
      </main>
    </div>
  )
}

function Welcome({ onStart }) {
  const [config, setConfig] = useState(null)
  const [token, setToken] = useState(isDemo ? 'demo' : '')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const load = () => { setError(''); call('config').then(setConfig, (e) => setError(e.message)) }
  useEffect(load, [])

  const submit = async (e) => {
    e.preventDefault()
    const form = Object.fromEntries(new FormData(e.target))
    setBusy(true)
    setError('')
    try {
      onStart(await call('start', { token, ...form }))
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }

  if (!config) {
    return <><h1>Internship screening</h1>{error ? <><p className="error" role="alert">{error}</p><button onClick={load}>Try again</button></> : <p>Loading…</p>}</>
  }
  if (config.state !== 'open') {
    return <><h1>Internship screening</h1><p>{config.state === 'before' ? `The screening opens on ${when(config.from)}.` : 'The screening is closed. Please contact Mayonix or your faculty guide.'}</p></>
  }
  return (
    <>
      <h1>Internship screening</h1>
      <p>25 multiple-choice questions for the role you choose. You have {config.minutes} minutes.</p>
      <ul>
        <li>You can take it once, for one role.</li>
        <li>The timer keeps running if you close or reload the page. You can come back on the same browser.</li>
        <li>Please answer on your own. We count how often you leave this page, and may ask you to explain an answer in the interview.</li>
        <li>Your Google name and email, your details below and your answers are saved for Mayonix to select interns.</li>
      </ul>
      {!token ? <><GoogleButton onToken={setToken} /><p><a href="#">Back</a></p></> : (
        <form onSubmit={submit}>
          <label>Role
            <select name="role" required defaultValue="">
              <option value="" disabled>Choose a role</option>
              {config.roles.map((r) => <option key={r}>{r}</option>)}
            </select>
          </label>
          <label>College<input name="college" required maxLength={120} autoComplete="organization" /></label>
          <label>Phone<input name="phone" type="tel" required maxLength={20} pattern="[0-9+ \-]{8,20}" title="Digits, spaces, + or -" autoComplete="tel" /></label>
          <button className="main" disabled={busy}>{busy ? 'Starting…' : 'Start the timer and begin'}</button>
        </form>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </>
  )
}

function Quiz({ start, onDone }) {
  const [answers, setAnswers] = useState(start.answers)
  const [at, setAt] = useState(0)
  const [left, setLeft] = useState(() => start.deadline - Date.now() - start.skew)
  const [review, setReview] = useState(false)
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const live = useRef({ answers: start.answers, away: start.left, sent: false })
  const heading = useRef(null)

  const save = useCallback(() => store.set({ ...start, answers: live.current.answers, left: live.current.away }), [start])

  const send = useCallback(async () => {
    if (live.current.sent) return
    live.current.sent = true
    setSending(true)
    setError('')
    try {
      await call('submit', { attemptId: start.attemptId, answers: live.current.answers, left: live.current.away }, 5)
      onDone()
    } catch (e) {
      live.current.sent = false
      setSending(false)
      setError(e.message)
    }
  }, [start, onDone])

  // Clock. It uses the server's time, so changing the computer's clock beforehand has no effect.
  const timedOut = useRef(false)
  useEffect(() => {
    const tick = () => {
      const ms = start.deadline - Date.now() - start.skew
      setLeft(ms)
      if (ms <= 0 && !timedOut.current) { timedOut.current = true; send() }
    }
    tick()
    const t = setInterval(tick, 500)
    return () => clearInterval(t)
  }, [start, send])

  useEffect(() => {
    // Counted on return, so that reloading the page is not mistaken for leaving it.
    let gone = false
    const away = () => {
      if (document.hidden) gone = true
      else if (gone && !live.current.sent) { gone = false; live.current.away++; save() }
    }
    const stop = (e) => e.preventDefault()
    document.addEventListener('visibilitychange', away)
    for (const ev of ['copy', 'cut', 'contextmenu']) document.addEventListener(ev, stop)
    return () => {
      document.removeEventListener('visibilitychange', away)
      for (const ev of ['copy', 'cut', 'contextmenu']) document.removeEventListener(ev, stop)
    }
  }, [save])

  const pick = (id, key) => {
    live.current.answers = { ...live.current.answers, [id]: key }
    setAnswers(live.current.answers)
    save()
  }
  const go = (i) => { setReview(false); setAt(i); setTimeout(() => heading.current?.focus(), 0) }

  const qs = start.questions
  const q = qs[at]
  const blank = qs.filter((x) => !x.bonus && answers[x.id] === undefined).length
  const secs = Math.max(0, Math.ceil(left / 1000))
  const over = left <= 0

  return (
    <div className="quiz">
      <div className="bar">
        <span>{start.name}, {start.role}</span>
        <strong role="timer" className={secs <= 120 ? 'low' : ''}>{Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}</strong>
      </div>
      <p className="hidden" aria-live="polite">{secs === 300 ? '5 minutes left' : secs === 60 ? '1 minute left' : ''}</p>

      {sending || over ? (
        <div>
          <h1>{over ? 'Time is up' : 'Sending your answers'}</h1>
          {sending ? <p>Please keep this page open.</p> : <button className="main" onClick={send}>Send my answers</button>}
        </div>
      ) : review ? (
        <div>
          <h1>Submit your answers?</h1>
          <p>{blank ? `${blank} of the first ${qs.filter((x) => !x.bonus).length} questions ${blank === 1 ? 'is' : 'are'} still blank.` : 'You have answered all the main questions.'} You cannot change anything after you submit.</p>
          <div className="row"><button onClick={() => go(at)}>Go back</button><button className="main" onClick={send}>Submit</button></div>
        </div>
      ) : (
        <>
          <fieldset key={q.id}>
            <legend ref={heading} tabIndex={-1}><small>Question {at + 1} of {qs.length}{q.bonus && ', bonus (fine to leave blank)'}</small>{q.text}</legend>
            {q.options.map((o) => (
              <label key={o.key} className={answers[q.id] === o.key ? 'opt on' : 'opt'}>
                <input type="radio" name={`q${q.id}`} checked={answers[q.id] === o.key} onChange={() => pick(q.id, o.key)} />
                <span>{o.text}</span>
              </label>
            ))}
          </fieldset>
          <div className="row">
            <button onClick={() => go(at - 1)} disabled={at === 0}>Previous</button>
            {at < qs.length - 1 ? <button className="main" onClick={() => go(at + 1)}>Next</button> : <button className="main" onClick={() => setReview(true)}>Finish</button>}
          </div>
        </>
      )}
      {error && <p className="error" role="alert">{error} Your answers are safe on this computer. Keep this page open and send again.</p>}
      {!sending && !over && (
        <nav aria-label="Questions">
          {qs.map((x, i) => (
            <button key={x.id} onClick={() => go(i)} aria-current={i === at && !review ? 'step' : undefined}
              className={answers[x.id] !== undefined ? 'answered' : ''}
              aria-label={`Question ${i + 1}, ${answers[x.id] !== undefined ? 'answered' : 'blank'}`}>{i + 1}</button>
          ))}
        </nav>
      )}
    </div>
  )
}

function Done({ again }) {
  return (
    <>
      <h1>Your answers are in</h1>
      <p>Thank you for taking the screening. Mayonix will contact you about the interview. You can close this page.</p>
      <button onClick={again}>Another candidate on this computer</button>
    </>
  )
}
