import { useMemo, useState } from 'react'
import { CookScreen } from './components/CookScreen'
import { MealScreen } from './components/MealScreen'
import { PlanScreen } from './components/PlanScreen'
import { enableSound, useStored } from './lib/device'
import { makePlan } from './lib/planner'
import { defaultMeal } from './lib/presets'
import { nextTime } from './lib/session'
import type { Meal, Session } from './lib/types'

type Tab = 'meal' | 'plan' | 'cook'

export default function App() {
  const [meal, setMeal] = useStored<Meal>('roast.meal.v1', defaultMeal)
  const [session, setSession] = useStored<Session | null>('roast.session.v1', () => null)
  const [tab, setTab] = useState<Tab>(session ? 'cook' : 'meal')
  const plan = useMemo(() => (tab === 'plan' ? makePlan(meal) : null), [tab, meal])

  const go = (t: Tab) => { setTab(t); window.scrollTo(0, 0) }
  const start = () => {
    if (!plan || (session && !confirm('Start again with this plan? Your current cooking progress will be lost.'))) return
    enableSound()
    setSession({ plan, ovens: meal.ovens, serveAt: nextTime(meal.serveTime), done: [] })
    go('cook')
  }

  return (
    <>
      <main>
        {tab === 'meal' && <MealScreen meal={meal} setMeal={setMeal} onPlan={() => go('plan')} />}
        {tab === 'plan' && plan && <PlanScreen meal={meal} setMeal={setMeal} plan={plan} onStart={start} onMeal={() => go('meal')} />}
        {tab === 'cook' && <CookScreen session={session} setSession={setSession} onPlan={() => go('plan')} />}
      </main>
      <nav aria-label="Screens">
        {(['meal', 'plan', 'cook'] as Tab[]).map(t => (
          <button key={t} aria-current={tab === t ? 'page' : undefined} onClick={() => go(t)}>
            {{ meal: 'Meal', plan: 'Plan', cook: 'Cook' }[t]}
            {t === 'cook' && session && <span className="live" aria-label="in progress" />}
          </button>
        ))}
      </nav>
    </>
  )
}
