import type { Item, Meal, Notice, Oven, OvenType, Placement, Plan, PlanEvent, Step } from './types'

const EARLY_STEP = 5
const BEAM = 120
const RELAXED_EARLY = 90
const UNPLACED = 1000

/** A fan oven runs 20°C lower than a conventional one for the same result. */
export const convertTemp = (t: number, from: OvenType, to: OvenType) =>
  from === to ? t : from === 'conventional' ? t - 20 : t + 20

/** Estimated cooking time at a different temperature. Heat flow is roughly
 *  proportional to the gap between the oven and the food (taken as 60°C). */
export function adjustMinutes(minutes: number, base: number, actual: number) {
  if (base === actual) return minutes
  const m = (minutes * (base - 60)) / (actual - 60)
  const step = minutes < 20 ? 1 : 5 // rounding a 5 minute item to 10 would burn it
  return actual < base ? Math.ceil(m / step) * step : Math.min(minutes, Math.max(step, Math.round(m / step) * step))
}

/** Minutes an oven needs to move between two temperatures. */
export const changeGap = (a: number, b: number) =>
  a === b ? 0 : Math.max(5, Math.ceil(Math.abs(a - b) / 25) * 5)

const startOf = (p: Placement) => p.stages[0].start
const endOf = (p: Placement) => p.stages[p.stages.length - 1].end

function tempsClash(a: Placement, b: Placement) {
  for (const x of a.stages)
    for (const y of b.stages) {
      const gap = changeGap(x.temp, y.temp)
      if (gap && x.end + gap > y.start && y.end + gap > x.start) return true
    }
  return false
}

/** Can p join the others without breaking temperature or capacity limits? */
export function fits(p: Placement, others: Placement[]) {
  const same = others.filter(o => o.ovenId === p.ovenId)
  if (p.pct > 100 || same.some(o => tempsClash(p, o))) return false
  const s = startOf(p), e = endOf(p)
  const over = same.filter(o => startOf(o) < e && endOf(o) > s)
  for (const t of [s, ...over.map(startOf).filter(x => x > s)]) {
    let sum = p.pct
    for (const o of over) if (startOf(o) <= t && endOf(o) > t) sum += o.pct
    if (sum > 100) return false
  }
  return true
}

export const placementsValid = (ps: Placement[]) => ps.every((p, i) => fits(p, ps.slice(0, i)))

/** Temperature changes needed, summed over all ovens. */
export function countChanges(ps: Placement[]) {
  let n = 0
  for (const id of new Set(ps.map(p => p.ovenId))) {
    const segs = ps.filter(p => p.ovenId === id).flatMap(p => p.stages).sort((a, b) => a.start - b.start)
    for (let i = 1; i < segs.length; i++) if (segs[i].temp !== segs[i - 1].temp) n++
  }
  return n
}

type Slot = Placement | null
type Mode = 'exact' | 'adjust' | 'relaxed' | 'partial'

function candidates(item: Item, ovens: Oven[], mode: Mode): Slot[] {
  const out: Slot[] = []
  const pinned = ovens.filter(o => o.id === item.pinnedOven)
  const relaxed = mode === 'relaxed' || mode === 'partial'
  const maxEarly = relaxed ? Math.max(RELAXED_EARLY, item.maxEarly) : item.maxEarly
  const tol = mode === 'exact' || item.locked ? 0 : item.tolerance
  for (const oven of pinned.length ? pinned : ovens) {
    const options = item.stages.map(s => {
      const exact = convertTemp(s.temp, item.basis, oven.type)
      const temps = new Set([exact])
      for (let t = Math.ceil((exact - tol) / 5) * 5; t <= exact + tol; t += 5) temps.add(t)
      return [...temps].filter(t => t <= oven.maxTemp && t >= 70).map(temp => ({
        temp, baseTemp: exact, baseMinutes: s.minutes, minutes: adjustMinutes(s.minutes, exact, temp),
      }))
    })
    let combos: (typeof options)[number][] = [[]]
    for (const o of options) combos = combos.flatMap(c => o.map(x => [...c, x]))
    for (const c of combos)
      for (let early = 0; early <= maxEarly; early += relaxed && early >= 15 ? 15 : EARLY_STEP) {
        const end = -(item.restMin + item.carveMin) - early
        let t = end - c.reduce((n, x) => n + x.minutes, 0)
        const stages = c.map(({ minutes, ...x }) => ({ ...x, start: t, end: (t += minutes) }))
        out.push({ itemId: item.id, name: item.name, ovenId: oven.id, pct: item.ovenPct, early, stages })
      }
  }
  if (mode === 'partial') out.push(null)
  return out
}

