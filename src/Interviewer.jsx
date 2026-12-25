import { useEffect, useRef, useState } from 'react'
import { isDemo } from './api.js'
import GoogleButton from './GoogleButton.jsx'
import { useInterviews } from './useInterviews.js'
import { CHECK, COMMON, NEED, RATE, ROLES, TELL, csv, labels, marked, needs, parseList } from './interviewData.js'

const SHORT = { basics: 'Basics', solving: 'Solving', learning: 'Learning', comms: 'Comms' }
const phone = () => window.innerWidth <= 820
const day = (date, add = 0) => {
  const d = new Date(`${date}T12:00:00`)
  d.setDate(d.getDate() + add)
  return d.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
}

export default function Interviewer() {
  const iv = useInterviews()
  const [view, setView] = useState('day')
  const [open, setOpen] = useState(null)
  const [error, setError] = useState('')
  const [toast, setToast] = useState('')
  const top = () => window.scrollTo(0, 0)

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 3500); return () => clearTimeout(t) }, [toast])

  const login = (token) => { setError(''); iv.login(token).catch((e) => setError(e.message)) }

  if (!iv.data || iv.status === 'signin') {
    return (
      <div className="page">
        <header><img src="/logo.png" alt="Mayonix Innovations" width="156" height="36" /></header>
        <main>
          <h1>Interviewer</h1>
          {iv.status === 'signin' && <p className="note">Your sign-in has ended. Sign in with the same account to carry on. {iv.waiting ? 'Your unsent work is safe on this computer.' : ''}</p>}
          <p>Only Google accounts on the interviewer list can sign in.</p>
          {isDemo ? <button className="main" onClick={() => login('demo')}>Open the demo</button> : <GoogleButton onToken={login} />}
          {error && <p className="error" role="alert">{error}</p>}
          <p><a href="#">Back</a></p>
        </main>
      </div>
    )
  }

  const person = iv.list.find((p) => p.id === open)
  const show = (id) => { setView('day'); setOpen(id); top() }
  const signOut = () => {
    if (iv.waiting && !window.confirm('Some changes have not reached the Google Sheet yet. If you sign out now they are lost. Sign out anyway?')) return
    iv.logout()
    window.location.hash = ''
  }
  const state = !iv.stored ? ['bad', 'This browser is not saving. Stay online and keep this page open.']
    : iv.status === 'offline' ? ['warn', iv.waiting ? 'Offline. Saved on this computer, not yet in the Sheet' : 'Offline']
      : iv.status ? ['bad', iv.status]
        : iv.waiting ? ['', 'Saving…'] : ['ok', isDemo ? 'Demo, nothing is saved' : 'Saved to the Google Sheet']

  return (
    <div className="iv">
      <header className="top">
        <strong>Mayonix interviews</strong>
        <nav aria-label="Main">
          {[['day', 'Interviews'], ['short', 'Shortlist'], ['qs', 'Questions']].map(([v, t]) => (
            <button key={v} aria-current={view === v ? 'page' : undefined} onClick={() => { setView(v); if (v === 'day' && phone()) setOpen(null); top() }}>{t}</button>
          ))}
        </nav>
        <span className={`saved ${state[0]}`} role="status">{state[1]}</span>
        <button className="text" onClick={signOut}>Sign out</button>
      </header>
      {view === 'day' && <Day iv={iv} person={person} show={show} close={() => setOpen(null)} say={setToast} />}
      {view === 'short' && <Shortlist iv={iv} show={show} />}
      {view === 'qs' && <Questions iv={iv} />}
      <div className="toast" role="status" hidden={!toast}>{toast}</div>
    </div>
  )
}

