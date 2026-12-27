import path from 'node:path'
import { isRecord } from '../lib/value.ts'
import { readJsonObject } from '../lib/read.ts'
import { insidePath } from '../lib/paths.ts'

const ANSWERS_FILE = 'human/ANSWERS.json'

export interface OperatorAnswerEntry {
  readonly id: string
  readonly selected: string[]
  readonly custom?: string | undefined
}

export interface OperatorAnswerBatch {
  readonly answers: OperatorAnswerEntry[]
}

/**
 * Read one complete operator answer batch for the given questions.
 *
 * Returns null on any missing, malformed, incomplete, or ambiguous input. The
 * caller must delegate to the next answerer; this function never guesses.
 */
export function validateOperatorAnswerBatch(data: unknown, questions: unknown): OperatorAnswerBatch | null {
  if (!isRecord(data) || !Array.isArray(questions) || questions.length === 0) return null
  if (data.schema !== 1 || data.operatorSupplied !== true || !isRecord(data.answers)) return null

  const questionItems: unknown[] = questions
  const answers: OperatorAnswerEntry[] = []
  for (const question of questionItems) {
    if (!isRecord(question) || typeof question.id !== 'string' || question.id.length === 0) return null
    if (!Object.hasOwn(data.answers, question.id)) return null
    const entry = data.answers[question.id]
    if (!isRecord(entry)) return null
    const selected: string[] = []
    if (entry.selected !== undefined) {
      if (!Array.isArray(entry.selected)) return null
      for (const item of entry.selected as unknown[]) {
        if (typeof item !== 'string') return null
        selected.push(item)
      }
    }
    if (new Set(selected).size !== selected.length) return null
    const custom = typeof entry.custom === 'string' && entry.custom.trim() !== '' ? entry.custom : undefined
    if (selected.length === 0 && custom === undefined) return null
    if (selected.length > 0) {
      if (!Array.isArray(question.options)) return null
      const labels = new Set<string>()
      for (const opt of question.options as unknown[]) {
        if (!isRecord(opt) || typeof opt.label !== 'string') return null
        labels.add(opt.label)
      }
      if (selected.some(label => !labels.has(label))) return null
      if (question.multiSelect !== true && selected.length !== 1) return null
    }
    answers.push({
      id: question.id,
      selected,
      ...(custom !== undefined ? { custom } : {}),
    })
  }
  return { answers }
}

export function readOperatorAnswerBatch(runDir: unknown, questions: unknown): OperatorAnswerBatch | null {
  if (typeof runDir !== 'string' || !Array.isArray(questions) || questions.length === 0) return null
  const res = readJsonObject(runDir, ANSWERS_FILE)
  if (!res.ok) return null
  return validateOperatorAnswerBatch(res.value, questions)
}

/** Read the phase from the run state; null when absent or invalid. */
function readRunPhase(runDir: unknown): string | null {
  if (typeof runDir !== 'string') return null
  const res = readJsonObject(runDir, 'state.json')
  if (!res.ok) return null
  return typeof res.value.phase === 'string' ? res.value.phase : null
}

/**
 * Headless H0-only answer batch. H1/H2 stay human-owned; a run at any later
 * phase delegates even when an answer file exists.
 */
export function readHeadlessAnswerBatch(
  runDir: unknown,
  questions: unknown,
  hostAnswerFile?: string,
): OperatorAnswerBatch | null {
  if (typeof runDir !== 'string') return null
  const phase = readRunPhase(runDir)
  if (!phase || !['intake', 'framed'].includes(phase)) return null
  if (hostAnswerFile !== undefined) {
    if (!path.isAbsolute(hostAnswerFile) || insidePath(runDir, hostAnswerFile)) return null
    const dir = path.dirname(hostAnswerFile)
    const res = readJsonObject(dir, path.basename(hostAnswerFile))
    if (!res.ok) return null
    return validateOperatorAnswerBatch(res.value, questions)
  }
  return readOperatorAnswerBatch(runDir, questions)
}
