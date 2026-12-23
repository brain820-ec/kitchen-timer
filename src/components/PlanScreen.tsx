import { clock, duration, useNow } from '../lib/device'
import { nextTime } from '../lib/session'
import type { Meal, Plan } from '../lib/types'
import { FoodTag } from './FoodTag'
import { summary } from './MealScreen'
import { Turkey } from './Turkey'
import { Timeline } from './Timeline'

export function PlanScreen({ meal, setMeal, plan, onStart, onMeal }: {
  meal: Meal; setMeal: (m: Meal) => void; plan: Plan; onStart: () => void; onMeal: () => void
}) {
  const now = useNow(10000)
  if (!meal.items.length)
    return <section className="empty"><Turkey mood="asleep" /><h1>No plan yet</h1><p>Add your meat and trimmings first.</p><button className="primary" onClick={onMeal}>Go to meal</button></section>

  const serveAt = nextTime(meal.serveTime, now)
  const first = serveAt + plan.events[0].t * 60000
  const late = (now - first) / 60000
  const tomorrow = new Date(serveAt).getDate() !== new Date(now).getDate()
  const soonest = Math.ceil((now - plan.events[0].t * 60000) / 300000) * 300000
  const lock = (id: string) => setMeal({ ...meal, items: meal.items.map(i => (i.id === id ? { ...i, locked: true } : i)) })
  const order = { error: 0, warn: 1, adjust: 2 }

  return (
    <>
      <header className="hero">
        <h1>Start at {clock(first)}</h1>
        <p>Eat at {meal.serveTime}{tomorrow ? ' tomorrow' : ' today'}. {duration(-plan.events[0].t)} from the first job to the table.</p>
        <button className="small" onClick={() => window.print()}>Print plan</button>
      </header>

      <section className="print-only">
        <h2>Food</h2>
        <ul className="print-food">{meal.items.map(i => <li key={i.id}><b>{i.name}</b> <small>{summary(i)}</small></li>)}</ul>
      </section>

      {late > 1 && (
        <div className="notice error no-print">
          <p><b>Not enough time.</b> You needed to start {duration(late)} ago. The earliest you could eat is {clock(soonest)}.</p>
          <button className="small" onClick={() => setMeal({ ...meal, serveTime: clock(soonest) })}>Eat at {clock(soonest)}</button>
        </div>
      )}
      {[...plan.notices].sort((a, b) => order[a.level] - order[b.level]).map((n, i) => (
        <div className={`notice ${n.level}`} key={i}>
          <p>{n.level === 'adjust' && <b>Temperature changed. </b>}{n.text}</p>
          {n.level === 'adjust' && <button className="small" onClick={() => lock(n.itemId!)}>Use my exact temperature</button>}
        </div>
      ))}

      <section><h2>Ovens</h2><Timeline plan={plan} ovens={meal.ovens} serveAt={serveAt} /></section>

      <section>
        <h2>Steps</h2>
        <ol className="steps">
          {plan.events.map((e, i) => (
            <li key={e.id} className={e.kind}>
              <time className={i && plan.events[i - 1].t === e.t ? 'repeat' : ''}>{clock(serveAt + e.t * 60000)}</time>
              <div><FoodTag event={e} plan={plan} /><b>{e.title}</b>{e.detail && <small>{e.detail}</small>}{e.warn && <small className="warn">⚠ {e.warn}</small>}</div>
            </li>
          ))}
        </ol>
      </section>
      <div className="cta"><button className="primary" onClick={onStart}>Start cooking</button></div>
    </>
  )
}
