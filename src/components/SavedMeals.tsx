import { useRef, useState } from 'react'
import { useStored } from '../lib/device'
import { fromFile, saveFile, type SavedMeal } from '../lib/files'
import { uid } from '../lib/presets'
import type { Meal } from '../lib/types'

export function SavedMeals({ meal, setMeal }: { meal: Meal; setMeal: (m: Meal) => void }) {
  const [saved, setSaved] = useStored<SavedMeal[]>('roast.saved.v1', () => [])
  const [name, setName] = useState('')
  const [status, setStatus] = useState('')
  const picker = useRef<HTMLInputElement>(null)
  const replaceOk = () => !meal.items.length || confirm("Replace the meal you're editing? Save it first if you want to keep it.")

  const save = () => {
    const n = name.trim() || 'My roast'
    const old = saved.find(s => s.name.toLowerCase() === n.toLowerCase())
    if (old && !confirm(`Replace your saved meal "${old.name}"?`)) return
    setSaved([{ id: old?.id ?? uid(), name: n, savedAt: new Date().toISOString(), meal }, ...saved.filter(s => s !== old)])
    setName(n)
    setStatus(`Saved "${n}".`)
  }
  const load = (n: string, m: Meal) => {
    if (!replaceOk()) return
    setMeal(m)
    setName(n)
    setStatus(`Opened "${n}".`)
    window.scrollTo(0, 0)
  }
  const importFile = async (file: File) => {
    try {
      if (file.size > 1_000_000) throw new Error("That file is too big to be a Roast Timer meal file.")
      const r = fromFile(await file.text())
      load(r.name, r.meal)
    } catch (e) { setStatus((e as Error).message) }
  }

  return (
    <section>
      <h2>Saved meals</h2>
      {meal.items.length > 0 && (
        <form className="save" onSubmit={e => { e.preventDefault(); save() }}>
          <input aria-label="Name for this meal" placeholder="Name, e.g. Sunday beef" maxLength={60} value={name} onChange={e => setName(e.target.value)} />
          <button>Save meal</button>
        </form>
      )}
      {saved.length > 0 && (
        <ul className="list saved">
          {saved.map(s => (
            <li key={s.id}>
              <button onClick={() => load(s.name, s.meal)}><b>{s.name}</b><small>{s.meal.items.length} items, saved {new Date(s.savedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</small></button>
              <button className="del" aria-label={`Delete ${s.name}`} onClick={() => confirm(`Delete "${s.name}"?`) && setSaved(saved.filter(x => x.id !== s.id))}>Delete</button>
            </li>
          ))}
        </ul>
      )}
      <div className="tools flush">
        <button className="small" disabled={!meal.items.length} onClick={() => saveFile(name.trim() || 'My roast', meal)}>Save to a file</button>
        <button className="small" onClick={() => picker.current!.click()}>Import a file</button>
      </div>
      <input ref={picker} type="file" accept=".json,application/json" hidden onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) importFile(f) }} />
      <p className="muted" role="status">{status || 'Save to a file to back up a meal or move it to another device.'}</p>
    </section>
  )
}
