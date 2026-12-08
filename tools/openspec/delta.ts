import fs from 'node:fs'
import path from 'node:path'

/**
 * Count one change's delta blocks. The archive index and the active envelope
 * must agree on what a "requirement" is; one function keeps them from drifting.
 */
/** One change's delta tallies, as the archive index and the envelope count them. */
export interface DeltaCounts {
  added: number
  modified: number
  removed: number
  renamed: number
  total: number
}

export function deltaCounts(changeDir: string): DeltaCounts {
  const specsDir = path.join(changeDir, 'specs')
  const counts: DeltaCounts = { added: 0, modified: 0, removed: 0, renamed: 0, total: 0 }
  if (!fs.existsSync(specsDir)) return counts
  const files = fs.readdirSync(specsDir, { recursive: true })
    .filter(file => String(file).endsWith('spec.md'))
    .map(file => path.join(specsDir, String(file)))
  for (const file of files) {
    for (const block of fs.readFileSync(file, 'utf8').split(/^## /m).slice(1)) {
      const heading = (block.split('\n', 1)[0] ?? '').trim()
      const count = (block.match(/^### Requirement:/gm) ?? []).length
      if (/^ADDED\s+Requirements/i.test(heading)) counts.added += count
      else if (/^MODIFIED\s+Requirements/i.test(heading)) counts.modified += count
      else if (/^REMOVED\s+Requirements/i.test(heading)) counts.removed += count
      else if (/^RENAMED\s+Requirements/i.test(heading)) counts.renamed += count
    }
  }
  counts.total = counts.added + counts.modified + counts.removed
  return counts
}
