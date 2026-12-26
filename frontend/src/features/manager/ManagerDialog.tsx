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
}

export default function ManagerDialog({
  title,
  busy,
  close,
  children,
  className,
  header,
}: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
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
      {header ?? <p className="eyebrow">Московское время</p>}
      <h2 id="manager-dialog-title">{title}</h2>
      {children}
    </dialog>
  )
}
