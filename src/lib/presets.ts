import { convertTemp } from './planner'
import type { During, Item, Meal, OvenType, Stage, Step } from './types'

/*
 * Temperatures are for a conventional oven. Joint timings follow published UK guidance:
 *  - Turkey, chicken, duck, goose: Food Standards Scotland / FSA
 *      foodstandards.gov.scot -> Turkey cooking guide
 *  - Beef: Abel & Cole (240°C for 10 min, then 180°C, per 500g by doneness); core temps from Waitrose
 *  - Lamb: Waitrose / Morrisons (180°C, 25 min per 500g + 25 medium, 30 + 30 well done)
 *  - Gammon: Q Guild (190°C, 20 min per 450g + 20)
 *  - Pork: published timings vary widely; this is a middle value with a hot start for crackling
 * Safe core temperature: 70°C for 2 min or 75°C for 30 sec (FSA).
 * Trimmings are ordinary starting points, meant to be edited.
 */

export const uid = () => Math.random().toString(36).slice(2, 10)
const r5 = (n: number) => Math.ceil(n / 5 - 1e-9) * 5

interface MeatPreset {
  id: string
  name: string
  defaultKg: number
  doneness?: string[]
  defaultDoneness?: string
  baste: number
  rest: number
  carve: number
  note?: string
  during?: Omit<During, 'id'>[]
  before?: Omit<Step, 'id'>[]
  cook(kg: number, doneness?: string): { stages: Stage[]; core?: number }
}

// Starting points for oven space: a joint gets an oven to itself, a trimming gets a quarter.
const MEAT_PCT = 100
const TRIMMING_PCT = 25
// Published bands overlap at their edges; never let a heavier bird get less time.
const turkeyMin = (kg: number) =>
  r5(kg < 4.5 ? kg * 45 + 20 : kg <= 6.5 ? Math.max(222.5, kg * 40) : Math.max(260, kg * 35))

const season = (what: string): Omit<Step, 'id'> => ({ label: `Season ${what} and put it in its tin`, place: 'prep', minutes: 10, handsOn: 10, canWait: 30 })
const uncover = (what: string): Omit<During, 'id'> => ({ label: `Take the foil off the ${what} so the skin browns`, min: 30, from: 'end' })

export const MEATS: MeatPreset[] = [
  { id: 'beef', name: 'Roast beef', defaultKg: 1.5, doneness: ['Rare', 'Medium', 'Well done'], defaultDoneness: 'Medium', baste: 30, rest: 30, carve: 10,
    before: [season('the beef')], note: "Rolled joints shouldn't be served rare.",
    cook: (kg, d) => ({ stages: [{ temp: 240, minutes: 10 }, { temp: 180, minutes: r5(kg * 2 * ({ Rare: 15, Medium: 20, 'Well done': 25 }[d ?? 'Medium'] ?? 20)) }], core: { Rare: 50, Medium: 60, 'Well done': 70 }[d ?? 'Medium'] ?? 60 }) },
  { id: 'chicken', name: 'Roast chicken', defaultKg: 1.8, baste: 30, rest: 20, carve: 10, before: [season('the chicken')], during: [uncover('chicken')],
    note: 'Cover with foil until the last 30 minutes.',
    cook: kg => ({ stages: [{ temp: 180, minutes: r5(kg * 45 + 20) }], core: 75 }) },
  { id: 'turkey', name: 'Whole turkey', defaultKg: 5, baste: 45, rest: 45, carve: 15, before: [season('the turkey')], during: [uncover('turkey')],
    note: 'Must be fully thawed. Weigh it with any stuffing inside. Cover with foil until the last 30 minutes.',
    cook: kg => ({ stages: [{ temp: 180, minutes: turkeyMin(kg) }], core: 75 }) },
  { id: 'crown', name: 'Turkey crown', defaultKg: 2.5, baste: 45, rest: 30, carve: 10, before: [season('the turkey crown')], during: [uncover('turkey crown')],
    note: 'Must be fully thawed. Cover with foil until the last 30 minutes.',
    cook: kg => ({ stages: [{ temp: 180, minutes: turkeyMin(kg) }], core: 75 }) },
  { id: 'lamb', name: 'Leg of lamb', defaultKg: 2, doneness: ['Medium', 'Well done'], defaultDoneness: 'Medium', baste: 30, rest: 20, carve: 10, before: [season('the lamb')],
    cook: (kg, d) => { const n = d === 'Well done' ? 30 : 25; return { stages: [{ temp: 180, minutes: r5(kg * 2 * n + n) }], core: d === 'Well done' ? 70 : 60 } } },
  { id: 'pork', name: 'Roast pork', defaultKg: 1.8, baste: 0, rest: 25, carve: 10, note: 'Dry the skin well. No basting, so the crackling stays crisp.',
    before: [{ label: 'Dry, score and salt the pork skin', place: 'prep', minutes: 10, handsOn: 10, canWait: 60 }],
    cook: kg => ({ stages: [{ temp: 220, minutes: 30 }, { temp: 180, minutes: r5(kg * 60) }], core: 75 }) },
  { id: 'gammon', name: 'Roast gammon', defaultKg: 2, baste: 0, rest: 20, carve: 10, during: [{ label: 'Score the gammon fat and brush on the glaze', min: 30, from: 'end' }],
    cook: kg => ({ stages: [{ temp: 190, minutes: r5((kg / 0.45) * 20 + 20) }], core: 75 }) },
  { id: 'duck', name: 'Roast duck', defaultKg: 2.2, baste: 0, rest: 20, carve: 10, note: 'Prick the skin all over first.', during: [{ label: 'Carefully pour the fat out of the duck tin', min: 45, from: 'start' }],
    cook: kg => ({ stages: [{ temp: 200, minutes: r5(kg * 45) }], core: 75 }) },
  { id: 'goose', name: 'Roast goose', defaultKg: 5, baste: 0, rest: 30, carve: 15, note: 'Use a deep tin: goose gives off a lot of fat.', during: [{ label: 'Carefully pour the fat out of the goose tin', min: 60, from: 'start' }],
    cook: kg => ({ stages: [{ temp: 200, minutes: r5(kg * 35) }], core: 75 }) },
  { id: 'meat-custom', name: 'Other meat', defaultKg: 1.5, baste: 30, rest: 20, carve: 10, note: 'Check the packet for time and temperature.',
    cook: kg => ({ stages: [{ temp: 180, minutes: r5(kg * 45 + 20) }], core: 75 }) },
]