function ownCost(p: Slot, item: Item) {
  if (!p) return UNPLACED
  let c = p.early * (item.kind === 'meat' ? 0.3 : 1)
  if (p.early > item.maxEarly) c += (p.early - item.maxEarly) * 2
  for (const s of p.stages) if (s.temp !== s.baseTemp) c += (item.kind === 'meat' ? 12 : 5) + Math.abs(s.temp - s.baseTemp) * 0.3
  return c
}

const sharedCost = (ps: Placement[]) => countChanges(ps) * 10 + new Set(ps.map(p => p.ovenId)).size * 2

interface State { slots: Map<string, Slot>; own: number; total: number }
const placed = (s: State) => [...s.slots.values()].filter((p): p is Placement => !!p)

/** Beam search over several item orders, then item-by-item improvement. */
function search(items: Item[], ovens: Oven[], mode: Mode): State | null {
  const cands = new Map(items.map(i => [i.id, candidates(i, ovens, mode).map(p => ({ p, own: ownCost(p, i) }))]))
  if ([...cands.values()].some(c => !c.length)) return null
  const mins = (i: Item) => i.stages.reduce((n, s) => n + s.minutes, 0)
  const temp = (i: Item) => Math.max(...i.stages.map(s => s.temp))
  const orders = [
    [...items].sort((a, b) => mins(b) * b.ovenPct - mins(a) * a.ovenPct),
    [...items].sort((a, b) => temp(b) - temp(a) || b.ovenPct - a.ovenPct),
    [...items].sort((a, b) => a.maxEarly - b.maxEarly || b.ovenPct - a.ovenPct),
  ]
  let best: State | null = null
  for (const order of orders) {
    let beam: State[] = [{ slots: new Map(), own: 0, total: 0 }]
    for (const item of order) {
      const next: State[] = []
      for (const st of beam) {
        const ps = placed(st)
        for (const { p, own } of cands.get(item.id)!) {
          if (p && !fits(p, ps)) continue
          const o = st.own + own
          next.push({ slots: new Map(st.slots).set(item.id, p), own: o, total: o + sharedCost(p ? [...ps, p] : ps) })
        }
      }
      beam = next.sort((a, b) => a.total - b.total).slice(0, BEAM)
    }
    if (beam[0] && (!best || beam[0].total < best.total)) best = beam[0]
  }
  for (let improved = !!best; improved; ) {
    improved = false
    for (const item of items) {
      const cur: State = best!
      const old = cands.get(item.id)!.find(c => c.p === cur.slots.get(item.id))!
      const rest = placed(cur).filter(p => p.itemId !== item.id)
      for (const { p, own } of cands.get(item.id)!) {
        if (p && !fits(p, rest)) continue
        const o = cur.own - old.own + own
        const total = o + sharedCost(p ? [...rest, p] : rest)
        if (total < best!.total - 1e-6) {
          best = { slots: new Map(cur.slots).set(item.id, p), own: o, total }
          improved = true
        }
      }
    }
  }
  return best
}

/** "the roast beef", but "the Yorkshire puddings" */
const the = (name: string) => 'the ' + (/^(Yorkshire|Brussels|[A-Z]{2})/.test(name) ? name : name.charAt(0).toLowerCase() + name.slice(1))
const theOven = (name: string) => (/oven$/i.test(name) ? the(name) : name)

const isOvenItem = (i: Item) => i.stages.some(s => s.minutes > 0)

export function makePlan(meal: Meal): Plan {
  const ovens = meal.ovens.filter(o => o.enabled)
  const notices: Notice[] = []
  const items = meal.items.map(i => ({ ...i, stages: i.stages.filter(s => s.minutes > 0) }))
  const ovenItems = items.filter(isOvenItem)

  // Your exact settings come first. Adjust only if they can't work or it saves a temperature change.
  const exact = search(ovenItems, ovens, 'exact')
  let state = exact
  if (!exact || countChanges(placed(exact)) > 0) {
    const adj = search(ovenItems, ovens, 'adjust')
    if (adj && (!exact || (adj.total < exact.total && countChanges(placed(adj)) < countChanges(placed(exact))))) state = adj
  }
  state ??= search(ovenItems, ovens, 'relaxed') ?? search(ovenItems, ovens, 'partial')

  const placements = state ? placed(state) : []
  const skipped = new Set(ovenItems.filter(i => !placements.some(p => p.itemId === i.id)).map(i => i.id))
  for (const i of ovenItems.filter(x => skipped.has(x.id))) {
    const reason = !ovens.length ? 'no oven is switched on'
      : !candidates(i, ovens, 'adjust').length ? 'it needs a hotter oven than you have'
      : i.ovenPct > 100 ? 'it takes up more than a whole oven'
      : "there isn't enough oven space at the right temperature"
    notices.push({ level: 'error', itemId: i.id, text: `${i.name} isn't in this plan: ${reason}. Try lowering its oven %, allowing a bigger temperature change, unpinning it, or adding an oven.` })
  }

  const events = buildEvents(items.filter(i => !skipped.has(i.id)), placements, ovens, meal.hobRings, notices)
  const rests = Object.fromEntries(placements.map(p => [p.itemId, items.find(i => i.id === p.itemId)!.restMin + p.early]))
  return { placements, events, notices, serveT: 0, rests }
}

