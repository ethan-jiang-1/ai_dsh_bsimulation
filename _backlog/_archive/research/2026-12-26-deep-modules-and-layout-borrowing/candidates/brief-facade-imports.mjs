// Read-only scan: who imports the brief facade vs. its internal modules?
// Run: node _backlog/research/2026-12-26-deep-modules-and-layout-borrowing/candidates/brief-facade-imports.mjs
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const files = []
const skipDirs = new Set(['node_modules', '.git', 'vendor', '_archive', 'runtime', '_dist'])
function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (skipDirs.has(entry.name)) continue
    if (dir === path.join(root, 'packages/bizsim-pack') && entry.name === 'lib') continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full)
  }
}
for (const dir of ['packages/bizsim-pack/src', 'packages/bizsim-pack/scripts', 'tests', 'checks', 'tools', 'probes', 'snapshots']) {
  walk(path.join(root, dir))
}

const facades = ['brief.ts', 'brief-core.ts', 'brief-readiness.ts', 'brief-render.ts', 'brief-crosscheck.ts']
const stats = Object.fromEntries(facades.map((name) => [name, { all: new Set(), nonTest: new Set() }]))
const importerRe = /from\s+['"]([^'"]*\/lib\/brief(?:-core|-readiness|-render|-crosscheck)?\.ts|[./]*brief(?:-core|-readiness|-render|-crosscheck)?\.ts)['"]/g
for (const file of files) {
  const text = fs.readFileSync(file, 'utf8')
  for (const match of text.matchAll(importerRe)) {
    const specifier = match[1]
    if (!specifier.includes('brief')) continue
    if (!/(?:^|\/)lib\/brief[^/]*\.ts$/.test(specifier) && !/^\.\/brief[^/]*\.ts$/.test(specifier)) continue
    const key = specifier.split('/').pop()
    if (!(key in stats)) continue
    const relative = path.relative(root, file)
    stats[key].all.add(relative)
    if (!relative.startsWith('tests/')) stats[key].nonTest.add(relative)
  }
}
for (const [name, value] of Object.entries(stats)) {
  console.log(`${name}: all=${value.all.size} nonTest=${value.nonTest.size}`)
}
console.log('\nnon-test importers of internals:')
for (const name of facades.slice(1)) {
  for (const file of stats[name].nonTest) console.log(`  ${name} <- ${file}`)
}
console.log('\nnon-test importers of the facade:')
for (const file of stats['brief.ts'].nonTest) console.log(`  brief.ts <- ${file}`)
