import { clock } from '../lib/device'
import type { Oven, Placement, Plan } from '../lib/types'

const start = (p: Placement) => p.stages[0].start
const end = (p: Placement) => p.stages[p.stages.length - 1].end

/** What is in each oven, and at what temperature, over time. */
export function Timeline({ plan, ovens, serveAt, now }: { plan: Plan; ovens: Oven[]; serveAt: number; now?: number }) {
  const used = ovens.filter(o => plan.placements.some(p => p.ovenId === o.id))
  if (!used.length) return null
  const from = Math.min(...plan.placements.map(start)), to = Math.max(plan.serveT, ...plan.placements.map(end)), span = to - from
  const x = (t: number) => `${((t - from) / span) * 100}%`
  const step = span > 240 ? 60 : 30
  const offset = new Date(serveAt).getMinutes()
  const ticks: number[] = []
  for (let t = Math.ceil((from + offset) / step) * step - offset; t < to - step / 4; t += step) ticks.push(t)

  return (
    <div className="timeline">
      <div className="timeline-in" style={{ minWidth: Math.max(320, span * 2.4) }}>
        {used.map(o => {
          const ps = plan.placements.filter(p => p.ovenId === o.id).sort((a, b) => start(a) - start(b))
          const rows: Placement[][] = []
          for (const p of ps) {
            const r = rows.find(r => end(r[r.length - 1]) <= start(p))
            if (r) r.push(p)
            else rows.push([p])
          }
          const segs: { start: number; end: number; temp: number }[] = []
          for (const s of ps.flatMap(p => p.stages).sort((a, b) => a.start - b.start)) {
            const last = segs[segs.length - 1]
            if (last && last.temp === s.temp && s.start <= last.end) last.end = Math.max(last.end, s.end)
            else segs.push({ start: s.start, end: s.end, temp: s.temp })
          }
          return (
            <div className="lane" key={o.id}>
              <h3>{o.name}</h3>
              <div className="track temps">
                {segs.map(s => <span key={s.start} style={{ left: x(s.start), width: `${((s.end - s.start) / span) * 100}%`, '--heat': `${Math.min(100, Math.max(25, (s.temp - 120) / 1.2))}%` } as React.CSSProperties}>{s.temp}°</span>)}
              </div>
              {rows.map((r, i) => (
                <div className="track" key={i}>
                  {r.map(p => <span key={p.itemId} title={`${p.name}, ${p.pct}%`} className={p.stages.some(s => s.temp !== s.baseTemp) ? 'adj' : ''} style={{ left: x(start(p)), width: `${((end(p) - start(p)) / span) * 100}%` }}>{p.name}</span>)}
                </div>
              ))}
            </div>
          )
        })}
        <div className="ticks">{ticks.map(t => <span key={t} style={{ left: x(t) }}>{clock(serveAt + t * 60000)}</span>)}</div>
        {now !== undefined && now >= from && now <= to && <div className="now-line" style={{ left: x(now) }} />}
      </div>
    </div>
  )
}
