import { useLayoutEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import './manager-dialog.css'

interface DialogProps {
  title: string
  busy: boolean
  close: () => void
  children: ReactNode
  className?: string
  /** Заменяет пометку о времени над заголовком. */
  header?: ReactNode
  /** Для диалогов, которые сначала читают: фокус на заголовке, а не на первом поле. */
  focusTitle?: boolean
  /** Крестик, остающийся на виду при прокрутке. */
  closeButton?: boolean
}

export default function ManagerDialog({
  title,
  busy,
  close,
  children,
  className,
  header,
  focusTitle,
  closeButton,
}: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  useLayoutEffect(() => {
    const element = dialog.current!
    const opener = document.activeElement
    element.showModal()
    // В форме начинаем с первого поля, при подтверждении — с безопасного действия.
    element
      .querySelector<HTMLElement>(
        'input:not([disabled]), select:not([disabled]), button:not([disabled])',
      )
      ?.focus()
    return () => {
      element.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  // Новый заголовок означает новый шаг диалога: читать его начинают сверху.
  useLayoutEffect(() => {
    if (!focusTitle) return
    heading.current!.focus({ preventScroll: true })
    dialog.current!.scrollTop = 0
  }, [focusTitle, title])

  return (
    <dialog
      ref={dialog}
      aria-labelledby="manager-dialog-title"
      className={className ? 'manager-dialog ' + className : 'manager-dialog'}
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
    >
      {closeButton && (
        <div className="manager-dialog__close">
          <button type="button" aria-label="Закрыть" disabled={busy} onClick={close}>
            <span aria-hidden="true">×</span>
          </button>
        </div>
      )}
      {header ?? <p className="eyebrow">Московское время</p>}
      <h2 id="manager-dialog-title" ref={heading} tabIndex={focusTitle ? -1 : undefined}>
        {title}
      </h2>
      {children}
    </dialog>
  )
}