function Day({ iv, person, show, close, say }) {
  const [filter, setFilter] = useState('all')
  const add = useRef(null)
  const many = useRef(null)
  const { list, data } = iv
  const seen = list.filter((p) => filter === 'all' || (filter === 'todo' ? !p.done : p.screening?.suggestion === 'Invite'))

  const addOne = (e) => {
    const f = Object.fromEntries(new FormData(e.target))
    if (!f.name.trim()) return
    const [id] = iv.add([{ ...f, name: f.name.trim() }])
    e.target.reset()
    show(id)
  }
  const addMany = async (e) => {
    const f = new FormData(e.target)
    e.target.reset()
    const people = parseList(`${f.get('text')}\n${f.get('file')?.size ? await f.get('file').text() : ''}`)
    if (people.length) iv.add(people)
    say(people.length ? `Added ${people.length}` : 'No names found')
  }

  return (
    <div className={person ? 'day open' : 'day'}>
      <section className="list">
        <div>
          <h1>Interviews</h1>
          {data.date && <p className="soft">{day(data.date)}</p>}
          <p className="soft">{list.filter((p) => p.done).length} of {list.length} done</p>
        </div>
        <div className="row"><button className="main" onClick={() => add.current.showModal()}>Add walk-in</button><button onClick={() => many.current.showModal()}>Add a list</button></div>
        <label className="f">Show
          <select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="all">Everyone</option><option value="invite">Suggested to invite</option><option value="todo">Still to interview</option></select>
        </label>
        {seen.length ? (
          <ul>{seen.map((p) => (
            <li key={p.id}><button onClick={() => show(p.id)} aria-current={p.id === person?.id}>
              <span><b>{p.name}</b><span className="small soft">{p.role || 'No role yet'}{p.screening ? `, screening ${p.screening.basics}/21` : ', no screening'}</span></span>
              <span className="small soft">{p.done ? 'Done' : p.time || 'Waiting'}</span>
            </button></li>
          ))}</ul>
        ) : <p>{list.length ? 'Nobody matches this filter.' : data.loaded ? 'No candidates yet. People appear here when they finish the screening.' : 'Loading candidates…'}</p>}
      </section>
      <section className="work">
        {person ? <Candidate key={person.id} iv={iv} p={person} show={show} close={close} say={say} /> : <h2>Choose a candidate to start</h2>}
      </section>

      <dialog ref={add} aria-labelledby="add-h"><form method="dialog" onSubmit={addOne}>
        <h2 id="add-h">Add a walk-in</h2>
        <label className="f">Name<input name="name" required maxLength={80} autoComplete="off" /></label>
        <label className="f">Role<select name="role" defaultValue=""><option value="">Choose later</option>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
        <div className="row"><label className="f">Time (optional)<input name="time" type="time" /></label><label className="f">Phone or email (optional)<input name="contact" maxLength={120} autoComplete="off" /></label></div>
        <div className="row"><button type="button" onClick={() => add.current.close()}>Cancel</button><button className="main">Add</button></div>
      </form></dialog>
      <dialog ref={many} aria-labelledby="many-h"><form method="dialog" onSubmit={addMany}>
        <h2 id="many-h">Add a list</h2>
        <p>For people who did not take the online screening. One per line: name, role, time, phone or email. You can paste from Excel.</p>
        <label className="f">Candidates<textarea name="text" rows={7} placeholder="Name, Web, 10:40, name@example.com" /></label>
        <label className="f">Or choose a CSV file<input type="file" name="file" accept=".csv,.txt,text/csv,text/plain" /></label>
        <div className="row"><button type="button" onClick={() => many.current.close()}>Cancel</button><button className="main">Add these</button></div>
      </form></dialog>
    </div>
  )
}

function Seg({ label, options, value, onPick }) {
  return <div className="seg" role="group" aria-label={label}>{options.map((o) => <button key={o} aria-pressed={value === o} onClick={() => onPick(value === o ? '' : o)}>{o}</button>)}</div>
}

