/**
 * Shared contained text clipping and Markdown section-table query helpers for Studio/method projectors.
 */
import path from 'node:path'
import type { DocumentTable } from '../document.ts'
import { sectionTable } from '../md.ts'
import { caseFiles, isArtifactReadError } from '../read.ts'
import { asText, errorMessageOf } from '../value.ts'

export const STUDIO_TEXT_CAP = 240

/** Clip any scalar value cleanly for bounded Studio projections. */
export function clipStudioText(value: unknown, max: number = STUDIO_TEXT_CAP): string {
  const s = asText(value).trim()
  return s.length > max ? s.slice(0, max - 1) + '…' : s
}

/** Record an error message into `errors` once while preserving insertion order. */
export function appendUniqueStudioError(errors: string[], message: string): void {
  if (!errors.includes(message)) errors.push(message)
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
