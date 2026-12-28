import path from 'node:path'
import { sectionBody } from './md.ts'
import { caseFiles } from './read.ts'
import { latestDecision } from './decisions.ts'
import { errorCodeOf } from './value.ts'
import { isPlaceholderText } from './document.ts'

/**
 * The exact H0 question from RUN.md, or the pending marker.
 *
 * @param runDir - the case directory
 * @param pending - the decision a caller is about to commit. The confirmation is
 *   read from the ledger, so a writer that appends `frame_run confirm` in the same
 *   transaction must pass it here or the compass renders `(H0 pending)` for a run
 *   that is about to be confirmed (BUG-768).
 */
export function readQuestion(
  runDir: string,
  pending?: { readonly type?: string | undefined; readonly option?: string | undefined } | null,
): string {
  const file = path.join(runDir, 'RUN.md')
  const files = caseFiles(runDir)
  if (!files.exists(file)) return '(H0 pending)'
  const confirmation = pending?.type === 'frame_run'
    ? { option: pending.option ?? '' }
    : latestDecision(runDir, 'frame_run', ['intake'])
  if (confirmation?.option !== 'confirm') return '(H0 pending)'
  const body = sectionBody(files.read(file), 'Decision question')
  if (!body) return '(H0 pending)'
  const text = body.replace(/\s+/g, ' ').trim()
  if (!text || /^(?:TBD in H0\.?|<[^>]*>)$/i.test(text) || isPlaceholderText(text)) return '(H0 pending)'
  return text
}

/** The decision question, or null when the run cannot answer (unreadable state). */
export function readQuestionSafe(
  runDir: string,
  pending?: { readonly type?: string | undefined; readonly option?: string | undefined } | null,
): string | null {
  try {
    return readQuestion(runDir, pending)
  } catch (error) {
    const name = error instanceof Error ? error.name : undefined
    const code = errorCodeOf(error)
    if (
      name === 'GrammarError'
      || name === 'SyntaxError'
      || code === 'ENOENT'
      || code === 'ENOTDIR'
      || code === 'EISDIR'
      || code === 'EACCES'
    ) {
      return null
    }
    throw error
  }
}
