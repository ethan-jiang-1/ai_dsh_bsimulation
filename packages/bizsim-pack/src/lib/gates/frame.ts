import path from 'node:path'
import { gateData } from './gate-data.ts'
import { caseFiles } from '../read.ts'
import { isPlaceholderBlock, isPlaceholderText } from '../document.ts'
import { sectionBody, sectionTable } from '../md.ts'
import { latestDecision } from '../decisions.ts'
import { readQuestion } from '../run-question.ts'
import { effectiveStateSchemaVersion, readState, type RunState } from '../state-core.ts'
import { parsePosture } from '../posture.ts'
import { errorMessageOf } from '../value.ts'
import type { GateCheckResult } from './read-state.ts'

export interface FrameTableSpec {
  readonly heading: string
  readonly idPattern: RegExp
  readonly fields: readonly string[]
  readonly required: boolean
}

function placeholder(value: unknown): boolean {
  return isPlaceholderText(value)
}

/** The required prose sections a filled GOAL.md must declare. */
export const FRAME_SECTIONS = ['Objective', 'Intended outcome', 'Decision owner', 'Non-goals', 'Risk posture'] as const

/** The required/optional tables a filled GOAL.md must declare, with their id and fields. */
export const FRAME_TABLES: readonly FrameTableSpec[] = [
  { heading: 'Success measures', idPattern: /^SM-\d+$/, fields: ['measure', 'target', 'horizon', 'owner'], required: true },
  { heading: 'Fixed constraints', idPattern: /^FC-\d+$/, fields: ['constraint', 'source'], required: true },
  { heading: 'Decision preferences', idPattern: /^DP-\d+$/, fields: ['preference', 'tradeoff'], required: false },
]

/** The run-posture section required at schema >= 11. */
export const FRAME_POSTURE_SECTION = 'Run posture'

function checkTable(
  text: string,
  heading: string,
  idPattern: RegExp,
  fields: readonly string[],
  errors: string[],
  { required = true }: { readonly required?: boolean } = {},
): void {
  const table = sectionTable(text, heading)
  if (!table) {
    if (required) errors.push(`missing ## ${heading} table`)
    return
  }
  const columns: Record<string, number> = {}
  for (const name of ['id', ...fields]) {
    const idx = table.headers.indexOf(name)
    columns[name] = idx
    if (idx < 0) errors.push(`## ${heading} needs a ${name} column`)
  }
  const rows = table.data.filter(cells => cells.some(cell => cell !== ''))
  if (required && rows.length === 0) errors.push(`## ${heading} has no row`)
  const seen = new Set<string>()
  const idCol = columns.id ?? -1
  for (const row of rows) {
    const id = (idCol >= 0 ? row[idCol] : undefined) ?? '(no id)'
    if (!idPattern.test(id)) errors.push(`${heading} row "${id}" has no matching id`)
    else if (seen.has(id)) errors.push(`${heading} row ${id} is duplicated`)
    else seen.add(id)
    for (const name of fields) {
      const col = columns[name] ?? -1
      if (col >= 0 && placeholder(row[col])) {
        errors.push(`${heading} ${id} has an empty or placeholder ${name}`)
      }
    }
  }
}

/** H0 frame: one filled GOAL and a confirmed frame_run at intake. */
export function checkFrame(runDir: string): GateCheckResult {
  return gateData(() => checkFrameInner(runDir))
}

function checkFrameInner(runDir: string): GateCheckResult {
  const files = caseFiles(runDir)
  let state: RunState
  try {
    state = readState(runDir)
  } catch (error) {
    return { ok: false, errors: [`state: ${errorMessageOf(error)}`] }
  }
  if (!Number.isInteger(state.run_schema_version)) {
    const effectiveVersion = effectiveStateSchemaVersion(runDir, state)
    if (effectiveVersion !== null) {
      return {
        ok: false,
        errors: [`state.json is missing run_schema_version while RUN_RECORD.md declares v${effectiveVersion}`],
      }
    }
    // The explicit-H0-confirm boundary applies to every schema: a legacy run
    // without a confirm row stays pending and cannot advance. No migration.
    const decision = latestDecision(runDir, 'frame_run', ['intake'])
    if (decision?.option !== 'confirm') {
      return { ok: false, legacy: true, errors: ['legacy run: no frame_run confirm at intake; the question stays pending'] }
    }
    return { ok: true, errors: [], legacy: true, note: 'legacy: no run_schema_version; H0 confirm verified' }
  }
  const errors: string[] = []
  const file = path.join(runDir, 'frame/GOAL.md')
  if (!files.exists(file)) {
    errors.push('missing frame/GOAL.md')
  } else {
    const text = files.read(file)
    for (const heading of FRAME_SECTIONS) {
      const body = sectionBody(text, heading)
      if (body === null) errors.push(`frame missing ## ${heading}`)
      else if (placeholder(body) || isPlaceholderBlock(body)) errors.push(`frame ## ${heading} is empty or a placeholder`)
    }
    for (const table of FRAME_TABLES) {
      checkTable(text, table.heading, table.idPattern, table.fields, errors, { required: table.required })
    }
    if ((effectiveStateSchemaVersion(runDir, state) ?? 0) >= 11) {
      const posture = parsePosture(text)
      if (!posture.present) errors.push('missing ## Run posture table')
      else errors.push(...posture.errors)
    }
  }
  if ((effectiveStateSchemaVersion(runDir, state) ?? 0) >= 8 && readQuestion(runDir) === '(H0 pending)') {
    errors.push('RUN.md decision question is missing or pending H0 confirmation')
  }
  const decision = latestDecision(runDir, 'frame_run', ['intake'])
  if (!decision) errors.push('no frame_run decision at intake')
  else if (decision.option !== 'confirm') errors.push(`latest frame_run option is ${decision.option}, not confirm`)
  return { ok: errors.length === 0, errors }
}
