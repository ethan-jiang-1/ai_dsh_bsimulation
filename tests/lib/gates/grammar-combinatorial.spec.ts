import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { parseDocument, findSection, scanStructure, splitRow } from '../../../packages/bizsim-pack/src/lib/document.ts'
import { runGate } from '../../../packages/bizsim-pack/src/lib/check.ts'
import { freshRun, writeBasis } from '../../helpers/run.ts'

/**
 * Combinatorial grammar properties across the interacting constructs the
 * previous line-scanner treated independently: fenced code, HTML comments,
 * inline backtick code, headings, escaped pipes, and tables.
 */
function rulesOf(text: string) {
  return parseDocument(text).issues.map(issue => issue.rule).sort()
}

test('an HTML comment takes precedence over a fence marker inside it', () => {
  // A fence marker on a comment line is comment content, not a fence opener, so
  // neither an unclosed G4 nor a swallowed G21 is reported.
  assert.deepEqual(rulesOf('## S\n<!--\n```\n-->\n\nOk.\n'), [])
})

test('a fence inside a comment does not hide the comment close', () => {
  const doc = parseDocument('## S\n<!--\n```\nreal text\n-->\n')
  assert.deepEqual(doc.issues, [])
  // The line after --> is visible prose, not fenced.
  assert.equal(doc.fences[4], false)
})

test('inline backtick code does not open an HTML comment', () => {
  assert.deepEqual(rulesOf('## S\nUse `<!--` here.\n'), [])
  assert.deepEqual(rulesOf('## S\nUse `-->` here.\n'), [])
})

test('a comment marker inside a fence is literal, not a comment', () => {
  const doc = parseDocument('## S\n```\n<!-- not a comment -->\n```\n')
  assert.deepEqual(doc.issues, [])
  assert.equal(doc.comments[2], false, 'a fenced comment marker must not open G21')
  assert.equal(doc.fences[2], true, 'the line is fenced')
})

test('an unclosed comment and an unclosed fence still fail independently', () => {
  assert.deepEqual(rulesOf('## S\n<!--\n'), ['G21'])
  assert.deepEqual(rulesOf('## S\n```\n'), ['G4'])
})

test('a comment and a fence on adjacent lines close independently', () => {
  assert.deepEqual(rulesOf('## S\n<!-- c -->\n```\n```\n'), [])
})

test('an inline-code comment marker inside a table cell is not a comment', () => {
  const doc = parseDocument('## S\n| a | b |\n|---|---|\n| x \\| y | `<!--` |\n')
  assert.deepEqual(doc.issues, [])
  const section = findSection(doc, 'S')
  assert.ok(section, 'the heading is visible')
  assert.equal(section.tables.length, 1, 'the table is visible')
  assert.deepEqual(section.tables[0]?.data[0], ['x \\| y', '`<!--`'])
})

test('a heading and its table inside a comment-wrapped fence do not satisfy a gate', () => {
  const run = freshRun()
  writeBasis(run)
  const file = path.join(run, 'basis/BASIS.md')
  const original = fs.readFileSync(file, 'utf8')
  const wrapped = original.replace(
    '## Basis Items\n',
    '<!--\n```\n## Basis Items\n',
  ).replace('## Readiness Summary\n', '```\n-->\n## Readiness Summary\n')
  fs.writeFileSync(file, wrapped, 'utf8')
  const result = runGate(run, 'basis')
  assert.equal(result.ok, false, 'a comment-wrapped Basis Items table satisfied the basis gate')
})

test('the combinatorial cases parse without phantom G4/G21', () => {
  const cases = [
    '## S\n<!-- a\n```\nb\n```\n-->\n',
    '## S\n`<!--` `-->`\n',
    '## S\n<!-- ``` -->\n',
    '## S\n```\n<!--\n```\n',
    '## S\n| a | b |\n|---|---|\n| `<!--` | \\| |\n',
  ]
  for (const text of cases) {
    assert.deepEqual(rulesOf(text), [], `unexpected issues for: ${JSON.stringify(text)}`)
  }
})

test('multiline comment reopen on closing line and fence line with trailing text stay invisible', () => {
  const reopenDoc = parseDocument('<!-- start\nend --> <!-- hidden\n## Secret Heading\n-->\n')
  assert.deepEqual(reopenDoc.issues, [])
  assert.deepEqual(reopenDoc.sections.map(s => s.name), [])

  // Boundary: a real heading after a clean close on the same line stays visible,
  // and unclosed trailing reopen still reports G21.
  const unclosedReopen = parseDocument('<!-- start\nend --> <!-- still open\n')
  assert.deepEqual(unclosedReopen.issues.map(i => i.rule), ['G21'])

  const fenceDoc = parseDocument('```markdown\n```not-closing-has-info\n## Should Be Fenced\n```\n')
  assert.deepEqual(fenceDoc.issues, [])
  assert.deepEqual(fenceDoc.sections.map(s => s.name), [])

  // Boundary: closing fence with trailing spaces/tabs still closes cleanly.
  const trailingWsFence = parseDocument('```markdown\n```   \t\n## Visible After Fence\n')
  assert.deepEqual(trailingWsFence.issues, [])
  assert.deepEqual(trailingWsFence.sections.map(s => s.name), ['Visible After Fence'])
})

test('inlineCodeEnd matches only exact-length backtick runs', () => {
  const doc = parseDocument('<!-- `a ``` --> `\n## Should Be Hidden\n-->\n')
  assert.deepEqual(doc.issues, [])
  assert.deepEqual(doc.sections.map(s => s.name), [])

  // Table cells (G10) must not split on a pipe inside ``...`` when ``` appears inside.
  assert.deepEqual(splitRow('| ``a ``` | b`` | c |'), ['``a ``` | b``', 'c'])

  // Shorter backtick runs inside longer spans are also skipped until exact-length close.
  const shorterInside = parseDocument('<!-- ```a `` --> ```\n## Still Hidden\n-->\n')
  assert.deepEqual(shorterInside.issues, [])
  assert.deepEqual(shorterInside.sections.map(s => s.name), [])
})

// BUG-978 regression
test('scanStructure opens a fence starting after an HTML comment closes on the same line', () => {
  const doc = scanStructure(['<!-- c --> ```js', '## Hidden Inside Fence', '```', '## Visible'])
  assert.deepEqual(doc.issues, [])
  assert.equal(doc.fences[1], true, 'line after comment-close + fence-open must be fenced')
  assert.equal(doc.fences[3], false, 'line after closing fence must be visible')
})
