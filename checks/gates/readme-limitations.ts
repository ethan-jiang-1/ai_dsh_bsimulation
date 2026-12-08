import fs from 'node:fs'
import path from 'node:path'
import { globFiles } from './lib.ts'

export const CANONICAL_HEADING = '## Known Limitations and Deferred Work'

export const NO_LIMITATIONS: Record<string, string> = {}

function isLimitationsLike(heading: string): boolean {
  return /\blimitations?\b/i.test(heading)
    || /deferred work/i.test(heading)
    || /what is not here/i.test(heading)
    || /^deferred\b/i.test(heading)
    || /^non-goals?\b/i.test(heading)
}

function visibleProse(text: string): string {
  const lines = text.split('\n')
  const out: string[] = []
  let fence: { char: string; length: number } | null = null
  let inComment = false
  for (const line of lines) {
    if (fence) {
      const close = /^ {0,3}(`+|~+)\s*$/.exec(line)
      const marker = close?.[1]
      if (marker && marker[0] === fence.char && marker.length >= fence.length) fence = null
      out.push('')
      continue
    }
    if (inComment) {
      if (line.includes('-->')) inComment = false
      out.push('')
      continue
    }
    const open = /^ {0,3}(`{3,}|~{3,})/.exec(line)
    if (open?.[1]) {
      fence = { char: open[1][0] ?? '`', length: open[1].length }
      out.push('')
      continue
    }
    if (/^ {0,3}<!--/.test(line)) {
      if (!line.includes('-->')) inComment = true
      out.push('')
      continue
    }
    out.push(line)
  }
  return out.join('\n')
}

interface MarkdownHeading {
  level: number
  raw: string
  line: string
  index: number
}

function headingsOf(text: string): MarkdownHeading[] {
  return [...text.matchAll(/^(#{1,6})\s+(.+)$/gm)].map(match => ({
    level: (match[1] ?? '').length,
    raw: (match[2] ?? '').trim(),
    line: match[0],
    index: match.index,
  }))
}

function sectionBody(text: string, heading: MarkdownHeading, headings: readonly MarkdownHeading[]): string {
  const next = headings.find(other => other.index > heading.index)
  return text.slice(heading.index + heading.line.length, next ? next.index : text.length)
}

export function checkReadmeLimitations(
  root: string,
  options: { allow?: Record<string, string> } = {},
): { ok: boolean; errors: string[]; warnings: string[] } {
  const errors: string[] = []
  const warnings: string[] = []
  const allow = options.allow ?? NO_LIMITATIONS

  for (const [entry, reason] of Object.entries(allow)) {
    if (!reason.trim()) {
      errors.push(`allowlist entry ${entry} has no justification — state why a limitations section would be empty boilerplate`)
      continue
    }
    if (!fs.existsSync(path.join(root, entry, 'package.json'))) {
      errors.push(`allowlist entry ${entry} does not name a scanned package — renamed or removed?`)
    }
  }

  let manifests: string[] = []
  try {
    manifests = globFiles(path.join(root, 'packages/*/package.json')).sort()
  } catch {
    manifests = []
  }

  for (const manifest of manifests) {
    const dir = path.dirname(manifest)
    const rel = path.relative(root, dir).split(path.sep).join('/')
    const readmeRel = `${rel}/README.md`
    const readme = path.join(dir, 'README.md')
    if (!fs.existsSync(readme)) {
      errors.push(`${readmeRel}: package manifest has no sibling README with the "${CANONICAL_HEADING}" section`)
      continue
    }
    const text = visibleProse(fs.readFileSync(readme, 'utf8'))
    const headings = headingsOf(text)
    const limitations = headings.filter(heading => heading.level <= 2 && isLimitationsLike(heading.raw))
    const allowlisted = Object.hasOwn(allow, rel)

    if (allowlisted) {
      if (limitations[0]) {
        errors.push(`${readmeRel}: allowlisted as having no known limitations, but carries "${limitations[0].raw}"`)
      }
      continue
    }

    const canonical = limitations.find(heading => heading.level === 2 && heading.raw === CANONICAL_HEADING.slice(3))
    if (!canonical) {
      const drifted = limitations[0]
      errors.push(drifted
        ? `${readmeRel}: missing the canonical "${CANONICAL_HEADING}" section (found the variant "## ${drifted.raw}" instead)`
        : `${readmeRel}: missing the canonical "${CANONICAL_HEADING}" section`)
      continue
    }
    const body = sectionBody(text, canonical, headings)
    const bullets = body.split('\n').filter(line => /^[-*]\s+\S/.test(line))
    if (bullets.length === 0) {
      errors.push(`${readmeRel}: "${CANONICAL_HEADING}" has no bullet — the heading alone is not a disclosure`)
    }
  }

  return { ok: errors.length === 0, errors, warnings }
}
