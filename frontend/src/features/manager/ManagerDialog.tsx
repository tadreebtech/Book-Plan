import { useEffect, useRef } from 'react'
import type { ReactNode } from 'react'
import './manager-dialog.css'

interface DialogProps {
  title: string
  busy: boolean
  close: () => void
  children: ReactNode
}

export default function ManagerDialog({ title, busy, close, children }: DialogProps) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const element = dialog.current!
    element.showModal()
    return () => element.close()
  }, [])

  return (
    <dialog
      ref={dialog}
      aria-labelledby="manager-dialog-title"
      className="manager-dialog"
      onCancel={(event) => {
        event.preventDefault()
        if (!busy) close()
      }}
    >
      <p className="eyebrow">Московское время</p>
      <h2 id="manager-dialog-title">{title}</h2>
      {children}
    </dialog>
  )
}
