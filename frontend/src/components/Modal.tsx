import { useEffect, useId, useRef, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'

/** Shared dialog: keyboard focus stays inside and returns to its trigger on close. */
export default function Modal({ title, children, onClose, busy = false }: {
  title: ReactNode; children: ReactNode; onClose: () => void; busy?: boolean
}) {
  const titleId = useId()
  const panel = useRef<HTMLDivElement>(null)
  const close = useRef(onClose)
  const pending = useRef(busy)
  close.current = onClose
  pending.current = busy

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const focusable = () => Array.from(panel.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea:not(:disabled), a[href], [tabindex="0"]'
    ) || []).filter(el => el.getClientRects().length > 0)
    const firstInput = panel.current?.querySelector<HTMLElement>('input, select, textarea')
    ;(firstInput || panel.current)?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        if (!pending.current) close.current()
      }
      if (event.key !== 'Tab') return
      const elements = focusable()
      const first = elements[0]
      const last = elements[elements.length - 1]
      if (!first) { event.preventDefault(); panel.current?.focus(); return }
      if (event.shiftKey && (document.activeElement === first || document.activeElement === panel.current)) {
        event.preventDefault(); last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault(); first.focus()
      }
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      if (previous?.isConnected) previous.focus()
    }
  }, [])

  return createPortal(
    <div className="modal-overlay" onMouseDown={event => {
      if (event.target === event.currentTarget && !busy) onClose()
    }}>
      <div ref={panel} className="modal shared-modal" role="dialog" aria-modal="true" aria-labelledby={titleId} aria-busy={busy} tabIndex={-1}>
        <div className="modal-header">
          <div><h2 id={titleId} className="modal-title">{title}</h2><p className="form-hint">Điền thông tin bên dưới. Các trường có dấu * là bắt buộc.</p></div>
          <button type="button" className="btn btn-icon btn-secondary" aria-label="Đóng hộp thoại" onClick={onClose} disabled={busy}><X size={18} /></button>
        </div>
        {children}
      </div>
    </div>, document.body
  )
}
