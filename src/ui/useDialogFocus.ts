import { useEffect, useRef, type RefObject } from 'react'

const FOCUSABLE = 'button:not(:disabled), a[href], input:not(:disabled), select, textarea, [tabindex]:not([tabindex="-1"])'

/** Keep keyboard navigation in the visible dialog and return to its opener on dismissal. */
export function useDialogFocus(
  ref: RefObject<HTMLElement | null>,
  visible: boolean,
  onDismiss: () => void
): void {
  const dismissRef = useRef(onDismiss)
  useEffect(() => { dismissRef.current = onDismiss }, [onDismiss])
  useEffect(() => {
    if (!visible || !ref.current) return
    const dialog = ref.current
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    const candidates = () => Array.from(dialog.querySelectorAll<HTMLElement>(FOCUSABLE))
      .filter((el) => el.tabIndex >= 0 && el.getClientRects().length > 0 && !el.closest('[inert]'))
    const initial = dialog.querySelector<HTMLElement>('[data-dialog-initial-focus]')
    const firstFocus = initial ?? candidates()[0] ?? dialog
    firstFocus.focus({ preventScroll: true })

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        event.stopPropagation()
        dismissRef.current()
      } else if (event.key === 'Tab') {
        const items = candidates()
        const first = items[0]
        const last = items[items.length - 1]
        if (!first) {
          event.preventDefault()
          dialog.focus()
        } else if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) {
          event.preventDefault()
          last.focus()
        } else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) {
          event.preventDefault()
          first.focus()
        }
      }
    }
    dialog.addEventListener('keydown', onKeyDown)
    return () => {
      dialog.removeEventListener('keydown', onKeyDown)
      const current = document.activeElement
      const shouldRestore = !current || current === document.body || dialog.contains(current)
      if (shouldRestore && opener?.isConnected && !opener.closest('[inert]')) {
        opener.focus({ preventScroll: true })
      }
    }
  }, [ref, visible])
}
