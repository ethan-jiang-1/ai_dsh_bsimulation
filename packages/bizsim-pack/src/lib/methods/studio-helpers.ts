/**
 * Shared contained text clipping, Markdown table query, and scenario-matrix validation
 * helpers reused across registered simulation methods.
 */
import path from 'node:path'
import { isPlaceholderText, type DocumentTable } from '../document.ts'
import { sectionTable } from '../md.ts'
import { caseFiles, isArtifactReadError, readJsonObject } from '../read.ts'
import { asText, errorMessageOf } from '../value.ts'
import type { MethodStudioModel, NodeSimulationMethod } from './types.ts'

export const STUDIO_TEXT_CAP = 240

/** Clip any scalar value cleanly for bounded Studio projections. */
export function clipStudioText(value: unknown, max: number = STUDIO_TEXT_CAP): string {
  const s = asText(value).trim()
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

/** Return the first matching exact column index or `-1`. */
export function exactColumn(headers: readonly string[], ...names: string[]): number {
  for (const name of names) {
    const index = headers.indexOf(name)
    if (index >= 0) return index
  }
  return -1
}

/** Check whether a non-applicable / no-alternative disclosure is a placeholder. */
export function isPlaceholderReason(value: unknown): boolean {
  const trimmed = asText(value).trim()
  if (isPlaceholderText(trimmed) || /\b(?:tbd|todo)\b/i.test(trimmed)) return true
  return /^(?:none|无|暂无)$/i.test(trimmed.replace(/[.!。！]+$/g, '').trim())
}

/** Record an error message into `errors` once while preserving insertion order. */
export function appendUniqueStudioError(errors: string[], message: string): void {
  if (!errors.includes(message)) errors.push(message)
}

/** Return an empty method-scoped Studio model placeholder. */
export function emptyStudioModel(method: string): MethodStudioModel {
  return { method, derived: [], numericBasis: {} }
}

/** Contained JSON read for Studio projectors: returns null when absent/invalid and records read errors once. */
export function readStudioJsonSafe(
  runDir: string,
  rel: string,
  errors: string[],
): Record<string, unknown> | null {
  const res = readJsonObject(runDir, rel)
  if (res.status === 'absent') return null
  if (!res.ok) {
    appendUniqueStudioError(errors, `${rel}: ${res.error.message}`)
    return null
  }
  return res.value
}

/** Shared builder wrapping safe JSON read, error containment, and default text normalizer. */
export function createStudioModelProjector(
  methodId: string,
  artifactRel: string,
  project: (args: {
    readonly runDir: string
    readonly doc: Record<string, unknown>
    readonly numericBasis: Readonly<Record<string, number>>
    readonly unitMap: Readonly<Record<string, string>>
    readonly errors: string[]
    readonly normalize: (value: unknown) => string
  }) => MethodStudioModel,
): NodeSimulationMethod['buildStudioModel'] {
  return (runDir, numericBasis, unitMap, errors, options = {}) => {
    const normalize = options.normalizeText ?? ((v: unknown): string => asText(v).replace(/\s+/g, ' ').trim())
    const doc = readStudioJsonSafe(runDir, artifactRel, errors)
    if (!doc) return emptyStudioModel(methodId)
    try {
      return project({ runDir, doc, numericBasis, unitMap, errors, normalize })
    } catch (error) {
      appendUniqueStudioError(errors, `${artifactRel}: ${errorMessageOf(error)}`)
      return emptyStudioModel(methodId)
    }
  }
}

/** Contained read of one Markdown section table, recording read errors without throwing. */
export function readSectionTableSafe(
  runDir: string,
  rel: string,
  heading: string,
  errors: string[],
): DocumentTable | null {
  const files = caseFiles(runDir)
  const full = path.join(runDir, rel)
  try {
    if (!files.exists(full)) return null
    return sectionTable(files.read(full), heading)
  } catch (error) {
    if (!isArtifactReadError(error)) throw error
    appendUniqueStudioError(errors, `${rel}: ${errorMessageOf(error)}`)
    return null
  }
}

/**
 * Validate `scenarios/SCENARIOS.md` `## Scenario Matrix` structure, returning the
 * normalized lowercase scenario names present in the table.
 */
export function checkScenarioMatrix(text: string, errors: string[]): Set<string> {
  const seenNames = new Set<string>()
  const matrix = sectionTable(text, 'Scenario Matrix')
  if (!matrix) {
    errors.push('missing ## Scenario Matrix table')
    return seenNames
  }
  const scenarioCol = exactColumn(matrix.headers, 'scenario')
  const triggerCol = exactColumn(matrix.headers, 'trigger')
  const ownerCol = exactColumn(matrix.headers, 'human_owner')
  const reasonCol = exactColumn(matrix.headers, 'no_alternative_reason')
  if (scenarioCol < 0 || triggerCol < 0 || ownerCol < 0) {
    errors.push('Scenario Matrix needs scenario, trigger, and human_owner columns')
    return seenNames
  }
  const rows = matrix.data.filter(row => row.some(cell => cell !== ''))
  const names = rows.map(row => (row[scenarioCol] ?? '').replace(/\*/g, '').trim().toLowerCase())
  names.forEach((name, index) => {
    if (!name) {
      errors.push(`Scenario Matrix row ${index + 1} has no scenario name`)
      return
    }
    if (seenNames.has(name)) errors.push(`Scenario Matrix has duplicate scenario row: ${name}`)
    else seenNames.add(name)
  })
  if (!seenNames.has('base')) errors.push('Scenario Matrix has no base row')
  if (seenNames.size === 1 && seenNames.has('base')) {
    if (reasonCol < 0) errors.push('base-only Scenario Matrix needs a no_alternative_reason column')
    else {
      const baseRow = rows.find((_, index) => names[index] === 'base')
      const reason = (baseRow?.[reasonCol] ?? '').trim()
      if (!reason || isPlaceholderReason(reason)) {
        errors.push('base-only Scenario Matrix needs a non-placeholder no_alternative_reason value')
      }
    }
  }
  rows.forEach((row, index) => {
    const name = names[index] || `row ${index + 1}`
    if (!row[triggerCol] || isPlaceholderText(row[triggerCol])) errors.push(`scenario ${name} has no trigger`)
    if (!row[ownerCol] || isPlaceholderText(row[ownerCol])) errors.push(`scenario ${name} has no human_owner`)
  })
  return seenNames
}
