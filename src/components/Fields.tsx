import { useEffect, useId, useState } from 'react'

export function Card({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <section className="card p-4 sm:p-5">
      <h2 className="text-base font-bold tracking-tight">{title}</h2>
      {hint && <p className="mt-0.5 text-sm text-gray-500">{hint}</p>}
      <div className="mt-3 space-y-3">{children}</div>
    </section>
  )
}

interface FieldProps {
  label: string
  value: string
  onChange: (v: string) => void
  placeholder?: string
  type?: string
  multiline?: boolean
  rows?: number
}

export function Field({ label, value, onChange, placeholder, type = 'text', multiline, rows = 3 }: FieldProps) {
  const id = useId()
  return (
    <div>
      <label htmlFor={id} className="label">
        {label}
      </label>
      {multiline ? (
        <textarea id={id} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows} className="field mt-1" />
      ) : (
        <input id={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="field mt-1" />
      )}
    </div>
  )
}

interface NumberProps {
  value: number
  onChange: (n: number) => void
  label?: string
  placeholder?: string
  className?: string
  step?: string
}

/** Keeps what you typed ("1." or "") while handing a clean number to the form. */
export function NumberInput({ value, onChange, label, placeholder = '0', className = '', step = 'any' }: NumberProps) {
  const id = useId()
  const show = (n: number) => (n ? String(n) : '')
  const [text, setText] = useState(show(value))

  useEffect(() => {
    if (Number(text) !== value) setText(show(value))
    // Only re-sync when the number changes from outside.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value])

  return (
    <div className={className}>
      {label && (
        <label htmlFor={id} className="label">
          {label}
        </label>
      )}
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min="0"
        step={step}
        value={text}
        placeholder={placeholder}
        aria-label={label ? undefined : placeholder}
        onChange={(e) => {
          setText(e.target.value)
          const n = Number(e.target.value)
          onChange(Number.isFinite(n) && n >= 0 ? n : 0)
        }}
        className={`field ${label ? 'mt-1' : ''}`}
      />
    </div>
  )
}
