import { useEffect, useRef, useState } from 'react'
import { chime, clock, duration, enableSound, soundReady, useNow, useWakeLock } from '../lib/device'
import { delayFor, nowT, pending, pushBack, takeFromRest } from '../lib/session'
import type { PlanEvent, Session } from '../lib/types'
import { FoodTag } from './FoodTag'
import { Turkey } from './Turkey'
import { Timeline } from './Timeline'

type Props = { session: Session | null; setSession: (s: Session | null) => void; onPlan: () => void }

export function CookScreen({ session, setSession, onPlan }: Props) {
  if (!session)
    return <section className="empty"><Turkey mood="asleep" /><h1>Nothing cooking</h1><p>Check your plan, then start cooking from there.</p><button className="primary" onClick={onPlan}>Go to plan</button></section>
  return <Cooking session={session} setSession={setSession} />
}

function countdown(min: number) {
  const s = Math.max(0, Math.ceil(min * 60)), h = Math.floor(s / 3600)
  const p = (n: number) => String(n).padStart(2, '0')
  return h ? `${h}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}` : `${Math.floor(s / 60)}:${p(s % 60)}`
}

function Cooking({ session: s, setSession }: { session: Session; setSession: (s: Session | null) => void }) {
  const now = useNow(250)
  const awake = useWakeLock()
  const [longer, setLonger] = useState<PlanEvent | null>(null)
  const [quiet, setQuiet] = useState('')
  const [message, setMessage] = useState('')
  const t = nowT(s, now)
  const todo = pending(s)
  const due = todo.filter(e => e.t <= t)
  const current = due.length ? due : todo.filter(e => e.t === todo[0]?.t)
  const later = todo.filter(e => !current.includes(e))
  const dueKey = due.map(e => e.id).join('|')
  const last = useRef(0)

  // Ring when a step falls due, then every 10 seconds until it's done or silenced.
  useEffect(() => {
    if (!dueKey || quiet === dueKey) return
    if (now - last.current >= 10000) { last.current = now; chime() }
  }, [now, dueKey, quiet])
  useEffect(() => { last.current = 0 }, [dueKey])

  const act = (next: Session, msg = '') => { enableSound(); setLonger(null); setMessage(msg); setSession(next) }
  const at = (e: PlanEvent) => clock(s.serveAt + e.t * 60000)
  const serve = s.plan.events.find(e => e.kind === 'serve')!

  if (!todo.length)
    return <section className="empty"><Turkey /><h1>Dinner's ready</h1><p>Everything is done. Gobble it up.</p><button className="primary" onClick={() => setSession(null)}>Finish</button></section>

  const extend = (e: PlanEvent, extra: number) => {
    const n = delayFor(s, e, extra, now)
    const rest = takeFromRest(s, e, n)
    if (rest) return act(rest, `${extra} more minutes, taken from the resting time. Still eating at ${at(serve)}.`)
    act(pushBack(s, n, e), `Everything not yet started moves back ${duration(n)}. Eating at ${clock(s.serveAt + (serve.t + n) * 60000)}. Food already cooking keeps its own time, so keep it warm when it's done.`)
  }

  return (
    <>
      {!soundReady() && <button className="banner" onClick={enableSound}>Tap to turn on the alarm sound</button>}
      {!awake && <p className="banner">This browser won't keep the screen on. Turn off auto-lock in your phone's settings while you cook.</p>}

      <section className={`now ${due.length ? 'due' : ''}`}>
        <div className="time-now"><Turkey mood={due.length ? 'panic' : 'happy'} /><p>Time now <time>{clock(now)}</time></p></div>
        <p className="now-label">{due.length ? (t - due[0].t >= 1 ? `Due ${duration(t - due[0].t)} ago` : 'Gobble gobble! Do this now') : `Next step at ${at(current[0])}`}</p>
        {!due.length && <p className="count" role="timer">{[...countdown(current[0].t - t)].map((c, i) => <span key={i} className={c === ':' ? 'colon' : ''}>{c}</span>)}</p>}
        <ul>
          {current.map(e => (
            <li key={e.id}>
              <FoodTag event={e} plan={s.plan} /><h1>{e.title}</h1>
              {e.detail && <p>{e.detail}</p>}
              {e.warn && <p className="warn">⚠ {e.warn}</p>}
              <div className="actions">
                <button className="primary" onClick={() => act({ ...s, done: [...s.done, e.id] })}>Done</button>
                {(e.kind === 'out' || e.kind === 'stepDone') && <button onClick={() => { enableSound(); setLonger(longer?.id === e.id ? null : e) }}>Needs longer</button>}
              </div>
              {longer?.id === e.id && <div className="actions">{[5, 10, 15, 20].map(n => <button key={n} onClick={() => extend(e, n)}>+{n} min</button>)}</div>}
            </li>
          ))}
        </ul>
        {current.length > 1 && <button className="all" onClick={() => act({ ...s, done: [...s.done, ...current.map(e => e.id)] })}>All {current.length} done</button>}
        {due.length > 0 && quiet !== dueKey && <button className="text" onClick={() => setQuiet(dueKey)}>Silence alarm</button>}
      </section>
      <p className="message" role="status">{message}</p>

      <div className="tools">
        <button className="small" disabled={!s.done.length} onClick={() => act({ ...s, done: s.done.slice(0, -1) })}>Undo last done</button>
        <button className="small" onClick={() => act(pushBack(s, 5), `Moved back 5 minutes. Eating at ${clock(s.serveAt + (serve.t + 5) * 60000)}.`)}>I'm 5 min behind</button>
      </div>

      <section>
        <h2>Coming up</h2>
        <ol className="steps">
          {later.map((e, i) => (
            <li key={e.id} className={e.kind}>
              <time>{i && later[i - 1].t === e.t ? '' : at(e)}</time>
              <div><FoodTag event={e} plan={s.plan} /><b>{e.title}</b>{e.kind === 'temp' && e.detail && <small>{e.detail}</small>}{e.warn && <small className="warn">⚠ {e.warn}</small>}</div>
            </li>
          ))}
        </ol>
      </section>
      <section><h2>Ovens</h2><Timeline plan={s.plan} ovens={s.ovens} serveAt={s.serveAt} now={t} /></section>
      <div className="cta"><button className="danger" onClick={() => confirm('Stop cooking and clear your progress? Your meal is kept.') && setSession(null)}>Stop cooking</button></div>
    </>
  )
}
