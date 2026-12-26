import { spawnSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { discoverSpecFiles, errorCode, exists, globFiles, stripDiffFences, walk } from './lib.ts'
import { RETIRED_LEDGER_FILES } from './rejected.ts'
import { ledgerCoversBacklogCard, readBacklogLedger } from '../../tools/backlog/archive-ledger.ts'

function slug(text: string): string {
  return text
    .toLowerCase()
    .trim()
    .replace(/[`*_~]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s+/g, '-')
}

function headingsOf(file: string): Set<string> {
  const headings = new Set<string>()
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const match = /^#{1,6}\s+(.+?)\s*$/.exec(line)
    if (match?.[1]) headings.add(slug(match[1]))
    for (const anchor of line.matchAll(/<a\s+(?:id|name)=["']([^"']+)["']\s*>/gi)) {
      if (anchor[1]) headings.add(anchor[1])
    }
  }
  return headings
}

const DEAD_PATH_REGISTRIES = new Set(['docs/reference/surface-redirects.md'])
const CHANGELOG_RETIRED_LEDGERS = new Set<string>(RETIRED_LEDGER_FILES)

const OPTIONAL_BUILD_OUTPUTS = new Set([
  'vendor/dsh/apps/cli/lib/bin.js',
  'vendor/dsh/apps/web/dist/index.html',
])

/** Iterate non-URL Markdown link targets in `text` (skipping `#L<n>` line anchors by default). */
export function forEachMarkdownLink(
  text: string,
  onLink: (rawTarget: string, fragment: string | undefined) => void,
  skipLineFragments = true,
): void {
  const re = /\]\(([^)]+)\)/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text))) {
    const [rawTarget = '', fragment] = (match[1] ?? '').split('#')
    if (/^(https?:|mailto:)/.test(rawTarget) || rawTarget.includes('{{')) continue
    if (skipLineFragments && fragment && /^L\d+/.test(fragment)) continue
    onLink(rawTarget, fragment)
  }
}

