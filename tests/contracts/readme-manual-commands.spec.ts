import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../helpers/run.mjs'

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const README = read('README.md')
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

const readmeCommands = commands(README)
const manualCommands = new Set(commands(MANUAL))

test('the README\'s fenced commands are a subset of the manual\'s', () => {
  assert.ok(
    readmeCommands.length >= 5,
    `expected at least five README commands, found ${readmeCommands.length} (empty assertions are not a pass)`,
  )
  const missing = readmeCommands.filter(command => !manualCommands.has(command))
  assert.deepEqual(missing, [], `README commands missing from the manual:\n${missing.join('\n')}`)
})

test('the README install block keeps the three host commands in order', () => {
  const install = README.slice(README.search(/^## Install/m))
  const block = codeBlocks(install)[0] ?? ''
  const order = ['--from-default-profile web', 'dsh plugin --profile', 'dsh --profile bizsim --port']
  let at = -1
  for (const command of order) {
    const index = block.indexOf(command)
    assert.ok(index > at, `${command} is missing or out of order in the first install block`)
    at = index
  }
})

test('both pages carry the same default DSH home line', () => {
  const line = MANUAL.split('\n')
    .map(entry => entry.trim())
    .find(entry => entry.startsWith('export DSH_HOME='))
  assert.ok(line, 'manual must define the default DSH home')
  assert.ok(README.includes(line), 'README must carry the manual\'s default DSH home line')
})

test('the README states the manifest DSH range', () => {
  const pack = JSON.parse(read('packages/bizsim-pack/package.json')) as { engines?: { dsh?: string } }
  const range = pack.engines?.dsh ?? ''
  const floor = range.match(/>=\s*([^\s]+)/)?.[1]
  const ceiling = range.match(/<\s*([^\s]+)/)?.[1]
  assert.ok(floor && ceiling, `manifest engines.dsh is not a range: ${range}`)
  assert.ok(README.includes(floor), `README must state the DSH floor ${floor}`)
  assert.ok(README.includes(`<${ceiling}`), `README must state the DSH ceiling <${ceiling}`)
})

test('the README opening leads with the product, not internal architecture', () => {
  const opening = README.split('\n').slice(0, 25).join('\n').replace(/```[\s\S]*?```/g, '')
  for (const term of ['distribution', 'bundle', 'preset', 'roster', 'patch', 'scaffold', 'host row', 'six axes', 'pack']) {
    assert.doesNotMatch(opening, new RegExp(`\\b${term}\\b`, 'i'), `README opening contains internal term: ${term}`)
  }
})

test('the README keeps the status anchor and the manual pointer', () => {
  assert.match(README, /^## Status$/m, 'README must keep the ## Status heading')
  assert.match(README, /_dist\/安装手册\.md/, 'README must link the generated manual')
})
