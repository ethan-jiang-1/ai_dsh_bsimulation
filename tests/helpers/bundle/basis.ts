import fs from 'node:fs'
import path from 'node:path'
import { readStateDoc } from './state-doc.ts'

/**
 * Write BASIS.md, sources.json, and basis.json in `runDir`.
 * @param {string} runDir
 * @param {string[][]} [rows]
 * @returns {void}
 */
export function writeBasis(runDir: string, rows: string[][] = [defaultBasisRow()]): void {
  fs.mkdirSync(path.join(runDir, 'basis'), { recursive: true })
  const bpSha = readStateDoc(runDir).bp_sha256
  const header = [
    '| basis_id | role | source_ref | value_kind | value | unit | time_scope | materiality | use_mode | status | confidence | route_or_revisit | frame_ref |',
    '|---|---|---|---|---|---|---|---|---|---|---|---|---|',
  ]
  const body = rows.map(row => `| ${row.join(' | ')} |`)
  fs.writeFileSync(
    path.join(runDir, 'basis/BASIS.md'),
    [
      '# Simulation Basis',
      '',
      '## Basis Items',
      '',
      ...header,
      ...body,
      '',
      '## Readiness Summary',
      '',
      '| readiness_class | basis_refs | safe_summary | route_or_revisit |',
      '|---|---|---|---|',
      '| decision_critical | B-001 | priced seats | none |',
      '',
      '## Sources',
      '',
      '| source_id | kind | locator | owner | sha256 | readiness | sensitivity | note |',
      '|---|---|---|---|---|---|---|---|',
      `| SRC-1 | bp | input/BP.md | lead | ${bpSha} | evidence_ready | internal | fixture BP |`,
      '',
      '## Coverage',
      '',
      '| item | requirement | state | route |',
      '|---|---|---|---|',
      '| pricing | required | available | none |',
      '',
    ].join('\n'),
    'utf8',
  )
  fs.writeFileSync(
    path.join(runDir, 'basis/sources.json'),
    `${JSON.stringify({
      schema: 1,
      sources: [{
        source_id: 'SRC-1',
        kind: 'bp',
        locator: 'input/BP.md',
        owner: 'lead',
        sha256: bpSha,
        readiness: 'evidence_ready',
        sensitivity: 'internal',
        note: 'fixture BP',
      }],
    }, null, 2)}\n`,
    'utf8',
  )
  const keys = ['basis_id', 'role', 'source_ref', 'value_kind', 'value', 'unit', 'time_scope', 'materiality', 'use_mode', 'status', 'confidence', 'route_or_revisit', 'frame_ref']
  fs.writeFileSync(
    path.join(runDir, 'basis/basis.json'),
    `${JSON.stringify({ schema_version: 1, items: rows.map(row => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? '']))) }, null, 2)}\n`,
    'utf8',
  )
}

/**
 * @param {string} [id]
 * @returns {string[]}
 */
export function defaultBasisRow(id = 'B-001') {
  return [id, 'bp_number', 'SRC-1', 'number', '120', 'EUR', 'month 1-12', 'decision_critical', 'base', 'usable', 'medium', 'none', '']
}
