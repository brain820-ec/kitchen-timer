import { describe, expect, it } from 'vitest'
import { adjustMinutes, countChanges, makePlan, placementsValid } from './planner'
import { MEATS, TRIMMINGS, defaultMeal, makeMeat, makeTrimming, reweigh, setBasis } from './presets'
import { delayFor, nextTime, pushBack, takeFromRest } from './session'
import type { Item, Meal, Plan, Session } from './types'

const meal = (items: Item[], patch: Partial<Meal> = {}): Meal => ({ ...defaultMeal(), items, ...patch })
const oneOven = () => [defaultMeal().ovens[1]]
const custom = (temp: number, minutes: number, pct: number, patch: Partial<Item> = {}): Item =>
  ({ ...makeTrimming('trim-oven'), stages: [{ temp, minutes }], ovenPct: pct, ...patch })
const roast = () => [makeMeat('beef'), ...['roasties', 'parsnips', 'yorkshires', 'stuffing', 'cauli', 'carrots', 'peas', 'gravy'].map(makeTrimming)]
const ev = (p: Plan, id: string) => p.events.find(e => e.id === id)!

/** Independent minute-by-minute check of capacity and temperature, replaying the oven instructions. */
function replay(plan: Plan, m: Meal) {
  for (const o of m.ovens) {
    const ps = plan.placements.filter(p => p.ovenId === o.id)
    if (!ps.length) continue
    const sets = plan.events.filter(e => e.ovenId === o.id && (e.kind === 'temp' || e.kind === 'off')).sort((a, b) => a.t - b.t)
    for (let t = Math.min(...ps.map(p => p.stages[0].start)); t < 0; t++) {
      const inside = ps.flatMap(p => p.stages.filter(s => s.start <= t && s.end > t).map(s => ({ s, pct: p.pct })))
      expect(inside.reduce((n, x) => n + x.pct, 0)).toBeLessThanOrEqual(100)
      const last = sets.filter(e => e.t <= t).at(-1)!
      for (const { s } of inside) {
        expect(last.title).toContain(`to ${s.temp}°C`)
        expect(s.temp).toBeLessThanOrEqual(o.maxTemp)
      }
    }
  }
}

