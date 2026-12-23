import type { Plan, PlanEvent } from '../lib/types'

/** Names the food above an instruction whose own wording doesn't. */
export function FoodTag({ event, plan }: { event: PlanEvent; plan: Plan }) {
  const name = event.itemName ?? plan.placements.find(p => p.itemId === event.itemId)?.name
  if (!name || event.title.toLowerCase().includes(name.toLowerCase())) return null
  return <span className="food">{name}</span>
}
