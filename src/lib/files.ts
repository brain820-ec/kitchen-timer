import { defaultMeal, uid } from './presets'
import type { Item, Meal, Oven, OvenType } from './types'

export interface SavedMeal { id: string; name: string; savedAt: string; meal: Meal }

export const toFile = (name: string, meal: Meal) =>
  // 'roast-timer' was the app's first name; it stays so older files still open
  JSON.stringify({ app: 'roast-timer', version: 1, name, savedAt: new Date().toISOString(), meal }, null, 2)

type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => (v && typeof v === 'object' && !Array.isArray(v) ? (v as Raw) : {})
const list = (v: unknown, max: number) => (Array.isArray(v) ? v.slice(0, max).map(obj) : [])
const text = (v: unknown, fallback = '', max = 200) => (typeof v === 'string' ? v.slice(0, max) : fallback)
const num = (v: unknown, fallback: number, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : fallback
const int = (v: unknown, fallback: number, min: number, max: number) => Math.round(num(v, fallback, min, max))
const type = (v: unknown): OvenType => (v === 'fan' ? 'fan' : 'conventional')

/** Reads a saved meal file. Every value is checked, so an edited or damaged file can't break the planner. */
export function fromFile(source: string): { name: string; meal: Meal } {
  let file: Raw
  try { file = obj(JSON.parse(source)) } catch { throw new Error("That file couldn't be read. Choose a meal file saved from Wing It.") }
  const m = obj(file.meal)
  if (file.app !== 'roast-timer' || !Array.isArray(m.items) || !Array.isArray(m.ovens)) throw new Error("That isn't a Wing It meal file.")
  if (file.version !== 1) throw new Error("That file is from a newer version of Wing It. Reload the app and try again.")

  const used = new Set<string>()
  const id = (v: unknown) => {
    const s = text(v, '', 40)
    const fresh = s && !used.has(s) ? s : uid()
    used.add(fresh)
    return fresh
  }
  const ovens: Oven[] = list(m.ovens, 10).map(o => ({
    id: id(o.id), name: text(o.name, 'Oven'), type: type(o.type), maxTemp: int(o.maxTemp, 250, 100, 350),
    preheatMin: int(o.preheatMin, 15, 0, 60), enabled: o.enabled !== false,
  }))
  const items: Item[] = list(m.items, 40).map(i => {
    const meat = i.kind === 'meat'
    return {
      id: id(i.id), presetId: text(i.presetId), name: text(i.name, 'Item'), kind: meat ? 'meat' : 'trimming',
      weightKg: typeof i.weightKg === 'number' ? num(i.weightKg, 1, 0.2, 20) : undefined,
      doneness: text(i.doneness) || undefined, basis: type(i.basis),
      stages: list(i.stages, 3).map(s => ({ temp: int(s.temp, 180, 50, 350), minutes: int(s.minutes, 30, 1, 1440) })),
      ovenPct: int(i.ovenPct, 20, 0, 100), basteEvery: num(i.basteEvery, 0, 0, 240) < 5 ? 0 : int(i.basteEvery, 0, 5, 240),
      restMin: int(i.restMin, 0, 0, 240), carveMin: int(i.carveMin, 0, 0, 60), tolerance: int(i.tolerance, 10, 0, 30),
      locked: i.locked === true, pinnedOven: ovens.some(o => o.id === i.pinnedOven) ? (i.pinnedOven as string) : null,
      maxEarly: int(i.maxEarly, 15, 0, 90),
      before: list(i.before, 12).map(s => {
        const minutes = int(s.minutes, 5, 1, 600)
        return { id: id(s.id), label: text(s.label, 'Step'), doneLabel: text(s.doneLabel) || undefined, place: s.place === 'hob' ? 'hob' as const : 'prep' as const,
          minutes, handsOn: int(s.handsOn, 0, 0, minutes), canWait: int(s.canWait, 0, 0, 480) }
      }),
      during: list(i.during, 12).map(d => ({ id: id(d.id), label: text(d.label, 'Check it'), min: int(d.min, 20, 1, 600), from: d.from === 'end' ? 'end' as const : 'start' as const })),
      inLabel: text(i.inLabel) || undefined, coreTemp: typeof i.coreTemp === 'number' ? int(i.coreTemp, 75, 40, 100) : undefined, note: text(i.note, '', 500) || undefined,
    }
  })
  const time = text(m.serveTime)
  return {
    name: text(file.name, 'Imported meal', 60) || 'Imported meal',
    meal: { serveTime: /^([01]\d|2[0-3]):[0-5]\d$/.test(time) ? time : defaultMeal().serveTime, hobRings: int(m.hobRings, 4, 1, 10), ovens, items },
  }
}

/** Offers the phone's share sheet where it accepts the file, otherwise downloads it. */
export async function saveFile(name: string, meal: Meal) {
  const filename = `${name.replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'roast'}.json`
  const file = new File([toFile(name, meal)], filename, { type: 'application/json' })
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return } catch (e) { if ((e as Error).name === 'AbortError') return }
  }
  const a = document.createElement('a')
  a.href = URL.createObjectURL(file)
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 10000)
}
