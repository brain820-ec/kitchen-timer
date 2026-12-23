import { useEffect, useRef, type ReactNode } from 'react'

export function Sheet({ title, onClose, children, footer }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const d = ref.current!
    if (!d.open) d.showModal()
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = '' }
  }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onCancel={e => { e.preventDefault(); onClose() }}>
      <header><h2>{title}</h2><button className="text" onClick={onClose}>Done</button></header>
      <div className="sheet-body">{children}{footer}</div>
    </dialog>
  )
}
