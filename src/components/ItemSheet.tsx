import { meatPreset, reweigh, setBasis, uid } from '../lib/presets'
import { convertTemp } from '../lib/planner'
import type { During, Item, Oven, Step } from '../lib/types'
import { Check, Choice, Num, Text } from './fields'
import { Sheet } from './Sheet'

const int = Math.round

export function ItemSheet({ item, ovens, onChange, onRemove, onClose }: {
  item: Item; ovens: Oven[]; onChange: (i: Item) => void; onRemove: () => void; onClose: () => void
}) {
  const set = (p: Partial<Item>) => onChange({ ...item, ...p })
  const setStep = (id: string, p: Partial<Step>) => set({ before: item.before.map(s => (s.id === id ? { ...s, ...p } : s)) })
  const setDuring = (id: string, p: Partial<During>) => set({ during: item.during.map(d => (d.id === id ? { ...d, ...p } : d)) })
  const other = item.basis === 'fan' ? 'conventional' : 'fan'
  const inOven = item.stages.length > 0
  const doneness = meatPreset(item.presetId)?.doneness

  return (
    <Sheet title={item.name || 'Item'} onClose={onClose} footer={<button className="danger" onClick={onRemove}>Remove from meal</button>}>
      {item.note && <p className="note">{item.note}</p>}
      <div className="grid">
        <Text label="Name" value={item.name} onChange={name => set({ name })} />
        {item.kind === 'meat' && <Num label="Weight" unit="kg" step={0.1} min={0.2} max={20} value={item.weightKg ?? 1} onChange={kg => onChange(reweigh(item, kg))} />}
        {doneness && <Choice label="Cooked" value={item.doneness!} options={doneness.map(d => [d, d])} onChange={d => onChange(reweigh(item, item.weightKg!, d))} />}
      </div>
      {item.kind === 'meat' && <p className="muted">Changing these resets the cooking times, temperatures and oven space.</p>}

      {inOven && <>
        <h3>In the oven</h3>
        <div className="grid">
          <Choice label="Temperatures are for" value={item.basis} options={[['conventional', 'Conventional oven'], ['fan', 'Fan oven']]} onChange={b => onChange(setBasis(item, b))} />
          <Num label="Oven space used" unit="%" value={item.ovenPct} min={1} max={100} onChange={n => set({ ovenPct: int(n) })} />
        </div>
        <p className="muted">A fan oven is set 20°C lower than a conventional one. The planner does this for you.</p>
        {item.stages.map((s, i) => (
          <div className="grid stage" key={i}>
            <Num label={i ? 'Then at' : 'Temperature'} unit="°C" value={s.temp} min={50} max={350} onChange={temp => set({ stages: item.stages.map((x, n) => (n === i ? { ...x, temp } : x)) })} />
            <Num label="For" unit="min" value={s.minutes} min={1} max={1440} onChange={n => set({ stages: item.stages.map((x, k) => (k === i ? { ...x, minutes: int(n) } : x)) })} />
            <p className="equiv">{convertTemp(s.temp, item.basis, other)}°C in a {other} oven</p>
            {item.stages.length > 1 && <button className="text" onClick={() => set({ stages: item.stages.filter((_, n) => n !== i) })}>Remove this stage</button>}
          </div>
        ))}
        {item.stages.length < 3 && <button className="text" onClick={() => set({ stages: [...item.stages, { temp: convertTemp(200, 'conventional', item.basis), minutes: 20 }] })}>Add a temperature change</button>}
      </>}

      {item.kind === 'meat' && <>
        <h3>Baste, rest and carve</h3>
        <div className="grid">
          <Num label="Baste every (0 = never)" unit="min" value={item.basteEvery} max={240} onChange={n => set({ basteEvery: n < 5 ? 0 : int(n) })} />
          <Num label="Rest" unit="min" value={item.restMin} max={240} onChange={n => set({ restMin: int(n) })} />
          <Num label="Carve" unit="min" value={item.carveMin} max={60} onChange={n => set({ carveMin: int(n) })} />
          <Num label="Middle should reach" unit="°C" value={item.coreTemp ?? 75} min={40} max={100} onChange={coreTemp => set({ coreTemp })} />
        </div>
      </>}

      {inOven && <>
        <h3>How flexible is it?</h3>
        <Check label="Always use my exact temperature" checked={item.locked} onChange={locked => set({ locked })} />
        <div className="grid">
          {!item.locked && <Num label="May change by up to" unit="°C" value={item.tolerance} max={30} onChange={n => set({ tolerance: int(n) })} />}
          <Num label={item.kind === 'meat' ? 'May rest longer by' : 'May be ready early by'} unit="min" value={item.maxEarly} max={90} onChange={n => set({ maxEarly: int(n) })} />
          <Choice label="Oven" value={item.pinnedOven ?? ''} options={[['', 'Choose for me'], ...ovens.map(o => [o.id, o.name] as [string, string])]} onChange={v => set({ pinnedOven: v || null })} />
        </div>
      </>}

      <h3>{inOven ? 'Before it goes in' : 'Steps'}</h3>
      {item.before.map(s => (
        <fieldset key={s.id}>
          <div className="grid">
            <Text label="What to do" value={s.label} onChange={label => setStep(s.id, { label })} />
            <Choice label="Where" value={s.place} options={[['prep', 'Worktop'], ['hob', 'Hob']]} onChange={place => setStep(s.id, { place })} />
            <Num label="Takes" unit="min" value={s.minutes} min={1} max={600} onChange={n => setStep(s.id, { minutes: int(n), handsOn: s.handsOn >= s.minutes ? int(n) : Math.min(s.handsOn, int(n)) })} />
            <Num label="Hands-on for" unit="min" value={s.handsOn} max={s.minutes} onChange={n => setStep(s.id, { handsOn: int(n) })} />
            <Num label="Can be done ahead by" unit="min" value={s.canWait} max={480} onChange={n => setStep(s.id, { canWait: int(n) })} />
            <Text label="When the time's up (optional)" value={s.doneLabel ?? ''} onChange={v => setStep(s.id, { doneLabel: v || undefined })} />
          </div>
          <button className="text" onClick={() => set({ before: item.before.filter(x => x.id !== s.id) })}>Remove step</button>
        </fieldset>
      ))}
      <button className="text" onClick={() => set({ before: [...item.before, { id: uid(), label: `Prepare ${item.name}`, place: 'prep', minutes: 5, handsOn: 5, canWait: 60 }] })}>Add a step</button>

      {inOven && <>
        <h3>While it's cooking</h3>
        {item.during.map(d => (
          <fieldset key={d.id}>
            <div className="grid">
              <Text label="What to do" value={d.label} onChange={label => setDuring(d.id, { label })} />
              <Num label="When" unit="min" value={d.min} min={1} max={600} onChange={n => setDuring(d.id, { min: int(n) })} />
              <Choice label="Counted" value={d.from} options={[['start', 'after it goes in'], ['end', 'before it comes out']]} onChange={from => setDuring(d.id, { from })} />
            </div>
            <button className="text" onClick={() => set({ during: item.during.filter(x => x.id !== d.id) })}>Remove reminder</button>
          </fieldset>
        ))}
        <button className="text" onClick={() => set({ during: [...item.during, { id: uid(), label: `Turn ${item.name}`, min: 20, from: 'start' }] })}>Add a reminder</button>
      </>}
    </Sheet>
  )
}