function archivePointerErrors(root: string, errors: string[]): void {
  const archive = path.join(root, '_backlog/_archive')
  if (!exists(archive)) return
  const backlogLedger = readBacklogLedger(root)
  const files: string[] = []
  walk(archive, files)
  for (const file of files) {
    if (!file.endsWith('.md')) continue
    const rel = path.relative(root, file)
    const liveFile = path.join(root, rel.replace(`${path.sep}_archive${path.sep}`, path.sep))
    const text = fs.readFileSync(file, 'utf8')
    forEachMarkdownLink(text, (rawTarget) => {
      const raw = rawTarget || path.basename(file)
      if (!/^\.\.\/(issues|bugs|research|_archive)\//.test(raw)) return
      if (exists(path.resolve(path.dirname(file), raw))) return
      const liveResolved = path.resolve(path.dirname(liveFile), raw)
      if (!exists(liveResolved)) return
      errors.push(`${rel} -> stale archive pointer ${rawTarget} (live: ${path.relative(root, liveResolved)})`)
    })

    if (!rel.startsWith(`_backlog${path.sep}_archive${path.sep}issues${path.sep}`)
      && !rel.startsWith(`_backlog${path.sep}_archive${path.sep}bugs${path.sep}`)) continue
    const inline = /`(_backlog\/(?:(?:issues|bugs)\/|_archive\/(?:issues|bugs)\/)[A-Za-z0-9_./-]+)`/g
    let token: RegExpExecArray | null
    while ((token = inline.exec(text))) {
      const raw = (token[1] ?? '').split('#')[0] ?? ''
      if (!raw || raw.includes('<') || raw.includes('*') || raw.includes('{{') || raw.includes('...')) continue
      if (exists(path.resolve(root, raw))) continue
      if (!raw.startsWith('_backlog/_archive/')
        && exists(path.resolve(root, raw.replace(/^_backlog\//, '_backlog/_archive/')))) continue
      if (backlogLedger && ledgerCoversBacklogCard(backlogLedger, raw)) continue
      errors.push(`${rel} -> archive inline card pointer ${raw} does not resolve (live or archive)`)
    }
  }
}

function isDeletedChangeRecordPath(root: string, rel: string, text: string, index: number, token: string): boolean {
  if (!/^openspec\/changes\/[^/]+\/tasks\.md$/.test(rel) || token.includes('*')) return false
  const lineStart = text.lastIndexOf('\n', index) + 1
  const lineEnd = text.indexOf('\n', index)
  const line = text.slice(lineStart, lineEnd === -1 ? text.length : lineEnd)
  if (!/^\s*-\s*(?:影响面|删除项):/.test(line)) return false
  if (!exists(path.join(root, '.git'))) return false
  const res = spawnSync('git', ['log', '--all', '--format=%H', '-n', '1', '--', token], {
    cwd: root,
    encoding: 'utf8',
  })
  return res.status === 0 && res.stdout.trim() !== ''
}

function resolves(candidate: string): boolean {
  if (!candidate.includes('*')) return exists(candidate)
  return globFiles(candidate).length > 0
}

function supersededSpecRequirements(root: string): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>()
  const changesDir = path.join(root, 'openspec/changes')
  if (!exists(changesDir)) return out
  for (const change of fs.readdirSync(changesDir, { withFileTypes: true })) {
    if (!change.isDirectory() || change.name === 'archive') continue
    const specsDir = path.join(changesDir, change.name, 'specs')
    for (const { capability, file: deltaFile } of discoverSpecFiles(specsDir)) {
      let deltaText = ''
      try {
        deltaText = fs.readFileSync(deltaFile, 'utf8')
      } catch {
        continue
      }
      const targetRel = `openspec/specs/${capability}/spec.md`
      for (const block of deltaText.split(/^## /m).slice(1)) {
        const heading = (block.split('\n', 1)[0] ?? '').trim()
        if (!/^(?:MODIFIED|REMOVED)\s+Requirements/i.test(heading)) continue
        for (const req of block.matchAll(/^### Requirement:\s*(.+?)\s*$/gm)) {
          const name = req[1]
          if (!name) continue
          let set = out.get(targetRel)
          if (!set) {
            set = new Set()
            out.set(targetRel, set)
          }
          set.add(name)
        }
      }
    }
  }
  return out
}

function withoutSupersededRequirements(text: string, superseded: Set<string> | undefined): string {
  if (!superseded || superseded.size === 0) return text
  const out: string[] = []
  let skip = false
  for (const line of text.split('\n')) {
    const req = /^### Requirement:\s*(.+?)\s*$/.exec(line)
    if (req?.[1]) {
      skip = superseded.has(req[1])
    } else if (/^##\s+/.test(line)) {
      skip = false
    }
    if (!skip) out.push(line)
  }
  return out.join('\n')
}

const LOCAL_ONLY = ['runtime/', 'runs/', '_dist/', 'node_modules/', '.git/', 'lib/']

function tokenCandidates(root: string, file: string, token: string): string[] {
  if (LOCAL_ONLY.some(prefix => token.startsWith(prefix)) || token.startsWith('packages/bizsim-pack/lib/')) return []
  const known = /^(?:tests|checks|docs|probes|tools|packages|dev|_backlog|openspec|snapshots|scripts|src|vendor)\//.test(token)
  const dir = path.dirname(file)
  if (known) {
    return [
      path.join(root, token),
      path.join(root, 'packages/bizsim-pack', token),
    ]
  }
  if (token.startsWith('./') || token.startsWith('../')) return []
  const first = token.split('/')[0] ?? ''
  if (!first) return []
  const candidates: string[] = []
  for (const base of [dir, root, path.join(root, 'packages/bizsim-pack')]) {
    const head = path.join(base, first)
    if (exists(head) && fs.statSync(head).isDirectory()) candidates.push(path.join(base, token))
  }
  return candidates
}

const NON_CARRIER_ROOTS = new Set(['node_modules', 'vendor', 'runtime', 'runs'])

function walkCarriers(dir: string, files: string[]): void {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === 'runs' || entry.name === 'runtime') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkCarriers(full, files)
    else if (entry.name.endsWith('.md') && !entry.name.endsWith('.expected.md')) files.push(full)
  }
}

export function carrierFiles(root: string): string[] {
  const files: string[] = []
  for (const entry of fs.readdirSync(root, { withFileTypes: true })) {
    if (entry.name.startsWith('.') || NON_CARRIER_ROOTS.has(entry.name)) continue
    const full = path.join(root, entry.name)
    if (entry.isDirectory()) walkCarriers(full, files)
    else if (entry.name.endsWith('.md') && !entry.name.endsWith('.expected.md')) files.push(full)
  }
  return files
}

export function checkDocsLinks(root: string): { ok: boolean; errors: string[] } {
  const errors: string[] = []
  const files = carrierFiles(root)
  if (files.length === 0) {
    errors.push('docs-links: no live Markdown carrier found (an empty scan proves nothing)')
  }

  let probeFiles: string[] = []
  try {
    probeFiles = globFiles(path.join(root, 'probes/**/*.{mjs,ts}'))
  } catch (error) {
    if (errorCode(error) !== 'ENOENT') probeFiles = []
  }
  for (const file of probeFiles) {
    const rel = path.relative(root, file).split(path.sep).join('/')
    const text = fs.readFileSync(file, 'utf8')
    const calls = /\bknown\(/g
    let call: RegExpExecArray | null
    while ((call = calls.exec(text)) !== null) {
      const tail = text.slice(call.index, call.index + 400)
      const id = /['"](BUG-\d{3,4})['"]/.exec(tail)
      if (!id?.[1]) continue
      let live = false
      try {
        live = fs.readdirSync(path.join(root, '_backlog/bugs'))
          .some(name => name.startsWith(`${id[1]}-`) && name.endsWith('.md'))
      } catch {
        live = false
      }
      if (!live) errors.push(`${rel} -> KNOWN ${id[1]} is not a live bug card`)
    }
  }
  const supersededSpecs = supersededSpecRequirements(root)
  for (const file of files) {
    if (!file.endsWith('.md')) continue
    const rel = path.relative(root, file).split(path.sep).join('/')
    if (rel.startsWith('openspec/changes/archive/') || rel.startsWith('_backlog/_archive/')) continue
    const rawText = withoutSupersededRequirements(fs.readFileSync(file, 'utf8'), supersededSpecs.get(rel))
    const text = stripDiffFences(rawText)
    forEachMarkdownLink(text, (rawTarget, fragment) => {
      const target = rawTarget || path.basename(file)
      const resolved = path.resolve(path.dirname(file), target)
      if (!exists(resolved)) {
        errors.push(`${path.relative(root, file)} -> missing ${rawTarget}`)
        return
      }
      if (fragment && resolved.endsWith('.md') && !headingsOf(resolved).has(fragment)) {
        errors.push(`${path.relative(root, file)} -> ${rawTarget || path.basename(file)}#${fragment}: no heading anchor`)
      }
    })
    const code = /`((?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_./*-]+\.[a-z]{2,5})`/g
    if (!DEAD_PATH_REGISTRIES.has(rel)) {
      let match: RegExpExecArray | null
      while ((match = code.exec(text))) {
        const token = match[1] ?? ''
        if (!token || token.includes('<') || token.includes('{') || OPTIONAL_BUILD_OUTPUTS.has(token)) continue
        if (rel === 'packages/bizsim-pack/CHANGELOG.md' && CHANGELOG_RETIRED_LEDGERS.has(token)) continue
        if (rel === 'packages/bizsim-pack/CHANGELOG.md' && token.endsWith('.mjs')) {
          const tsAlias = `${token.slice(0, -4)}.ts`
          if (tokenCandidates(root, file, tsAlias).some(resolves)) continue
        }
        const candidates = tokenCandidates(root, file, token)
        if (candidates.length === 0) continue
        if (!candidates.some(resolves)) {
          if (isDeletedChangeRecordPath(root, rel, text, match.index, token)) continue
          errors.push(token.includes('*')
            ? `${path.relative(root, file)} -> inline glob ${token} matches no file`
            : `${path.relative(root, file)} -> inline path ${token} does not resolve`)
        }
      }
    }
  }
  archivePointerErrors(root, errors)
  return { ok: errors.length === 0, errors }
}