export const meatPreset = (id: string) => MEATS.find(m => m.id === id)
const withIds = <T extends object>(l: T[] | undefined) => (l ?? []).map(x => ({ ...x, id: uid() }))

export function makeMeat(id: string): Item {
  const m = meatPreset(id)!
  const c = m.cook(m.defaultKg, m.defaultDoneness)
  return {
    id: uid(), presetId: m.id, name: m.name, kind: 'meat', weightKg: m.defaultKg, doneness: m.defaultDoneness,
    basis: 'conventional', stages: c.stages, ovenPct: MEAT_PCT, coreTemp: c.core, basteEvery: m.baste, restMin: m.rest, carveMin: m.carve,
    tolerance: 10, locked: false, pinnedOven: null, maxEarly: 30, before: withIds(m.before), during: withIds(m.during), note: m.note,
  }
}

/** Recalculate times when the weight or doneness changes. */
export function reweigh(item: Item, weightKg: number, doneness = item.doneness): Item {
  const m = meatPreset(item.presetId)
  if (!m || !(weightKg > 0)) return { ...item, weightKg, doneness }
  const c = m.cook(weightKg, doneness)
  return { ...item, weightKg, doneness, coreTemp: c.core, stages: c.stages.map(s => ({ ...s, temp: convertTemp(s.temp, 'conventional', item.basis) })) }
}

export function setBasis(item: Item, basis: OvenType): Item {
  return { ...item, basis, stages: item.stages.map(s => ({ ...s, temp: convertTemp(s.temp, item.basis, basis) })) }
}

interface TrimPreset {
  id: string
  name: string
  oven?: [temp: number, minutes: number]
  tolerance?: number
  locked?: boolean
  maxEarly?: number
  inLabel?: string
  note?: string
  before?: Omit<Step, 'id'>[]
  during?: Omit<During, 'id'>[]
}

const prep = (label: string, minutes: number, canWait = 180): Omit<Step, 'id'> => ({ label, place: 'prep', minutes, handsOn: minutes, canWait })
const boil = (label: string, minutes: number, doneLabel: string, canWait = 15, handsOn = 2): Omit<Step, 'id'> => ({ label, doneLabel, place: 'hob', minutes, handsOn, canWait })