const RANK: Record<PlanEvent['kind'], number> = { out: 0, temp: 1, in: 2, during: 3, step: 4, stepDone: 4, carve: 5, off: 6, serve: 7 }
export const sortEvents = (e: PlanEvent[]) => [...e].sort((a, b) => a.t - b.t || RANK[a.kind] - RANK[b.kind])

function buildEvents(items: Item[], placements: Placement[], ovens: Oven[], rings: number, notices: Notice[]) {
  const events: PlanEvent[] = [{ id: 'serve', t: 0, kind: 'serve', title: 'Serve and enjoy' }]
  const busy: [number, number][] = [] // times your hands are full
  const oven = (id: string) => ovens.find(o => o.id === id)!

  // Oven temperatures
  for (const o of ovens) {
    const segs = placements.filter(p => p.ovenId === o.id)
      .flatMap(p => p.stages.map((s, i) => ({ ...s, itemId: p.itemId, own: i > 0 })))
      .sort((a, b) => a.start - b.start)
    let cur: number | null = null, lastEnd = -Infinity, n = 0
    const add = (t: number, kind: 'temp' | 'off', title: string, detail?: string, startedBy?: string) => {
      events.push({ id: `${o.id}:${kind}${n++}`, t, kind, title, detail, ovenId: o.id, startedBy })
      busy.push([t, t + 1])
    }
    for (const s of segs) {
      const names = segs.filter(x => x.start === s.start && x.temp === s.temp).map(x => the(items.find(i => i.id === x.itemId)!.name))
      const why = `For ${names.join(' and ')}.`
      if (cur !== null && s.start - lastEnd >= o.preheatMin + 20) {
        add(lastEnd, 'off', `Turn off ${theOven(o.name)}`)
        cur = null
      }
      if (cur === null) add(s.start - o.preheatMin, 'temp', `Heat ${theOven(o.name)} to ${s.temp}°C`, why)
      else if (cur !== s.temp) {
        const t = s.own ? s.start : s.start - changeGap(cur, s.temp)
        add(t, 'temp', `Turn ${theOven(o.name)} ${s.temp > cur ? 'up' : 'down'} to ${s.temp}°C`, why, s.own ? `${s.itemId}:in` : undefined)
      }
      cur = s.temp
      lastEnd = Math.max(lastEnd, s.end)
    }
    if (cur !== null) add(lastEnd, 'off', `Turn off ${theOven(o.name)}`)
  }

  // Into, during and out of the oven
  for (const p of placements) {
    const item = items.find(i => i.id === p.itemId)!
    const o = oven(p.ovenId), start = startOf(p), end = endOf(p), inId = `${item.id}:in`
    const changed = p.stages.map((s, i) => ({ ...s, entered: item.stages[i].temp })).filter(s => s.temp !== s.baseTemp)
    let warn: string | undefined
    if (changed.length) {
      const from = changed.map(s => `${s.baseTemp}°C${item.basis === o.type ? '' : ` (${s.entered}°C ${item.basis})`} → ${s.temp}°C, ${s.end - s.start === s.baseMinutes ? `still ${s.baseMinutes}` : `${s.baseMinutes} → ${s.end - s.start}`} min`).join('; ')
      warn = `Temperature changed: ${from}. ${item.coreTemp ? `The time is an estimate, so check the middle reaches ${item.coreTemp}°C.` : "Check it's done."}`
      notices.push({ level: 'adjust', itemId: item.id, text: `${item.name} in ${o.name}: ${from}. ${item.coreTemp ? `Check the middle reaches ${item.coreTemp}°C.` : 'Check it before serving.'}` })
    }
    if (p.early > item.maxEarly)
      notices.push({ level: 'warn', itemId: item.id, text: `There isn't room for everything at once, so ${the(item.name)} will be ready ${p.early} min early. ${item.kind === 'meat' ? `That means a longer rest of ${item.restMin + p.early} min, so wrap it well.` : 'Cover and keep hot (above 63°C).'}` })

    events.push({
      id: inId, t: start, kind: 'in', itemId: item.id, ovenId: o.id, warn,
      title: item.inLabel ? `${item.inLabel} (${o.name})` : `Put ${the(item.name)} in ${theOven(o.name)}`,
      detail: `${p.stages.map(s => `${s.end - s.start} min at ${s.temp}°C`).join(', then ')}. Uses ${p.pct}% of the oven.`,
    })
    busy.push([start, start + 1])

    const total = end - start
    const ratio = total / p.stages.reduce((n, s) => n + s.baseMinutes, 0)
    const during = (id: string, t: number, title: string, mins: number) => {
      if (t <= start || t >= end) return
      events.push({ id: `${item.id}:${id}`, t, kind: 'during', title, itemId: item.id, ovenId: o.id, startedBy: inId })
      busy.push([t, t + mins])
    }
    if (item.basteEvery > 0)
      for (let t = item.basteEvery, n = 1; t <= total - 10; t += item.basteEvery, n++) during(`baste${n}`, start + t, `Baste ${the(item.name)}`, 2)
    for (const d of item.during) {
      const m = d.min > 15 ? Math.round(d.min * ratio) : d.min
      during(d.id, d.from === 'start' ? start + m : end - m, d.label, 2)
    }

    const rest = item.restMin + p.early
    const check = item.coreTemp ? `Check the middle is ${item.coreTemp}°C first. ` : ''
    events.push({
      id: `${item.id}:out`, t: end, kind: 'out', itemId: item.id, ovenId: o.id, startedBy: inId, warn,
      title: `Take ${the(item.name)} out of ${theOven(o.name)}`,
      detail: check + (item.restMin > 0 ? `Cover loosely and rest for ${rest} min.` : p.early > 0 ? `Cover and keep warm for ${p.early} min.` : 'Ready to serve.'),
    })
    busy.push([end, end + 1])
    if (item.carveMin > 0) events.push({ id: `${item.id}:carve`, t: -item.carveMin, kind: 'carve', title: `Carve ${the(item.name)}`, itemId: item.id })
  }

  scheduleSteps(items, placements, rings, busy, events, notices)
  const names = new Map(items.map(i => [i.id, i.name]))
  return sortEvents(events.map(e => (e.itemId ? { ...e, itemName: names.get(e.itemId) } : e)))
}

