import type { CSSProperties } from 'react'
import type { ReliabilitySummary, Translator } from './types.ts'

export const TOKENS: Readonly<{
  text: CSSProperties
  muted: CSSProperties
  border: CSSProperties
  accent: CSSProperties
  error: CSSProperties
  card: CSSProperties
  button: CSSProperties
}> = {
  text: { color: 'var(--dsw-alias-label-primary)' },
  muted: { opacity: 0.65 },
  border: { border: '0.5px solid var(--dsw-alias-border-l2)' },
  accent: { color: 'var(--dsw-alias-link)' },
  error: { color: 'var(--dsw-alias-state-error-primary)' },
  card: {
    border: '0.5px solid var(--dsw-alias-border-l2)',
    borderRadius: 'var(--dsw-radius-md)',
    padding: '10px 12px',
    marginBottom: 10,
    background: 'var(--dsw-alias-bg-module-platform)',
  },
  button: {
    fontSize: 12,
    fontFamily: 'inherit',
    cursor: 'pointer',
    color: 'var(--dsw-alias-link)',
    background: 'transparent',
    border: '0.5px solid var(--dsw-alias-border-l2)',
    borderRadius: 'var(--dsw-radius-sm)',
    padding: '2px 8px',
  },
}

export function text(value: unknown, fallback: string): string {
  if (value === null || value === undefined || value === '') return fallback
  if (typeof value === 'string') return value
  if (typeof value === 'number' || typeof value === 'boolean') return String(value)
  return fallback
}

export function tr(t: Translator | undefined | null, key: string, fallback?: string): string {
  const value = t ? t(key) : null
  return value && value !== key ? value : text(fallback, key)
}

export function fill(template: string, params?: Readonly<Record<string, string | number>> | null): string {
  let out = template
  for (const [key, val] of Object.entries(params ?? {})) {
    out = out.split(`{${key}}`).join(String(val))
  }
  return out
}

export function trParams(
  t: Translator | undefined | null,
  key: string,
  params?: Readonly<Record<string, string | number>> | null,
  fallback?: string,
): string {
  return fill(tr(t, key, fallback), params)
}

export function reliabilityText(t: Translator | undefined | null, reliability?: ReliabilitySummary | null): string {
  if (!reliability) return tr(t, 'process.reliabilityUnknown')
  const parts: string[] = []
  const evidence = reliability.evidence ?? {}
  if (evidence.state === 'ok' || evidence.state === 'gaps') {
    parts.push(trParams(t, 'process.reliabilityEvidence', {
      usable: (evidence.usable ?? 0) + (evidence.conditional ?? 0),
      total: evidence.total ?? 0,
    }))
  } else {
    parts.push(tr(t, 'process.reliabilityUnknown'))
  }
  const panel = reliability.panel ?? {}
  if (panel.state === 'na') parts.push(tr(t, 'process.reliabilityNa'))
  else if (panel.state === 'ok') parts.push(trParams(t, 'process.reliabilityPanel', { seats: panel.seats ?? 0 }))
  else parts.push(tr(t, 'process.reliabilityMissing'))
  const validation = reliability.validation ?? {}
  if (validation.state === 'na') {
    if (panel.state !== 'na') parts.push(tr(t, 'process.reliabilityNa'))
  } else if (validation.state && validation.state !== 'missing') {
    parts.push(trParams(t, 'process.reliabilityValidation', {
      verdict: tr(t, `process.verdict.${validation.state}`, validation.state),
    }))
  } else {
    parts.push(tr(t, 'process.reliabilityMissing'))
  }
  return parts.join(' · ')
}

export interface KeyedMessage {
  key?: string | undefined
  params?: Readonly<Record<string, string | number>> | undefined
}

export function summaryText(t: Translator | undefined | null, summary?: KeyedMessage | null): string {
  if (!summary || !summary.key) return ''
  return trParams(t, `process.summary.${summary.key}`, summary.params ?? {}, summary.key)
}

export function exceptionText(t: Translator | undefined | null, exception?: KeyedMessage | null): string {
  if (!exception || !exception.key) return ''
  return trParams(t, `process.exception.${exception.key}`, exception.params ?? {}, exception.key)
}

export function verdictLabel(t: Translator | undefined | null, verdict?: string | null): string {
  if (!verdict) return '—'
  if (verdict === 'support' || verdict === 'strong_support') return tr(t, 'verdict.support')
  if (verdict === 'conditional') return tr(t, 'verdict.conditional')
  if (verdict === 'oppose' || verdict === 'strong_oppose') return tr(t, 'verdict.oppose')
  return tr(t, 'verdict.other')
}

export function reversibilityLabel(t: Translator | undefined | null, value?: string | null): string {
  if (!value) return '—'
  return tr(t, `reversibility.${value}`, value)
}
