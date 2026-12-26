import type { ReactElement } from 'react'

export interface BizSimMarkProps {
  size?: number | undefined
  className?: string | undefined
}

export function BizSimMark(props: BizSimMarkProps): ReactElement {
  const size = props.size ?? 24
  return (
    <svg
      width={size}
      height={size}
      className={props.className || undefined}
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      focusable="false"
    >
      <circle cx={12} cy={12} r={8.5} stroke="currentColor" strokeWidth={1.6} opacity={0.9} />
      <path d="M15.6 8.4 13.2 13.2 8.4 15.6 10.8 10.8Z" fill="currentColor" />
      <circle cx={12} cy={12} r={1.1} fill="currentColor" />
    </svg>
  )
}

export function BizSimName({ name }: { name: string }): ReactElement {
  return <span style={{ fontWeight: 600, letterSpacing: '0.01em', whiteSpace: 'nowrap' }}>{name}</span>
}
