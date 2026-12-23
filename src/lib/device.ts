import { useEffect, useState } from 'react'

export function useStored<T>(key: string, initial: () => T) {
  const [value, set] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      return raw ? (JSON.parse(raw) as T) : initial()
    } catch { return initial() }
  })
  useEffect(() => {
    try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage full or blocked */ }
  }, [key, value])
  return [value, set] as const
}

export function useNow(ms = 500) {
  const [now, set] = useState(Date.now)
  useEffect(() => {
    const id = setInterval(() => set(Date.now()), ms)
    return () => clearInterval(id)
  }, [ms])
  return now
}

let ctx: AudioContext | undefined
/** Must be called from a tap: browsers block sound until then. */
export async function enableSound() {
  // Lets the alarm play on an iPhone whose silent switch is on, where supported.
  const nav = navigator as Navigator & { audioSession?: { type: string } }
  if (nav.audioSession) nav.audioSession.type = 'playback'
  ctx ??= new AudioContext()
  if (ctx.state !== 'running') await ctx.resume().catch(() => {})
}
export const soundReady = () => ctx?.state === 'running'

export function chime() {
  navigator.vibrate?.([250, 120, 250])
  if (!ctx || ctx.state !== 'running') return
  ;[880, 1175, 880, 1175].forEach((f, i) => {
    const o = ctx!.createOscillator(), g = ctx!.createGain(), t = ctx!.currentTime + i * 0.22
    o.frequency.value = f
    o.type = 'triangle'
    g.gain.setValueAtTime(0.0001, t)
    g.gain.exponentialRampToValueAtTime(0.8, t + 0.02)
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2)
    o.connect(g).connect(ctx!.destination)
    o.start(t)
    o.stop(t + 0.21)
  })
}

/** Keeps the screen on while mounted. Returns false if the browser won't allow it. */
export function useWakeLock() {
  const [held, setHeld] = useState(true)
  useEffect(() => {
    let lock: WakeLockSentinel | undefined, gone = false
    const get = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        lock = await navigator.wakeLock.request('screen')
        if (gone) lock.release()
        else setHeld(true)
      } catch { if (!gone) setHeld(false) }
    }
    get()
    document.addEventListener('visibilitychange', get)
    return () => {
      gone = true
      document.removeEventListener('visibilitychange', get)
      lock?.release().catch(() => {})
    }
  }, [])
  return held
}

export const clock = (ms: number) => new Date(ms).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })
export const duration = (min: number) => {
  const m = Math.round(min), h = Math.floor(m / 60)
  return h ? `${h} hr${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`
}
