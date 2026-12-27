// Read-only import-graph scan for the 02-deep-modules-and-layout research thread.
// Run: node _backlog/research/2026-12-26-deep-modules-and-layout-borrowing/candidates/import-graph-scan.mjs
//
// It parses every packages/bizsim-pack/src/**/*.{ts,tsx} static import/export,
// resolves relative edges, and prints: SCC sizes for value-only and all-static
// graphs, plus the top-level directory adjacency matrix and its inversions.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..')
const srcRoot = path.join(root, 'packages/bizsim-pack/src')
const files = []
;(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walk(full)
    else if (/\.(ts|tsx)$/.test(entry.name)) files.push(full)
  }
})(srcRoot)
const fileSet = new Set(files)
const rel = (file) => path.relative(srcRoot, file).split(path.sep).join('/')
const top = (file) => rel(file).split('/')[0]

function graph(includeTypeOnly) {
  const adjacency = new Map(files.map((file) => [file, []]))
  let edgeCount = 0
  for (const file of files) {
    const sourceFile = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
    const visit = (node) => {
      if ((ts.isImportDeclaration(node) || ts.isExportDeclaration(node))
        && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)
        && node.moduleSpecifier.text.startsWith('.')) {
        const typeOnly = ts.isImportDeclaration(node) && !!node.importClause?.isTypeOnly
        if (!typeOnly || includeTypeOnly) {
          const base = path.resolve(path.dirname(file), node.moduleSpecifier.text)
          const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, 'index.ts'), path.join(base, 'index.tsx')]
          const hit = candidates.find((candidate) => fileSet.has(candidate))
          if (hit) {
            adjacency.get(file).push(hit)
            edgeCount += 1
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sourceFile)
  }
  return { adjacency, edgeCount }
}

function stronglyConnected(adjacency) {
  let nextId = 0
  const stack = []
  const onStack = new Set()
  const id = new Map()
  const low = new Map()
  const components = []
  const visit = (vertex) => {
    id.set(vertex, nextId)
    low.set(vertex, nextId)
    nextId += 1
    stack.push(vertex)
    onStack.add(vertex)
    for (const next of adjacency.get(vertex) ?? []) {
      if (!id.has(next)) {
        visit(next)
        low.set(vertex, Math.min(low.get(vertex), low.get(next)))
      } else if (onStack.has(next)) {
        low.set(vertex, Math.min(low.get(vertex), id.get(next)))
      }
    }
    if (low.get(vertex) === id.get(vertex)) {
      const component = []
      for (;;) {
        const member = stack.pop()
        onStack.delete(member)
        component.push(member)
        if (member === vertex) break
      }
      if (component.length > 1) components.push(component)
    }
  }
  for (const file of files) if (!id.has(file)) visit(file)
  return components
}

for (const includeTypeOnly of [false, true]) {
  const { adjacency, edgeCount } = graph(includeTypeOnly)
  const components = stronglyConnected(adjacency)
  console.log(`${includeTypeOnly ? 'all-static' : 'value-only'}: files=${files.length} edges=${edgeCount} SCCs=${components.length} sizes=${components.map((c) => c.length).join(',')}`)
  for (const component of components) console.log('  SCC:', component.map(rel).join(' | '))
}

const { adjacency } = graph(true)
const matrix = new Map()
const inversions = []
for (const file of files) {
  for (const target of adjacency.get(file) ?? []) {
    const key = `${top(file)} -> ${top(target)}`
    matrix.set(key, (matrix.get(key) ?? 0) + 1)
    if ((top(file) === 'lib' && (top(target) === 'host' || top(target) === 'cockpit'))
      || (top(file) === 'shared' && top(target) !== 'shared')) {
      inversions.push(`${rel(file)} -> ${rel(target)}`)
    }
  }
}
console.log('\ntop-level adjacency (all-static, descending):')
for (const [key, count] of [...matrix].sort((a, b) => b[1] - a[1])) console.log(`${String(count).padStart(3)} ${key}`)
console.log('\ninversions (`lib` -> host/cockpit, `shared` -> other dirs):')
for (const line of inversions) console.log(line)
