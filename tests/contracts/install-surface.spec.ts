import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../helpers/run.mjs'

const read = (rel: string): string => fs.readFileSync(path.join(ROOT, rel), 'utf8')
const README = read('packages/bizsim-pack/README.md')
const MANUAL = read('_dist/安装手册.md')

/** The text of one `## ` section, without its heading. */
function section(text: string, heading: string): string {
  const start = text.indexOf(heading)
  assert.ok(start >= 0, `missing section: ${heading}`)
  const rest = text.slice(start + heading.length)
  const end = rest.search(/\n## /)
  return end < 0 ? rest : rest.slice(0, end)
}

/** The first fenced code block of a section. */
function firstBlock(text: string): string {
  const open = text.indexOf('```')
  assert.ok(open >= 0, 'section has no code block')
  const close = text.indexOf('```', open + 3)
  return text.slice(open, close)
}

test('README opens its install section with the three host commands', () => {
  const body = section(README, '## Install (')
  const block = firstBlock(body)
  const order = ['--from-default-profile web', 'dsh plugin --profile', 'dsh --profile bizsim --port']
  let at = -1
  for (const command of order) {
    const index = block.indexOf(command)
    assert.ok(index > at, `${command} is missing or out of order in the first block`)
    at = index
  }
  assert.equal(/\bbsim\b/.test(block), false, 'a bsim command appears before the product opens')
})

test('README presents bsim setup as optional and documents the market steps', () => {
  const body = section(README, '## Install (')
  assert.match(body, /not required to start/i)
  assert.match(body, /Discover/)
  assert.match(body, /market-index\.json/)
  assert.match(body, /index source/i)
})

test('the generated manual follows the same shape', () => {
  const install = section(MANUAL, '## 四、安装')
  assert.match(firstBlock(install), /--from-default-profile web/)
  // Across the manual the profile/install/start order is the contract.
  const order = ['--from-default-profile web', 'dsh plugin --profile bizsim add', 'dsh --profile bizsim --port']
  let at = -1
  for (const command of order) {
    const index = MANUAL.indexOf(command)
    assert.ok(index > at, `${command} is missing or out of order in the manual`)
    at = index
  }
  assert.match(install, /不是启动的前提/)
  assert.match(MANUAL, /发现|索引源/)
})
