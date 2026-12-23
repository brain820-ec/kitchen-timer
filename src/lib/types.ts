export type OvenType = 'fan' | 'conventional'

export interface Oven {
  id: string
  name: string
  type: OvenType
  maxTemp: number
  preheatMin: number
  enabled: boolean
}

/** A period in the oven at one temperature. */
export interface Stage { temp: number; minutes: number }

/** Work done before an item goes in the oven, or, for hob items, before serving. */
export interface Step {
  id: string
  label: string
  /** Shown when the time is up, e.g. "Drain the carrots". */
  doneLabel?: string
  place: 'prep' | 'hob'
  minutes: number
  /** Minutes at the start that need your full attention. */
  handsOn: number
  /** How many minutes ahead of when it's needed this may finish. */
  canWait: number
}

/** Something to do while the item is in the oven. */
export interface During { id: string; label: string; min: number; from: 'start' | 'end' }

export interface Item {
  id: string
  presetId: string
  name: string
  kind: 'meat' | 'trimming'
  weightKg?: number
  doneness?: string
  /** The oven type the temperatures below are written for. */
  basis: OvenType
  stages: Stage[]
  ovenPct: number
  basteEvery: number
  restMin: number
  carveMin: number
  /** How far (°C) the planner may move the temperature. */
  tolerance: number
  locked: boolean
  pinnedOven: string | null
  /** Minutes the item may finish ahead of time. */
  maxEarly: number
  before: Step[]
  during: During[]
  inLabel?: string
  coreTemp?: number
  note?: string
}

export interface Meal {
  serveTime: string // HH:MM
  hobRings: number
  ovens: Oven[]
  items: Item[]
}

export interface PlacedStage { start: number; end: number; temp: number; baseTemp: number; baseMinutes: number }

/** Times are minutes relative to serving: -60 is an hour before. */
export interface Placement {
  itemId: string
  name: string
  ovenId: string
  pct: number
  early: number
  stages: PlacedStage[]
}

export type EventKind = 'out' | 'temp' | 'in' | 'during' | 'step' | 'stepDone' | 'carve' | 'off' | 'serve'

export interface PlanEvent {
  id: string
  t: number
  kind: EventKind
  title: string
  detail?: string
  warn?: string
  itemId?: string
  itemName?: string
  ovenId?: string
  /** If that event is already done, this one is under way and must not be delayed with the rest. */
  startedBy?: string
}

export interface Notice {
  level: 'error' | 'warn' | 'adjust'
  text: string
  itemId?: string
}

export interface Plan {
  placements: Placement[]
  events: PlanEvent[]
  notices: Notice[]
  serveT: number
  /** Resting time per item, used when an item needs longer. */
  rests: Record<string, number>
}

export interface Session {
  plan: Plan
  ovens: Oven[]
  serveAt: number // epoch ms of t = 0
  done: string[]
}
