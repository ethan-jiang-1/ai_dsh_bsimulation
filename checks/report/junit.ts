/**
 * JUnit reporter with file attribution for Node's built-in test runner.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

interface NodeTestEvent {
  type?: string
  data?: {
    file?: string
    name?: string
    skip?: unknown
    details?: {
      type?: string
      duration_ms?: number
      error?: { stack?: string; message?: string }
    }
  }
}

interface CaseRow {
  name: string
  time: number
  failure: string | null
  error: string
  skip: boolean
}

interface SuiteFailure {
  name: string
  time: number
  failure: string
  error: string
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const escapeXml = (value: string): string => value
  .replace(/&/g, '&amp;')
  .replace(/</g, '&lt;')
  .replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;')
  .replace(/'/g, '&apos;')

const relFile = (file: string | undefined): string => (file ? path.relative(ROOT, file).split(path.sep).join('/') : 'unknown')

function isSameFile(a: string | undefined, b: string | undefined): boolean {
  if (!a || !b) return false
  if (a === b || path.resolve(a) === path.resolve(b)) return true
  try {
    return fs.realpathSync(a) === fs.realpathSync(b)
  } catch {
    return false
  }
}

export default async function* junitWithFile(source: AsyncIterable<NodeTestEvent>): AsyncGenerator<string> {
  const byFile = new Map<string, CaseRow[]>()
  const suiteFailuresByFile = new Map<string, SuiteFailure[]>()
  for await (const event of source) {
    if (event.type !== 'test:pass' && event.type !== 'test:fail') continue
    const data = event.data ?? {}
    const file = relFile(data.file)
    const error = data.details?.error
    if (data.details?.type === 'suite') {
      if (event.type === 'test:fail') {
        const list = suiteFailuresByFile.get(file) ?? []
        list.push({
          name: data.name ?? file,
          time: (data.details.duration_ms ?? 0) / 1000,
          failure: error?.stack ?? error?.message ?? 'suite failed',
          error: error?.message ?? 'suite failed',
        })
        suiteFailuresByFile.set(file, list)
      }
      continue
    }
    if (data.details?.type !== 'test') continue
    if (event.type === 'test:pass' && isSameFile(data.name, data.file)) continue
    const rows = byFile.get(file) ?? []
    rows.push({
      name: data.name ?? '(unnamed)',
      time: (data.details.duration_ms ?? 0) / 1000,
      failure: event.type === 'test:fail' ? (error?.stack ?? error?.message ?? 'failed') : null,
      error: error?.message ?? '',
      skip: Boolean(data.skip),
    })
    byFile.set(file, rows)
  }
  for (const [file, suiteFailures] of suiteFailuresByFile) {
    const rows = byFile.get(file) ?? []
    const hasLeafFailure = rows.some(row => row.failure)
    for (const failure of suiteFailures) {
      if (hasLeafFailure && /^\d+ subtests? failed$/.test(failure.error)) continue
      rows.push({ ...failure, skip: false })
    }
    byFile.set(file, rows)
  }

  const files = [...byFile.keys()].sort()
  const total = files.reduce((sum, file) => sum + (byFile.get(file)?.length ?? 0), 0)
  const failures = files.reduce(
    (sum, file) => sum + (byFile.get(file)?.filter(row => row.failure).length ?? 0),
    0,
  )
  const time = files.reduce(
    (sum, file) => sum + (byFile.get(file)?.reduce((t, row) => t + row.time, 0) ?? 0),
    0,
  )

  const lines = ['<?xml version="1.0" encoding="utf-8"?>']
  lines.push(`<testsuites tests="${total}" failures="${failures}" time="${time.toFixed(3)}">`)
  for (const file of files) {
    const rows = byFile.get(file) ?? []
    const suiteFailures = rows.filter(row => row.failure).length
    const suiteTime = rows.reduce((sum, row) => sum + row.time, 0)
    lines.push(
      `\t<testsuite name="${escapeXml(file)}" tests="${rows.length}" failures="${suiteFailures}" time="${suiteTime.toFixed(3)}">`,
    )
    for (const row of rows) {
      const attrs = `name="${escapeXml(row.name)}" classname="${escapeXml(file)}" time="${row.time.toFixed(3)}"`
      if (row.failure) {
        lines.push(`\t\t<testcase ${attrs}>`)
        lines.push(`\t\t\t<failure message="${escapeXml(row.error)}">${escapeXml(row.failure)}</failure>`)
        lines.push('\t\t</testcase>')
      } else if (row.skip) {
        lines.push(`\t\t<testcase ${attrs}><skipped/></testcase>`)
      } else {
        lines.push(`\t\t<testcase ${attrs}/>`)
      }
    }
    lines.push('\t</testsuite>')
  }
  lines.push('</testsuites>')
  yield `${lines.join('\n')}\n`
}