describe('planner', () => {
  it('fits a full roast into two ovens', () => {
    const m = meal(roast()), p = makePlan(m)
    expect(p.notices.filter(n => n.level === 'error')).toEqual([])
    expect(p.placements).toHaveLength(6)
    replay(p, m)
  })

  it('keeps every random meal within oven limits', () => {
    let seed = 7
    const rnd = (n: number) => (seed = (seed * 16807) % 2147483647) % n
    for (let k = 0; k < 40; k++) {
      const items = [makeMeat(MEATS[rnd(MEATS.length)].id), ...Array.from({ length: 2 + rnd(8) }, () => makeTrimming(TRIMMINGS[rnd(TRIMMINGS.length)].id))]
      if (rnd(3) === 0) items.push(makeMeat(MEATS[rnd(MEATS.length)].id))
      const m = meal(items, rnd(2) ? { ovens: oneOven() } : {})
      const p = makePlan(m)
      replay(p, m)
      expect(new Set(p.events.map(e => e.id)).size).toBe(p.events.length)
      for (const pl of p.placements) {
        const it = items.find(i => i.id === pl.itemId)!
        for (const s of pl.stages) expect(Math.abs(s.temp - s.baseTemp)).toBeLessThanOrEqual(it.locked ? 0 : it.tolerance)
      }
      for (const i of items) {
        const steps = i.before.map(s => ev(p, `${i.id}:${s.id}`)).filter(Boolean)
        steps.forEach((s, n) => n && expect(s.t).toBeGreaterThanOrEqual(steps[n - 1].t + i.before[n - 1].minutes))
      }
    }
  }, 120000)

  it('uses exact temperatures when they already work', () => {
    const p = makePlan(meal([custom(180, 40, 30), custom(180, 60, 30)]))
    expect(p.notices).toEqual([])
    expect(countChanges(p.placements)).toBe(0)
  })

  it('moves similar temperatures together in one oven, with a warning and a longer time', () => {
    const a = custom(190, 40, 30), b = custom(180, 60, 30, { locked: true })
    const p = makePlan(meal([a, b], { ovens: oneOven() }))
    const pa = p.placements.find(x => x.itemId === a.id)!
    expect(pa.stages[0]).toMatchObject({ temp: 180, baseTemp: 190 })
    expect(pa.stages[0].end - pa.stages[0].start).toBe(45)
    expect(p.notices.filter(n => n.level === 'adjust').map(n => n.itemId)).toEqual([a.id])
    expect(ev(p, `${a.id}:in`).warn).toContain('190°C → 180°C')
  })

  it('converts temperatures between oven types without calling it an adjustment', () => {
    const p = makePlan(meal([custom(200, 30, 30)], { ovens: [defaultMeal().ovens[0]] }))
    expect(p.placements[0].stages[0].temp).toBe(180)
    expect(p.notices).toEqual([])
    expect(setBasis(custom(200, 30, 30), 'fan').stages[0].temp).toBe(180)
  })

  it('sets the fan oven exactly 20°C below conventional for every food', () => {
    const [fan, conv] = defaultMeal().ovens
    for (const i of [...MEATS.map(m => makeMeat(m.id)), ...TRIMMINGS.filter(t => t.oven).map(t => makeTrimming(t.id))])
      for (const item of [i, setBasis(i, 'fan')]) {
        const temps = (o: typeof fan) => makePlan(meal([item], { ovens: [o] })).placements[0].stages.map(s => s.temp)
        expect(temps(fan)).toEqual(temps(conv).map(t => t - 20))
      }
  })

  it('shows the temperature you entered when a converted one is changed', () => {
    const a = custom(190, 40, 30), b = custom(180, 60, 30, { locked: true })
    const p = makePlan(meal([a, b], { ovens: [defaultMeal().ovens[0]] }))
    expect(ev(p, `${a.id}:in`).warn).toContain('170°C (190°C conventional) → 160°C')
  })

  it('respects pinned ovens', () => {
    for (const o of defaultMeal().ovens)
      expect(makePlan(meal([custom(180, 30, 30, { pinnedOven: o.id })])).placements[0].ovenId).toBe(o.id)
  })

  it('explains what does not fit and still plans the rest', () => {
    const p = makePlan(meal([custom(180, 60, 120), custom(180, 60, 50)]))
    expect(p.placements).toHaveLength(1)
    expect(p.notices[0]).toMatchObject({ level: 'error' })
    expect(makePlan(meal([custom(300, 30, 20)])).notices[0].text).toContain('hotter')
    expect(makePlan(meal([custom(180, 30, 20)], { ovens: [] })).notices[0].text).toContain('no oven')
  })

  it('finishes food early, with a warning, when the oven is oversubscribed', () => {
    const p = makePlan(meal([custom(180, 40, 60), custom(180, 40, 60)], { ovens: oneOven() }))
    expect(p.placements).toHaveLength(2)
    expect(p.notices.some(n => n.text.includes('min early') && n.level === 'warn')).toBe(true)
  })

  it('bastes and rests on schedule', () => {
    const b = { ...makeMeat('beef'), basteEvery: 30, restMin: 30, carveMin: 10 }
    const p = makePlan(meal([b]))
    expect(ev(p, `${b.id}:out`).t).toBe(-40)
    const start = ev(p, `${b.id}:in`).t
    expect(p.events.filter(e => e.title.startsWith('Baste')).map(e => e.t - start)).toEqual([30, 60])
  })

  it('never uses more hob rings than you have unless it warns', () => {
    const p = makePlan(meal(['carrots', 'peas', 'broccoli', 'gravy'].map(makeTrimming), { hobRings: 1 }))
    expect(p.notices.some(n => n.text.includes('hob rings'))).toBe(true)
    const q = makePlan(meal(['carrots', 'peas', 'gravy'].map(makeTrimming)))
    expect(q.notices).toEqual([])
  })

  it('makes gravy from granules without a hob ring, close to serving', () => {
    const g = makeTrimming('gravy-granules')
    const p = makePlan(meal([makeTrimming('peas'), g], { hobRings: 1 }))
    expect(p.notices).toEqual([])
    const [kettle, stir] = g.before.map(s => ev(p, `${g.id}:${s.id}`))
    expect(stir.t).toBeGreaterThanOrEqual(kettle.t + 4)
    expect(stir.t).toBeGreaterThanOrEqual(-10)
  })

  it('cooks frozen roast potatoes with no peeling, parboiling or hot fat', () => {
    const f = makeTrimming('frozen-roasties')
    const p = makePlan(meal([f]))
    expect(p.events.filter(e => e.itemId).map(e => [e.kind, e.t])).toEqual([['in', -40], ['during', -20], ['out', 0]])
  })

  it('puts frozen Yorkshires in for the last few minutes, with no batter or hot fat', () => {
    const y = makeTrimming('frozen-yorkshires')
    const p = makePlan(meal([y]))
    expect(p.events.filter(e => e.itemId).map(e => [e.kind, e.t])).toEqual([['in', -5], ['out', 0]])
  })

  it('starts meats at 100% of the oven and trimmings at 25%, and keeps your own value when the weight changes', () => {
    for (const m of MEATS) expect(makeMeat(m.id).ovenPct).toBe(100)
    for (const t of TRIMMINGS) expect(makeTrimming(t.id).ovenPct).toBe(t.oven ? 25 : 0)
    expect(reweigh({ ...makeMeat('beef'), ovenPct: 60 }, 3).ovenPct).toBe(60)
  })

  it('handles an empty meal', () => expect(makePlan(meal([])).events.map(e => e.id)).toEqual(['serve']))

  it('scales time with temperature and weight', () => {
    expect(adjustMinutes(40, 190, 180)).toBe(45)
    expect(adjustMinutes(40, 180, 190)).toBeLessThan(40)
    expect(adjustMinutes(5, 200, 180)).toBe(6)
    expect(adjustMinutes(5, 200, 220)).toBe(4)
    let last = 0
    for (let kg = 1; kg < 10; kg += 0.1) {
      const t = reweigh(makeMeat('turkey'), kg).stages[0].minutes
      expect(t).toBeGreaterThanOrEqual(last)
      last = t
    }
  })
})

