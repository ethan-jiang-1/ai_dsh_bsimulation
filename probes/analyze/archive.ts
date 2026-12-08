#!/usr/bin/env node
/**
 * Read-only audit of archived changes: no open task box, and a Delivery Record
 * with all four fields. This is history, not a re-grade: it catches a change
 * that was archived before its own closeout was recorded.
 *
 *   node probes/analyze/archive.ts           # report, exit 0
 *   node probes/analyze/archive.ts --strict  # exit 1 on any incomplete record
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { repoRoot } from '../../checks/gates/lib.ts'

const DELIVERY_FIELDS = ['外部行为', '影响面', '实际跑了什么', '未执行的检查']

/** One archived change's closeout audit. */
export interface ArchiveAuditResult {
  name: string
  version: 'v1' | 'v2'
  errors: string[]
}

function section(text: string, name: string): string | null {
  const lines = text.split('\n')
  const start = lines.findIndex(line => new RegExp(`^##\\s+${name}\\s*$`, 'i').test(line.trim()))
  if (start < 0) return null
  const body: string[] = []
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (/^##\s+/.test(line)) break
    body.push(line)
  }
  return body.join('\n')
}

/** Value of `- <label>: ...`, including a following indented list; null if absent. */
function deliveryValue(body: string, label: string): string | null {
  const lines = body.split('\n')
  const start = lines.findIndex(line => new RegExp(`^[-*]\\s*${label}:`).test(line.trim()))
  if (start < 0) return null
  const inline = (lines[start] ?? '').replace(new RegExp(`^[-*]\\s*${label}:\\s*`), '').trim()
  if (inline) return inline
  // The template ships the label with an empty value, so a filled record
  // continues on indented lines. Only a sibling field or an unindented line
  // closes the value; an indented `- item` is the value, not the end of it.
  const nested: string[] = []
  for (let i = start + 1; i < lines.length; i += 1) {
    const line = lines[i] ?? ''
    if (!line.trim()) continue
    // An indented item belongs to this field; anything else (a sibling field
    // or prose at column 0) ends it.
    if (!/^\s+\S/.test(line)) break
    nested.push(line.trim())
  }
  return nested.join(' ')
}

export function auditArchive(root: string = repoRoot()): ArchiveAuditResult[] {
  const dir = path.join(root, 'openspec/changes/archive')
  if (!fs.existsSync(dir)) return []
  const results: ArchiveAuditResult[] = []
  for (const name of fs.readdirSync(dir)) {
    const changeDir = path.join(dir, name)
    if (!fs.statSync(changeDir).isDirectory()) continue
    const tasksFile = path.join(changeDir, 'tasks.md')
    const proposalFile = path.join(changeDir, 'proposal.md')
    const proposal = fs.existsSync(proposalFile) ? fs.readFileSync(proposalFile, 'utf8') : ''
    const version: ArchiveAuditResult['version'] = /^[-*]\s*class:/m.test(proposal) ? 'v2' : 'v1'
    const errors: string[] = []
    if (!fs.existsSync(tasksFile)) {
      errors.push('missing tasks.md')
    } else {
      const tasks = fs.readFileSync(tasksFile, 'utf8')
      const open = tasks.split('\n').filter(line => /^\s*-\s*\[ \]/.test(line))
      if (open.length > 0) errors.push(`${open.length} open task box(es)`)
      const delivery = section(tasks, 'Delivery Record')
      if (delivery === null) {
        errors.push('missing Delivery Record')
      } else {
        for (const field of DELIVERY_FIELDS) {
          const value = deliveryValue(delivery, field)
          if (value === null) errors.push(`Delivery Record missing ${field}`)
          else if (!value) errors.push(`Delivery Record ${field} is empty`)
        }
      }
    }
    results.push({ name, version, errors })
  }
  return results
}

function main(): void {
  const results = auditArchive()
  let bad = 0
  for (const result of results) {
    if (result.errors.length === 0) {
      process.stdout.write(`OK   ${result.name}\n`)
      continue
    }
    bad += 1
    process.stdout.write(`BAD  ${result.name}\n`)
    for (const error of result.errors) process.stdout.write(`     - ${error}\n`)
  }
  process.stdout.write(`\narchived: ${results.length} (complete ${results.length - bad}, incomplete ${bad})\n`)
  if (process.argv.includes('--strict') && bad > 0) process.exitCode = 1
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (isMain) main()