/** Prep and hob steps, worked backwards from when each is needed, sliding earlier to avoid clashes. */
function scheduleSteps(items: Item[], placements: Placement[], rings: number, busy: [number, number][], events: PlanEvent[], notices: Notice[]) {
  const hob: [number, number][] = []
  const hits = (l: [number, number][], s: number, e: number) => l.filter(([a, b]) => a < e && b > s)
  const hobFull = (s: number, e: number) => {
    const over = hits(hob, s, e)
    return [s, ...over.map(x => x[0]).filter(t => t > s)].some(t => over.filter(([a, b]) => a <= t && b > t).length >= rings)
  }
  const handsClash = (st: Step, s: number, e: number) =>
    (st.handsOn > 0 && hits(busy, s, s + Math.min(st.handsOn, st.minutes)).length > 0) || (!!st.doneLabel && hits(busy, e, e + 1).length > 0)

  const flex = (i: Item) => (i.before.length ? i.before[i.before.length - 1].canWait : 0)
  for (const item of items.filter(i => i.before.length).sort((a, b) => flex(a) - flex(b))) {
    const p = placements.find(x => x.itemId === item.id)
    let need = p ? startOf(p) : -(item.restMin + item.carveMin)
    for (const st of [...item.before].reverse()) {
      let end = need, found = false, hobOnly: number | null = null
      for (let w = 0; w <= st.canWait && !found; w++) {
        const e = need - w, s = e - st.minutes
        if (st.place === 'hob' && hobFull(s, e)) continue
        hobOnly ??= e
        if (!handsClash(st, s, e)) { end = e; found = true }
      }
      if (!found) {
        if (hobOnly !== null) end = hobOnly
        notices.push({ level: 'warn', itemId: item.id, text: hobOnly === null
          ? `You'll need more than ${rings} hob rings for "${st.label}".`
          : `"${st.label}" overlaps with another job, so you may want a hand.` })
      }
      const start = end - st.minutes, id = `${item.id}:${st.id}`
      if (st.place === 'hob') hob.push([start, end])
      if (st.handsOn > 0) busy.push([start, start + Math.min(st.handsOn, st.minutes)])
      events.push({ id, t: start, kind: 'step', title: st.label, itemId: item.id, detail: `${st.minutes} min${st.place === 'hob' ? ' on the hob' : ''}` })
      if (st.doneLabel) {
        busy.push([end, end + 1])
        const wait = need - end
        events.push({ id: `${id}:done`, t: end, kind: 'stepDone', title: st.doneLabel, itemId: item.id, startedBy: id, detail: !p && st === item.before[item.before.length - 1] && wait > 0 ? `Cover and keep warm for ${wait} min.` : undefined })
      }
      need = start
    }
  }
}
