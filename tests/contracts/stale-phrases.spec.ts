import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(fileURLToPath(new URL('../..', import.meta.url)))

// Phrases that were true once and are now either forbidden by rule or removed.
// History lives in `_backlog/**` and `openspec/changes/**`; live carriers must
// not repeat these.
const BANNED: readonly (readonly [string, RegExp])[] = [
  ['notes/implemented', /notes\/implemented/],
  ['phantom calculator', /src\/lib\/calc/],
  ['preset-smoke', /preset-smoke/],
  ['release-smoke', /release-smoke/],
  ['old dev profile', /--profile web\b/],
  ['old FINAL rule', /FINAL\.md exists only in closed/],
  ['old FINAL rule (prose)', /FINAL is created only at closure/i],
  ['removed advisory gate', /openspec-version/],
  ['stale archive count', /the 40 archived changes are shape v1/],
]

function liveMarkdown(): string[] {
  const files: string[] = []
  const walk = (rel: string): void => {
    const full = path.join(root, rel)
    if (!fs.existsSync(full)) return
    const stat = fs.statSync(full)
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(full)) {
        if (entry === 'node_modules' || entry === '.git' || entry === 'changes') continue
        walk(path.join(rel, entry))
      }
    } else if (/\.(md|ya?ml)$/.test(rel)) {
      files.push(rel)
    }
  }
  for (const rel of ['README.md', 'CHARTER.md', 'AGENTS.md', 'CONTEXT-MAP.md', 'docs', 'checks', 'probes', 'tools', 'openspec/methods', 'packages/bizsim-pack/README.md', 'packages/bizsim-pack/scaffold', 'packages/bizsim-pack/presets', 'packages/bizsim-pack/src', 'packages/bizsim-pack/scripts', 'tests', 'package.json', 'openspec/specs', 'openspec/config.yaml']) {
    walk(rel)
  }
  return files
}

test('live carriers do not repeat retired phrases', () => {
  const failures = []
  for (const rel of liveMarkdown()) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8')
    for (const [label, pattern] of BANNED) {
      if (pattern.test(text)) failures.push(`${rel}: ${label}`)
    }
  }
  assert.deepEqual(failures, [], `retired phrases in live carriers:\n${failures.join('\n')}`)
})