function Candidate({ iv, p, show, close, say }) {
  const [step, setStep] = useState(1)
  const set = (patch) => iv.change(p.id, patch)
  const mark = (group, k, v) => { const next = { ...p[group] }; if (v) next[k] = v; else delete next[k]; set({ [group]: next }) }
  const role = (r) => set({ role: r, from: p.from || r, q: 0 })
  const missing = marked(p, 'No')
  const hard = missing.filter((k) => !COMMON.includes(k))
  const fits = ROLES.filter((r) => r !== p.role && !NEED[r].some((k) => p.checks[k] === 'No'))
  const blank = p.role ? [
    needs(p.role).some((k) => !p.checks[k]) && 'must-haves', Object.keys(RATE).some((k) => !p.ratings[k]) && 'ratings',
    !p.months && 'preferred length', Object.keys(TELL).some((k) => !p.tell[k]) && 'things to tell',
  ].filter(Boolean) : []
  const [question, listen] = iv.data.questions[p.role]?.[p.q] || ['', '']
  const s = p.screening

  const finish = () => {
    set({ done: true })
    const at = iv.list.findIndex((x) => x.id === p.id)
    const next = [...iv.list.slice(at + 1), ...iv.list.slice(0, at)].find((x) => !x.done)
    if (phone()) close(); else if (next) show(next.id)
    say(next ? `${p.name} is finished. Next: ${next.name}` : `${p.name} is finished. Everyone is done.`)
  }
  const remove = () => {
    if (!window.confirm(`Remove ${p.name} from the interview list?${s ? ' Their screening result stays in the Google Sheet.' : ''}`)) return
    close()
    set({ removed: true })
  }

  return (
    <>
      <button className="text back" onClick={close}>Back to list</button>
      {p.theirs && (
        <div className="box stack clash" role="alert"><p><strong>{p.theirs.by} also changed this candidate.</strong> Your changes are not in the Google Sheet yet. Which version should stay?</p>
          <div className="row"><button onClick={() => iv.settle(p.id, false)}>Use {p.theirs.by}’s version</button><button className="out" onClick={() => iv.settle(p.id, true)}>Keep mine</button></div></div>
      )}
      <div className="who">
        <div><h1>{p.name}</h1><p className="soft">{[p.college, p.contact, p.from && p.from !== p.role && `first came for ${p.from}`].filter(Boolean).join(', ') || 'Walk-in'}</p></div>
        <div className="pick">
          <label className="f">Time<input type="time" value={p.time} onChange={(e) => set({ time: e.target.value })} /></label>
          <label className="f">Role<select value={p.role} onChange={(e) => role(e.target.value)}>{!p.role && <option value="">Choose a role</option>}{ROLES.map((r) => <option key={r}>{r}</option>)}</select></label>
          <button onClick={remove}>Remove</button>
        </div>
      </div>
      {s && (
        <details className="screen">
          <summary><strong>Screening {s.basics}/21</strong>, bonus {s.bonus}/4{s.left ? `, left the page ${s.left} ${s.left === 1 ? 'time' : 'times'}` : ''}{s.late ? `, ${s.late}` : ''}</summary>
          {s.missed.length ? <><p>Wrong or blank answers{p.from && p.from !== p.role ? ` (${p.from} screening)` : ''}. You could ask about one or two.</p>
            <ul>{s.missed.map((m) => <li key={m.text}><strong>{m.text}</strong> {m.picked ? `Answered: ${m.picked}.` : 'Left blank.'} Correct: {m.right}.</li>)}</ul></> : <p>Every answer was right.</p>}
        </details>
      )}
      {!p.role ? <h2>Choose a role to see its must-haves and questions</h2> : (
        <>
          <div className="steps" role="group" aria-label="Step">{['Must-haves', 'Questions', 'Wrap up'].map((t, i) => <button key={t} aria-pressed={step === i + 1} onClick={() => setStep(i + 1)}>{t}</button>)}</div>
          <div className={`cols step${step}`}>
            <div className="col">
              <section className="s1"><h2>Must-haves</h2>
                {needs(p.role).map((k) => <div className="line" key={k}><span>{CHECK[k]}</span><Seg label={CHECK[k]} options={['Yes', 'No', 'Unsure']} value={p.checks[k]} onPick={(v) => mark('checks', k, v)} /></div>)}
                {hard.length > 0 && <div className="box stack gap"><p><strong>Missing for {p.role}:</strong> {labels(hard)}. Not a rejection. See if another role fits.</p>
                  <div className="row">{fits.length ? fits.map((r) => <button className="out" key={r} onClick={() => { role(r); say(`Now interviewing for ${r}. Earlier answers are kept.`) }}>Try {r}</button>) : <p>Every other role also has something missing.</p>}</div></div>}
                {missing.includes('hours') && <p className="box gap"><strong>Hours marked No.</strong> If the reason is classes, they only need to inform you in advance.</p>}
              </section>
              <section className="s3 stack"><h2>Wrap up</h2><h3>Preferred length, from January</h3>
                <div className="row" role="group" aria-label="Preferred length">{[3, 4, 6].map((n) => <button key={n} aria-pressed={p.months === n} onClick={() => set({ months: p.months === n ? 0 : n })}>{n} months</button>)}</div>
                <div><h3>Tell the candidate</h3>{Object.entries(TELL).map(([k, [a, b]]) => <label className="tell" key={k}><input type="checkbox" checked={!!p.tell[k]} onChange={(e) => mark('tell', k, e.target.checked)} /><span><strong>{a}:</strong> {b}</span></label>)}</div>
                <p className="soft">{blank.length ? `Still blank: ${blank.join(', ')}.` : 'Everything is filled in.'}</p>
                <button className="main" onClick={finish}>{p.done ? 'Go to next candidate' : 'Finish interview'}</button>
                {p.done && <button onClick={() => set({ done: false })}>Mark as not finished</button>}
              </section>
            </div>
            <div className="col">
              <section className="s2 box stack ask"><p className="small tag">Question {p.q + 1} of 5</p><h2>{question}</h2><p className="small listen">{listen && `Listen for: ${listen}`}</p>
                <div className="row"><button onClick={() => set({ q: (p.q + 4) % 5 })}>Previous</button><button onClick={() => set({ q: (p.q + 1) % 5 })}>Next</button></div></section>
              <section className="s2"><h2>Your rating</h2><p className="small soft">1 weak to 4 strong</p>
                {Object.entries(RATE).map(([k, n]) => <div className="line" key={k}><span>{n}</span><Seg label={n} options={[1, 2, 3, 4]} value={p.ratings[k]} onPick={(v) => mark('ratings', k, v)} /></div>)}</section>
              <section className="s2"><label className="f notes-in">Notes<textarea rows={7} maxLength={10000} placeholder="What did they say or show?" value={p.notes} onChange={(e) => set({ notes: e.target.value })} /></label></section>
            </div>
          </div>
        </>
      )}
    </>
  )
}

