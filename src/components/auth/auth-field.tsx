'use client'

import { useState } from "react"
import { Eye, EyeOff, type LucideIcon } from "lucide-react"

type Props = Omit<React.ComponentProps<"input">, "onChange" | "value"> & {
  id: string
  label: string
  icon: LucideIcon
  value: string
  onValue: (v: string) => void
  /** Shown in red under the field */
  error?: string
  /** Red border only: the words are somewhere else */
  bad?: boolean
  /** At the right end of the field */
  end?: React.ReactNode
}

/** One big, easy to hit field: the name of it inside at the top, what is typed below it */
export function AuthField({ id, label, icon: Icon, value, onValue, error, bad, end, className, ...input }: Props) {
  const wrong = !!error || bad
  return (
    <div className={className}>
      <div data-wrong={wrong || undefined} className="auth-field relative flex h-14 items-center rounded-2xl border bg-white">
        <Icon className="auth-field-icon pointer-events-none absolute left-3.5 h-5 w-5" strokeWidth={1.9} aria-hidden="true" />
        <label htmlFor={id} className="pointer-events-none absolute left-11 top-2 text-[12px] font-medium leading-4 text-gray-500">{label}</label>
        <input
          {...input}
          id={id}
          value={value}
          onChange={e => onValue(e.target.value)}
          aria-invalid={wrong || undefined}
          aria-describedby={error ? `${id}-error` : input["aria-describedby"]}
          className={`auth-input h-full w-full min-w-0 rounded-2xl bg-transparent pb-1.5 pl-11 pt-6 text-[16px] leading-6 text-gray-900 outline-none placeholder:text-gray-400 disabled:text-gray-500 ${end ? "pr-11" : "pr-2.5"}`}
        />
        {end && <div className="absolute inset-y-0 right-1 grid w-11 place-items-center">{end}</div>}
      </div>
      {error && <p id={`${id}-error`} role="alert" className="auth-note px-1 pt-1.5 text-[13px] font-medium leading-[18px] text-red-600">{error}</p>}
    </div>
  )
}

/** A password with a button to look at it. onSecret tells whether something hidden is being typed. */
export function PasswordField({ onSecret, ...props }: Omit<Props, "end" | "type"> & { onSecret?: (hidden: boolean) => void }) {
  const [shown, setShown] = useState(false)
  const [inside, setInside] = useState(false)
  const tell = (isInside: boolean, isShown: boolean) => { setInside(isInside); setShown(isShown); onSecret?.(isInside && !isShown) }
  return (
    <AuthField
      {...props}
      type={shown ? "text" : "password"}
      autoCapitalize="none"
      autoCorrect="off"
      spellCheck={false}
      onFocus={() => tell(true, shown)}
      onBlur={() => tell(false, shown)}
      end={
        <button
          type="button"
          onPointerDown={e => e.preventDefault() /* the keyboard stays open */}
          onClick={() => tell(inside, !shown)}
          aria-label={shown ? "Hide password" : "Show password"}
          aria-pressed={shown}
          className="grid h-11 w-11 cursor-pointer place-items-center rounded-full text-gray-500 outline-none transition-colors hover:text-gray-900 focus-visible:ring-2 focus-visible:ring-violet-500"
        >
          {shown ? <EyeOff className="h-5 w-5" strokeWidth={1.9} /> : <Eye className="h-5 w-5" strokeWidth={1.9} />}
        </button>
      }
    />
  )
}
