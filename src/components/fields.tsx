import { useState, type ReactNode } from 'react'

/** Number box that lets you clear and retype without snapping to a value mid-edit. */
export function Num({ label, value, onChange, unit, min = 0, max = 999, step = 1 }: {
  label: string; value: number; onChange: (n: number) => void; unit?: string; min?: number; max?: number; step?: number
}) {
  const [draft, setDraft] = useState<string | null>(null)
  const ok = (n: number) => Number.isFinite(n) && n >= min && n <= max
  return (
    <label className="field">
      <span>{label}</span>
      <span className="num">
        <input type="number" inputMode="decimal" min={min} max={max} step={step} value={draft ?? value}
          onFocus={e => e.target.select()}
          onChange={e => { setDraft(e.target.value); const n = parseFloat(e.target.value); if (ok(n)) onChange(n) }}
          onBlur={() => {
            const n = parseFloat(draft ?? '')
            if (Number.isFinite(n) && !ok(n)) onChange(Math.min(max, Math.max(min, n)))
            setDraft(null)
          }} />
        {unit && <i>{unit}</i>}
      </span>
    </label>
  )
}

export function Text({ label, value, onChange }: { label: string; value: string; onChange: (s: string) => void }) {
  return <label className="field wide"><span>{label}</span><input value={value} onChange={e => onChange(e.target.value)} /></label>
}

export function Choice<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: [T, string][]; onChange: (v: T) => void
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <select value={value} onChange={e => onChange(e.target.value as T)}>
        {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
      </select>
    </label>
  )
}

export function Check({ label, checked, onChange }: { label: ReactNode; checked: boolean; onChange: (b: boolean) => void }) {
  return <label className="check"><input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} /><span>{label}</span></label>
}
