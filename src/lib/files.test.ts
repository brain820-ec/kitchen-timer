import { describe, expect, it } from 'vitest'
import { fromFile, toFile } from './files'
import { makePlan } from './planner'
import { MEATS, TRIMMINGS, defaultMeal, makeMeat, makeTrimming } from './presets'

const full = () => ({ ...defaultMeal(), items: [...MEATS.map(m => makeMeat(m.id)), ...TRIMMINGS.map(t => makeTrimming(t.id))] })

describe('meal files', () => {
  it('brings back exactly what was saved', () => {
    const meal = full()
    meal.items[0].pinnedOven = 'oven-fan'
    const r = fromFile(toFile('Sunday', meal))
    expect(r.name).toBe('Sunday')
    expect(JSON.parse(JSON.stringify(r.meal))).toEqual(JSON.parse(JSON.stringify(meal)))
  })
  it('rejects files that are not meals', () => {
    for (const bad of ['', 'hello', '[]', '{}', '{"app":"roast-timer","version":1}']) expect(() => fromFile(bad)).toThrow(/file/)
  })
  it('repairs bad values so the planner still works', () => {
    const r = fromFile(JSON.stringify({ app: 'roast-timer', version: 1, meal: { serveTime: '99:99', hobRings: -3, ovens: [{ id: 'a', maxTemp: 'hot' }, { id: 'a' }],
      items: [{ id: 'a', name: 5, stages: [{ temp: 1e9, minutes: -4 }], pinnedOven: 'zzz', before: [{ minutes: 1e12, canWait: null }], during: 'x' }] } }))
    expect(new Set([...r.meal.ovens, ...r.meal.items].map(x => x.id)).size).toBe(3)
    expect(r.meal).toMatchObject({ serveTime: '15:00', hobRings: 1 })
    expect(() => makePlan(r.meal)).not.toThrow()
  })
})

describe('instructions', () => {
  it('always say which food they are for', () => {
    const items = full().items
    for (const item of items) {
      const p = makePlan({ ...defaultMeal(), items: [item] })
      for (const e of p.events) {
        if (e.kind === 'temp') expect(e.detail?.toLowerCase()).toContain(item.name.toLowerCase())
        else if (e.itemId) expect(e.itemName).toBe(item.name)
      }
      // Built-in labels name the food themselves.
      if (/custom|trim-/.test(item.presetId)) continue
      const words = item.name.toLowerCase().replace(/roast|boiled|whole|leg of|brussels|puddings?/g, '').trim().split(/\s+/).map(w => w.replace(/(oes|s)$/, ''))
      for (const l of [...item.before.flatMap(s => [s.label, s.doneLabel]), ...item.during.map(d => d.label), item.inLabel])
        if (l) expect(words.some(w => l.toLowerCase().includes(w)), `${item.name}: ${l}`).toBe(true)
    }
  })
})
