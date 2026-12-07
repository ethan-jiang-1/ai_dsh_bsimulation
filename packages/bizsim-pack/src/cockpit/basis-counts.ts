import { isRecord } from '../lib/value.ts'

/** Status breakdown of items read from `basis/basis.json`. */
export interface BasisStatusCounts {
  readonly total: number
  readonly usable: number
  readonly conditional: number
  readonly missing: number
  readonly conflicting: number
}

/** Count a Basis item list by status; null when the list is not an array. */
export function basisCounts(items: unknown): BasisStatusCounts | null {
  if (!Array.isArray(items)) return null
  const count = (status: string): number => items.filter(item => isRecord(item) && item.status === status).length
  return {
    total: items.length,
    usable: count('usable'),
    conditional: count('conditional'),
    missing: count('missing'),
    conflicting: count('conflicting'),
  }
}
