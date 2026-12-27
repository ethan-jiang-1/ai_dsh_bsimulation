import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../helpers/run.ts'

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const READMES = [
  { name: 'README.md', text: read('README.md') },
  { name: 'README.en.md', text: read('README.en.md') },
] as const
const MANUAL = read('_dist/安装手册.md')

function codeBlocks(text: string): string[] {
  const blocks: string[] = []
  const re = /```[a-z]*\n([\s\S]*?)```/g
  let match: RegExpExecArray | null
  while ((match = re.exec(text))) {
    if (match[1] !== undefined) blocks.push(match[1])
  }
  return blocks
}

/** Commands a reader can copy: host `dsh` or the data CLI by its pack path. */
function commands(text: string): string[] {
  const out: string[] = []
  for (const block of codeBlocks(text)) {
    for (const raw of block.split('\n')) {
      const line = raw.replace(/\s+#.*$/, '').trim()
      if (!line || line.startsWith('#')) continue
      if (/^(dsh|bsim)\s/.test(line) || /^node\s+.*scripts\/bsim\/cli\.mjs/.test(line)) out.push(line)
    }
  }
  return out
}

const manualCommands = new Set(commands(MANUAL))

test('both READMEs\' fenced commands are a subset of the manual\'s', () => {
  for (const { name, text } of READMES) {
    const list = commands(text)
    assert.ok(
      list.length >= 5,
      `${name}: expected at least five README commands, found ${list.length} (empty assertions are not a pass)`,
    )
    const missing = list.filter(command => !manualCommands.has(command))
    assert.deepEqual(missing, [], `${name} commands missing from the manual:\n${missing.join('\n')}`)
  }
})

test('both README install blocks keep the three host commands in order', () => {
  for (const { name, text } of READMES) {
    const start = text.search(/^## (?:Install|<a id="install-in-five-minutes"><\/a>)/m)
    assert.ok(start >= 0, `${name} is missing its install heading anchor`)
    const install = text.slice(start)
    const block = codeBlocks(install)[0] ?? ''
    const order = ['--from-default-profile web', 'dsh plugin --profile', 'dsh --profile bizsim --port']
    let at = -1
    for (const command of order) {
      const index = block.indexOf(command)
      assert.ok(index > at, `${name}: ${command} is missing or out of order in the first install block`)
      at = index
    }
  }
})

test('all pages carry the same default DSH home line', () => {
  const line = MANUAL.split('\n')
    .map(entry => entry.trim())
    .find(entry => entry.startsWith('export DSH_HOME='))
  assert.ok(line, 'manual must define the default DSH home')
  for (const { name, text } of READMES) {
    assert.ok(text.includes(line), `${name} must carry the manual's default DSH home line`)
  }
})

test('both READMEs state the manifest DSH range', () => {
  const pack = JSON.parse(read('packages/bizsim-pack/package.json')) as { engines?: { dsh?: string } }
  const range = pack.engines?.dsh ?? ''
  const floor = range.match(/>=\s*([^\s]+)/)?.[1]
  const ceiling = range.match(/<\s*([^\s]+)/)?.[1]
  assert.ok(floor && ceiling, `manifest engines.dsh is not a range: ${range}`)
  for (const { name, text } of READMES) {
    assert.ok(text.includes(floor), `${name} must state the DSH floor ${floor}`)
    assert.ok(text.includes(`<${ceiling}`), `${name} must state the DSH ceiling <${ceiling}`)
  }
})

test('both README openings lead with the product, not internal architecture', () => {
  for (const { name, text } of READMES) {
    const opening = text.split('\n').slice(0, 25).join('\n').replace(/```[\s\S]*?```/g, '')
    for (const term of ['distribution', 'bundle', 'preset', 'roster', 'patch', 'scaffold', 'host row', 'six axes', 'pack']) {
      assert.doesNotMatch(opening, new RegExp(`\\b${term}\\b`, 'i'), `${name} opening contains internal term: ${term}`)
    }
  }
})

test('both READMEs keep the status anchor and the manual pointer', () => {
  assert.match(READMES[0].text, /^## (?:Status|<a id="status"><\/a>)/m, 'README.md must keep the status anchor')
  assert.match(READMES[1].text, /^## Status$/m, 'README.en.md must keep the ## Status heading')
  for (const { name, text } of READMES) {
    assert.match(text, /_dist\/安装手册\.md/, `${name} must link the generated manual`)
  }
})
