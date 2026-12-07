import type { ReactNode, ButtonHTMLAttributes } from 'react'
import { useEffect, useRef } from 'react'
import { X, type LucideIcon } from 'lucide-react'
type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: LucideIcon
  label: string
  active?: boolean
  size?: number
}
export function IconButton({
  icon: Icon,
  label,
  active,
  size = 17,
  className = '',
  ...props
}: Props) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      className={'icon-btn ' + (active ? 'active ' : '') + className}
      {...props}
    >
      <Icon size={size} strokeWidth={1.65} />
    </button>
  )
}
export function Modal({
  title,
  close,
  children,
}: {
  title: string
  close: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    ref.current?.showModal()
  }, [])
  return (
    <dialog
      ref={ref}
      onCancel={(e) => {
        e.preventDefault()
        close()
      }}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <section>
        <header>
          <h2>{title}</h2>
          <IconButton icon={X} label="Закрыть" onClick={close} />
        </header>
        {children}
      </section>
    </dialog>
  )
}
