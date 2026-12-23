import { useState } from 'react'
import { duration } from '../lib/device'
import { MEATS, TRIMMINGS, makeMeat, makeTrimming, uid } from '../lib/presets'
import { convertTemp } from '../lib/planner'
import type { Item, Meal, Oven, OvenType } from '../lib/types'
import { Check, Choice, Num, Text } from './fields'
import { SavedMeals } from './SavedMeals'
import { ItemSheet } from './ItemSheet'
import { Turkey } from './Turkey'
import { Sheet } from './Sheet'

export function summary(i: Item) {
  const bits: string[] = []
  if (i.weightKg) bits.push(`${i.weightKg} kg`)
  if (i.doneness) bits.push(i.doneness.toLowerCase())
  if (i.stages.length) {
    bits.push(duration(i.stages.reduce((n, s) => n + s.minutes, 0)))
    const at = (o: OvenType) => i.stages.map(s => `${convertTemp(s.temp, i.basis, o)}°C`).join(' then ')
    bits.push(`${at('conventional')} conventional, ${at('fan')} fan`)
    bits.push(`${i.ovenPct}% of oven`)
  } else {
    const total = (steps: Item['before']) => duration(steps.reduce((n, s) => n + s.minutes, 0))
    const hob = i.before.filter(s => s.place === 'hob')
    bits.push(hob.length ? `Hob, ${total(hob)}` : `No oven or hob, ${total(i.before)}`)
  }
  return bits.join(' · ')
}

export function MealScreen({ meal, setMeal, onPlan }: { meal: Meal; setMeal: (m: Meal) => void; onPlan: () => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const [adding, setAdding] = useState<'meat' | 'trimming' | null>(null)
  const patch = (p: Partial<Meal>) => setMeal({ ...meal, ...p })
  const setOven = (id: string, p: Partial<Oven>) => patch({ ovens: meal.ovens.map(o => (o.id === id ? { ...o, ...p } : o)) })
  const item = meal.items.find(i => i.id === open)
  const oven = meal.ovens.find(o => o.id === open)

  const list = (kind: Item['kind'], title: string, empty: string) => (
    <section>
      <div className="row-head"><h2>{title}</h2><button className="small" onClick={() => setAdding(kind)}>Add {kind}</button></div>
      {meal.items.some(i => i.kind === kind) ? (
        <ul className="list">
          {meal.items.filter(i => i.kind === kind).map(i => (
            <li key={i.id}><button onClick={() => setOpen(i.id)}><b>{i.name}</b><small>{summary(i)}</small></button></li>
          ))}
        </ul>
      ) : <p className="muted">{empty}</p>}
    </section>
  )

  return (
    <>
      <header className="hero">
        <div className="brand"><Turkey /><div><h1>Wing It</h1><p>Roast dinner, without the flap.</p></div></div>
        <label>Ready to eat at
          <input type="time" value={meal.serveTime} onChange={e => e.target.value && patch({ serveTime: e.target.value })} />
        </label>
      </header>

      {list('meat', 'Meat', 'Pick a joint and its weight. Times, basting and resting fill in for you.')}
      {list('trimming', 'Trimmings', 'Potatoes, veg, Yorkshires, gravy and anything else.')}

      <section>
        <div className="row-head"><h2>Your kitchen</h2>
          <button className="small" onClick={() => {
            const o: Oven = { id: uid(), name: `Oven ${meal.ovens.length + 1}`, type: 'fan', maxTemp: 250, preheatMin: 15, enabled: true }
            patch({ ovens: [...meal.ovens, o] }); setOpen(o.id)
          }}>Add oven</button>
        </div>
        <ul className="list">
          {meal.ovens.map(o => (
            <li key={o.id} className={o.enabled ? '' : 'off'}>
              <button onClick={() => setOpen(o.id)}><b>{o.name}</b><small>{o.enabled ? `${o.type === 'fan' ? 'Fan' : 'Conventional'} · up to ${o.maxTemp}°C · heats in ${o.preheatMin} min` : 'Not used for this meal'}</small></button>
            </li>
          ))}
        </ul>
        <Num label="Hob rings" value={meal.hobRings} min={1} max={10} onChange={n => patch({ hobRings: Math.round(n) })} />
      </section>

      <SavedMeals meal={meal} setMeal={setMeal} />

      {meal.items.length > 0 && <div className="cta"><button className="primary" onClick={onPlan}>See the plan</button></div>}

      {adding && (
        <Sheet title={`Add ${adding}`} onClose={() => setAdding(null)}>
          <ul className="list">
            {(adding === 'meat' ? MEATS : TRIMMINGS).map(p => (
              <li key={p.id}><button onClick={() => {
                const it = adding === 'meat' ? makeMeat(p.id) : makeTrimming(p.id)
                // A second one gets a number, so instructions say which is which.
                const taken = (n: string) => meal.items.some(i => i.name === n)
                const base = it.name
                for (let n = 2; taken(it.name); n++) it.name = `${base} ${n}`
                patch({ items: [...meal.items, it] })
                if (adding === 'meat' || p.id.startsWith('trim-')) { setAdding(null); setOpen(it.id) }
              }}><b>{p.name}</b>{meal.items.some(i => i.presetId === p.id) && <small>Added</small>}</button></li>
            ))}
          </ul>
        </Sheet>
      )}

      {item && (
        <ItemSheet key={item.id} item={item} ovens={meal.ovens} onClose={() => setOpen(null)}
          onChange={i => patch({ items: meal.items.map(x => (x.id === i.id ? i : x)) })}
          onRemove={() => { patch({ items: meal.items.filter(x => x.id !== item.id) }); setOpen(null) }} />
      )}

      {oven && (
        <Sheet title={oven.name || 'Oven'} onClose={() => setOpen(null)} footer={
          <button className="danger" onClick={() => {
            patch({ ovens: meal.ovens.filter(o => o.id !== oven.id), items: meal.items.map(i => (i.pinnedOven === oven.id ? { ...i, pinnedOven: null } : i)) })
            setOpen(null)
          }}>Remove oven</button>}>
          <Check label="Use for this meal" checked={oven.enabled} onChange={enabled => setOven(oven.id, { enabled })} />
          <div className="grid">
            <Text label="Name" value={oven.name} onChange={name => setOven(oven.id, { name })} />
            <Choice label="Type" value={oven.type} options={[['fan', 'Fan'], ['conventional', 'Conventional']]} onChange={type => setOven(oven.id, { type })} />
            <Num label="Hottest setting" unit="°C" value={oven.maxTemp} min={100} max={350} onChange={maxTemp => setOven(oven.id, { maxTemp })} />
            <Num label="Time to heat up" unit="min" value={oven.preheatMin} min={0} max={60} onChange={n => setOven(oven.id, { preheatMin: Math.round(n) })} />
          </div>
        </Sheet>
      )}
    </>
  )
}