function Shortlist({ iv, show }) {
  const [role, setRole] = useState('all')
  const list = iv.list.filter((p) => p.role && (role === 'all' || p.role === role) && (p.done || Object.keys(p.ratings).length))
  const save = () => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv(iv.list)], { type: 'text/csv' }))
    a.download = `mayonix-interviews-${iv.data.date}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 5000)
  }
  return (
    <div className="wide">
      <div className="who"><div><h1>Shortlist</h1><p className="soft">{iv.data.date && `Results due by ${day(iv.data.date, 2)}. `}Listed in interview order, not ranked.</p></div>
        <div className="pick"><label className="f">Role<select value={role} onChange={(e) => setRole(e.target.value)}><option value="all">All roles</option>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></label><button className="main" onClick={save}>Export spreadsheet</button></div></div>
      {list.length ? (
        <table><thead><tr><th scope="col">Candidate</th><th scope="col" className="n">Screening</th>{Object.values(SHORT).map((t) => <th scope="col" className="n" key={t}>{t}</th>)}<th scope="col">Length</th><th scope="col">Must-haves</th><th scope="col">Decision</th></tr></thead>
          <tbody>{list.map((p) => {
            const no = marked(p, 'No'), unsure = marked(p, 'Unsure'), open = needs(p.role).filter((k) => !p.checks[k]).length
            return (
              <tr key={p.id}>
                <th scope="row"><button className="text" onClick={() => show(p.id)}>{p.name}</button><p className="small soft">{p.role}{p.from && p.from !== p.role ? `, first ${p.from}` : ''}</p></th>
                <td className="n" data-l="Screening">{p.screening ? `${p.screening.basics}/21` : '–'}</td>
                {Object.keys(RATE).map((k) => <td className="n" key={k} data-l={SHORT[k]}>{p.ratings[k] || '–'}</td>)}
                <td>{p.months ? `${p.months} months` : 'Not asked'}</td>
                <td className="small">{[no.length && `Missing: ${labels(no)}`, unsure.length && `To confirm: ${labels(unsure)}`, open && `${open} not checked`].filter(Boolean).join('. ') || 'All met'}
                  {p.notes && <details><summary>Notes</summary><p className="notes">{p.notes}</p></details>}</td>
                <td><Seg label={`Decision for ${p.name}`} options={['Select', 'Maybe', 'Decline']} value={p.decision} onPick={(v) => iv.change(p.id, { decision: v })} /></td>
              </tr>
            )
          })}</tbody></table>
      ) : <><h2>Nobody here yet</h2><p>Candidates appear once you rate them or finish their interview.</p></>}
    </div>
  )
}

function Questions({ iv }) {
  const [role, setRole] = useState(ROLES[0])
  return (
    <div className="wide">
      <div className="who"><div><h1>Questions</h1><p className="soft">The questions you ask in the interview. Changes are shared with every interviewer.</p></div>
        <div className="pick"><label className="f">Role<select value={role} onChange={(e) => setRole(e.target.value)}>{ROLES.map((r) => <option key={r}>{r}</option>)}</select></label></div></div>
      {(iv.data.questions[role] || []).map((q, i) => (
        <div className="edit" key={role + i}><strong>{i + 1}</strong>
          {['Question', 'Listen for'].map((t, j) => <label className="f" key={t}>{t}<textarea rows={3} maxLength={500} value={q[j]} onChange={(e) => iv.question(role, i, j, e.target.value)} /></label>)}</div>
      ))}
    </div>
  )
}
