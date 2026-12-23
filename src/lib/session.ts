import { placementsValid, sortEvents } from './planner'
import type { Placement, PlanEvent, Session } from './types'

export const nowT = (s: Session, now = Date.now()) => (now - s.serveAt) / 60000

/** The next occurrence of an HH:MM clock time. */
export function nextTime(hhmm: string, now = Date.now()) {
  const [h, m] = hhmm.split(':').map(Number)
  const d = new Date(now)
  d.setHours(h, m, 0, 0)
  if (d.getTime() <= now) d.setDate(d.getDate() + 1)
  return d.getTime()
}

export const pending = (s: Session) => s.plan.events.filter(e => !s.done.includes(e.id))

const shiftPlacement = (p: Placement, n: number): Placement =>
  ({ ...p, stages: p.stages.map(x => ({ ...x, start: x.start + n, end: x.end + n })) })
const extendPlacement = (p: Placement, n: number): Placement =>
  ({ ...p, stages: p.stages.map((x, i) => (i === p.stages.length - 1 ? { ...x, end: x.end + n } : x)) })

/** Delay everything that hasn't started. Food already cooking keeps its own time, except `target`. */
export function pushBack(s: Session, minutes: number, target?: PlanEvent): Session {
  const done = new Set(s.done)
  const events = s.plan.events.map(e => {
    if (done.has(e.id)) return e
    const underWay = e.startedBy && done.has(e.startedBy) && e.id !== target?.id
    return underWay ? e : { ...e, t: e.t + minutes }
  })
  const placements = s.plan.placements.map(p =>
    target?.kind === 'out' && target.itemId === p.itemId ? extendPlacement(p, minutes)
      : done.has(`${p.itemId}:in`) ? p : shiftPlacement(p, minutes))
  return { ...s, plan: { ...s.plan, events: sortEvents(events), placements, serveT: s.plan.serveT + minutes } }
}

/** Take the extra cooking time out of the resting time, so dinner stays on time.
 *  Returns null if the rest is too short or the oven is needed. */
export function takeFromRest(s: Session, target: PlanEvent, minutes: number): Session | null {
  const id = target.itemId
  if (target.kind !== 'out' || !id) return null
  const rest = s.plan.rests[id] ?? 0
  if (rest - minutes < Math.max(10, rest / 2)) return null
  const done = new Set(s.done)
  const end = target.t + minutes
  // Don't run into an oven change, or into food that needs the oven next.
  if (s.plan.events.some(e => !done.has(e.id) && e.kind === 'temp' && e.ovenId === target.ovenId && e.t < end && e.t >= target.t - 1)) return null
  const live = s.plan.placements.filter(p => !done.has(`${p.itemId}:out`))
  const next = live.map(p => (p.itemId === id ? extendPlacement(p, minutes) : p))
  if (!placementsValid(next)) return null
  const events = s.plan.events.map(e => {
    if (e.id === target.id) return { ...e, t: end, detail: e.detail?.replace(/rest for \d+ min/, `rest for ${Math.round(rest - minutes)} min`) }
    if (!done.has(e.id) && e.kind === 'off' && e.ovenId === target.ovenId && e.t >= target.t - 1 && e.t < end) return { ...e, t: end }
    return e
  })
  return {
    ...s,
    plan: {
      ...s.plan, events: sortEvents(events), rests: { ...s.plan.rests, [id]: rest - minutes },
      placements: s.plan.placements.map(p => (p.itemId === id ? extendPlacement(p, minutes) : p)),
    },
  }
}

/** Extra minutes counted from now if the step is overdue, otherwise from its due time. */
export const delayFor = (s: Session, e: PlanEvent, extra: number, now = Date.now()) =>
  Math.ceil(Math.max(nowT(s, now), e.t) - e.t + extra)