export const TRIMMINGS: TrimPreset[] = [
  { id: 'roasties', name: 'Roast potatoes', oven: [200, 70], tolerance: 20, inLabel: 'Put the roast potato tin and fat in to heat', note: 'The time includes 10 minutes to heat the fat.',
    before: [prep('Peel and cut the potatoes', 15), boil('Parboil the potatoes', 15, 'Drain the potatoes and shake to rough them up', 30)],
    during: [{ label: 'Tip the potatoes into the hot fat', min: 10, from: 'start' }, { label: 'Turn the roast potatoes', min: 40, from: 'start' }] },
  { id: 'frozen-roasties', name: 'Frozen roast potatoes', oven: [200, 40], tolerance: 10, note: 'For roast potatoes you cooked earlier and froze. Cook straight from frozen, in one layer, until piping hot all the way through. For shop-bought ones, use the time on the packet.',
    during: [{ label: 'Turn the frozen roast potatoes', min: 20, from: 'start' }] },
  { id: 'parsnips', name: 'Roast parsnips', oven: [200, 40], tolerance: 20, before: [prep('Peel and cut the parsnips', 10)], during: [{ label: 'Turn the parsnips', min: 20, from: 'start' }] },
  { id: 'roast-carrots', name: 'Roast carrots', oven: [200, 40], tolerance: 20, before: [prep('Peel and cut the carrots', 10)], during: [{ label: 'Turn the carrots', min: 20, from: 'start' }] },
  { id: 'yorkshires', name: 'Yorkshire puddings', oven: [220, 35], tolerance: 0, locked: true, maxEarly: 0, inLabel: 'Put the Yorkshire tin and fat in to heat', note: "The time includes 10 minutes to heat the fat. Don't open the door once the batter is in.",
    before: [prep('Mix the Yorkshire batter and leave to stand', 5, 240)], during: [{ label: 'Pour the batter into the hot Yorkshire tin', min: 10, from: 'start' }] },
  { id: 'frozen-yorkshires', name: 'Frozen Yorkshire puddings', oven: [200, 5], tolerance: 20, maxEarly: 5, note: 'For ready-cooked Yorkshires, shop-bought or your own. Cook straight from frozen until hot and crisp. Large ones take longer, so use the time on the packet if you have one.' },
  { id: 'stuffing', name: 'Stuffing', oven: [190, 30], before: [prep('Mix and shape the stuffing', 10)] },
  { id: 'pigs', name: 'Pigs in blankets', oven: [190, 35], before: [prep('Wrap the pigs in blankets', 10)], during: [{ label: 'Turn the pigs in blankets', min: 20, from: 'start' }] },
  { id: 'cauli', name: 'Cauliflower cheese', oven: [190, 30], before: [boil('Boil the cauliflower and make the cheese sauce', 15, 'Put the cauliflower cheese in its dish', 120, 15)] },
  { id: 'nutroast', name: 'Nut roast', oven: [180, 60], before: [prep('Mix the nut roast', 15)] },
  { id: 'carrots', name: 'Boiled carrots', before: [prep('Peel and slice the carrots', 5), boil('Boil the carrots', 15, 'Drain the carrots')] },
  { id: 'broccoli', name: 'Broccoli', before: [prep('Cut up the broccoli', 5), boil('Boil the broccoli', 10, 'Drain the broccoli', 10)] },
  { id: 'sprouts', name: 'Brussels sprouts', before: [prep('Trim the sprouts', 10), boil('Boil the sprouts', 12, 'Drain the sprouts', 10)] },
  { id: 'peas', name: 'Peas', before: [boil('Boil the peas', 8, 'Drain the peas', 10)] },
  { id: 'mash', name: 'Mashed potato', before: [prep('Peel and cut potatoes for mash', 10), boil('Boil the potatoes for mash', 25, 'Drain and mash the potatoes', 20)] },
  { id: 'redcabbage', name: 'Red cabbage', before: [prep('Shred the red cabbage', 10), boil('Simmer the red cabbage', 90, 'Take the red cabbage off the heat', 60, 5)] },
  { id: 'gravy', name: 'Gravy', before: [boil('Make the gravy', 10, 'Pour the gravy into a jug', 30, 5)] },
  { id: 'gravy-granules', name: 'Gravy from granules', note: 'Made with a kettle, so it needs no hob ring. Check the packet for how much water to use.', before: [
    { label: 'Boil the kettle for the gravy', place: 'prep', minutes: 4, handsOn: 1, canWait: 3 },
    { label: 'Pour boiling water onto the gravy granules and stir', place: 'prep', minutes: 2, handsOn: 2, canWait: 8 }] },
  { id: 'breadsauce', name: 'Bread sauce', before: [boil('Make the bread sauce', 20, 'Take the bread sauce off the heat', 30, 5)] },
  { id: 'trim-oven', name: 'Something else (oven)', oven: [180, 30] },
  { id: 'trim-hob', name: 'Something else (hob)', before: [boil('Cook on the hob', 15, 'Take it off the hob')] },
]

export function makeTrimming(id: string): Item {
  const t = TRIMMINGS.find(x => x.id === id)!
  return {
    id: uid(), presetId: t.id, name: t.name.replace(/ \((oven|hob)\)$/, ''), kind: 'trimming', basis: 'conventional',
    stages: t.oven ? [{ temp: t.oven[0], minutes: t.oven[1] }] : [], ovenPct: t.oven ? TRIMMING_PCT : 0,
    basteEvery: 0, restMin: 0, carveMin: 0, tolerance: t.tolerance ?? 10, locked: t.locked ?? false, pinnedOven: null,
    maxEarly: t.maxEarly ?? 15, before: withIds(t.before), during: withIds(t.during), inLabel: t.inLabel, note: t.note,
  }
}

export const defaultMeal = (): Meal => ({
  serveTime: '15:00', hobRings: 4,
  ovens: [
    { id: 'oven-fan', name: 'Fan oven', type: 'fan', maxTemp: 250, preheatMin: 15, enabled: true },
    { id: 'oven-conv', name: 'Conventional oven', type: 'conventional', maxTemp: 250, preheatMin: 20, enabled: true },
  ],
  items: [],
})