describe('cooking session', () => {
  const start = (items: Item[], patch: Partial<Meal> = {}): Session => {
    const m = meal(items, patch)
    return { plan: makePlan(m), ovens: m.ovens, serveAt: 0, done: [] }
  }

  it('pushes back unstarted jobs but not food already cooking', () => {
    const beef = makeMeat('beef'), a = custom(180, 60, 20), b = custom(180, 20, 20)
    const s0 = start([beef, a, b])
    const s = { ...s0, done: [`${beef.id}:in`, `${a.id}:in`] }
    const out = ev(s.plan, `${beef.id}:out`)
    const n = pushBack(s, 10, out)
    expect(ev(n.plan, out.id).t).toBe(out.t + 10)
    expect(ev(n.plan, `${a.id}:out`).t).toBe(ev(s.plan, `${a.id}:out`).t)
    expect(ev(n.plan, `${b.id}:in`).t).toBe(ev(s.plan, `${b.id}:in`).t + 10)
    expect(ev(n.plan, 'serve').t).toBe(10)
    expect(placementsValid(n.plan.placements)).toBe(true)
  })

  it('takes extra time from resting only when the oven is free', () => {
    const beef = makeMeat('beef')
    const s = start([beef]), out = ev(s.plan, `${beef.id}:out`)
    const n = takeFromRest(s, out, 10)!
    expect(ev(n.plan, out.id).t).toBe(out.t + 10)
    expect(ev(n.plan, 'serve').t).toBe(0)
    expect(n.plan.events.find(e => e.kind === 'off')!.t).toBe(out.t + 10)
    expect(takeFromRest(s, out, 25)).toBeNull()
    const busy = start([{ ...beef, ovenPct: 90 }, custom(180, 40, 90, { maxEarly: 0 })], { ovens: oneOven() })
    expect(takeFromRest(busy, ev(busy.plan, `${beef.id}:out`), 10)).toBeNull()
  })

  it('counts extra time from now when a step is overdue', () => {
    const s = start([makeMeat('beef')]), e = s.plan.events[3]
    expect(delayFor(s, e, 10, (e.t + 4) * 60000)).toBe(14)
    expect(delayFor(s, e, 10, (e.t - 4) * 60000)).toBe(10)
  })

  it('rolls a past time to tomorrow', () => {
    const now = new Date(2026, 0, 5, 16, 0).getTime()
    expect(nextTime('15:00', now)).toBe(new Date(2026, 0, 6, 15, 0).getTime())
    expect(nextTime('17:00', now)).toBe(new Date(2026, 0, 5, 17, 0).getTime())
  })
})
