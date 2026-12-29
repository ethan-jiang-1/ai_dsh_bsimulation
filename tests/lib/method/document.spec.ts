import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  parseDocument,
  keyLines,
  labeledLines,
  tableRows,
  registerRows,
  splitRow,
} from '../../../packages/bizsim-pack/src/lib/document.ts'
import * as mdModule from '../../../packages/bizsim-pack/src/lib/md.ts'
import { errorMessage } from '../../../checks/gates/lib.ts'
import { hasLine, hasSection, sectionBody, sectionTable, topHeaderValue, headerValue } from '../../../packages/bizsim-pack/src/lib/md.ts'

test('G1/G2: a BOM and CRLF read as one document', () => {
  const doc = parseDocument('\uFEFF# T\r\n\r\n## A\r\n\r\nbody\r\n')
  assert.equal(doc.issues.length, 0)
  assert.equal(doc.sections.length, 1)
  assert.equal(doc.sections[0]!.name, 'A')
})

test('G4: an unclosed fence fails the read and names the rule', () => {
  const text = '## A\n\n```\n## B\n'
  assert.equal(parseDocument(text).issues[0]!.rule, 'G4')
  assert.throws(() => hasSection(text, 'A'), /G4/)
})

test('G7: a section name compares trimmed, collapsed, case-insensitively', () => {
  assert.equal(sectionBody('## Readiness  Summary\n\nok\n', 'readiness summary'), 'ok')
})

test('G8: duplicate sibling headings fail every structural read, and flat lookup rejects cross-parent ambiguity', () => {
  const text = '## Run posture\n\n| field | value |\n|---|---|\n| family | x |\n\n'
    + '## Run posture\n\n| field | value |\n|---|---|\n| family | y |\n\n## Objective\n\nok\n'
  assert.equal(parseDocument(text).issues.length, 0)
  assert.throws(() => sectionTable(text, 'Run posture'), /G8/)
  assert.throws(() => sectionBody(text, 'Objective'), /G8/)
  assert.throws(() => hasSection(text, 'Objective'), /G8/)
  assert.throws(() => hasLine(text, 'ok'), /G8/)

  const crossParent = '## Risks\n\n### Details\n\n1\n\n## Actions\n\n### Details\n\n2\n'
  assert.equal(sectionBody(crossParent, 'Risks'), '### Details\n\n1')
  assert.throws(() => sectionBody(crossParent, 'Details'), /G8/)

  const dupSub = '## Risks\n\n### Details\n\n1\n\n## Actions\n\n### Details\n\n2\n\n### Details\n\n3\n'
  assert.throws(() => sectionBody(dupSub, 'Risks'), /G8/)
})

test('G9: a fenced heading, table, or section body prose is not structure', () => {
  assert.equal(hasSection('```\n## Real\n```\n', 'Real'), false)
  const text = '## Run posture\n\n```\n| field | value |\n|---|---|\n| family | x |\n```\n'
  assert.equal(sectionTable(text, 'Run posture'), null)
  assert.equal(sectionBody('## Consensus\n\n```\nTBD\n```\n', 'Consensus'), '')
  assert.equal(sectionBody('## Consensus\n\nReal call.\n\n```\nTBD\n```\n', 'Consensus'), 'Real call.')
})

test('G10: a table reads its header and escapes a pipe inside a cell', () => {
  const table = sectionTable('## T\n\n| a | b |\n|---|---|\n| x \\| y | 2 |\n', 'T')
  assert.deepEqual(table!.headers, ['a', 'b'])
  assert.deepEqual(table!.data, [['x \\| y', '2']])
})

test('G11: a short row fails the read and names the width', () => {
  assert.throws(() => sectionTable('## T\n\n| a | b |\n|---|---|\n| 1 |\n', 'T'), /G11/)
})

test('G12: a table without a delimiter row (including a lone pipe row) fails the read', () => {
  assert.throws(() => sectionTable('## T\n\n| a | b |\n| x | y |\n', 'T'), /G12/)
  assert.throws(() => sectionTable('## T\n\n| a | b |\n', 'T'), /G12/)
  assert.throws(() => tableRows(parseDocument('| D-001 | claim |\n')), /G12/)
})

test('G13: a second table in one section fails the read', () => {
  const text = '## T\n\n| a |\n|---|\n| 1 |\n\ntext\n\n| a |\n|---|\n| 2 |\n'
  assert.throws(() => sectionTable(text, 'T'), /G13/)
})

test('G6: a table under a subsection belongs to the subsection, not its parent', () => {
  const text = '## Basis Items\n\n| a |\n|---|\n| 1 |\n\n### Conflict\n\n| a |\n|---|\n| 2 |\n'
  const doc = parseDocument(text)
  assert.equal(doc.byName.get('basis items')!.tables.length, 1)
  assert.equal(doc.byName.get('conflict')!.tables.length, 1)
})

test('G14/G15/G16: header keys are case-insensitive, scoped, and unique', () => {
  assert.equal(topHeaderValue('- Outcome_Kind: accept\n\n## A\n', 'outcome_kind'), 'accept')
  assert.equal(headerValue('validation_verdict: pass\n\n## Hook results\n', 'Validation_Verdict'), 'pass')
  assert.equal(topHeaderValue('- x: 1\n\n## A\n\n- y: 2\n', 'z'), null)
  assert.equal(headerValue('- x: 1\n\n## A\n\n- y: 2\n', 'z'), null)
  assert.throws(() => topHeaderValue('- x: 1\n\n## A\n\n- y: 2\n', 'y'), /G16/)
  assert.throws(() => headerValue('- x: 1\n\n## A\n\n- y: 2\n', 'y'), /G16/)
  assert.throws(() => headerValue('# V\n\n## Notes\n\nvalidation_verdict: pass\n', 'validation_verdict'), /G16/)
  assert.throws(() => topHeaderValue('- x: 1\n- X: 2\n', 'x'), /G15/)
  assert.throws(() => headerValue('validation_verdict: pass\nValidation_Verdict: fail\n', 'validation_verdict'), /G15/)
  assert.throws(() => headerValue('validation_verdict: pass\n\n## Notes\n\nvalidation_verdict: fail\n', 'validation_verdict'), /G16/)
  assert.throws(() => topHeaderValue('- outcome_kind: adopted\n\n## Notes\n\n- outcome_kind: stopped\n', 'outcome_kind'), /G16/)
  assert.equal(
    topHeaderValue('Note: intro remark one.\nNote: intro remark two.\n- outcome_kind: adopted\n\n## A\n', 'outcome_kind'),
    'adopted',
    'plain intro prose with colons must not poison unrelated header keys',
  )
  assert.throws(() => topHeaderValue('Note: one\nNote: two\n\n## A\n', 'note'), /G15/)
  assert.equal(topHeaderValue('```\n- x: 1\n```\n', 'x'), null)
})

test('G4/G8/G11/G12/G13/G15: every public query fails closed on structural violations', () => {
  assert.equal('has' in mdModule, false, 'retired md.has() must not remain exported')
  assert.throws(() => registerRows(parseDocument('## S\n\n| id | v |\n|---|---|\n| B-1 |\n'), /^B-\d+$/), /G11/)
  assert.throws(() => tableRows(parseDocument('| id | v |\n|---|---|\n| B-1 |\n')), /G11/)
  assert.throws(() => tableRows(parseDocument('| id | v |\n| B-1 | ok |\n')), /G12/)
  assert.throws(() => tableRows(parseDocument('| a |\n|---|\n| 1 |\n\ntext\n\n| a |\n|---|\n| 2 |\n')), /G13/)
  assert.throws(() => registerRows(parseDocument('## S\n\n| id |\n|---|\n| B-1 |\n\n## S\n\n| id |\n|---|\n| B-2 |\n'), /^B-\d+$/), /G8/)
  assert.throws(() => registerRows(parseDocument('```md\n| id |\n|---|\n| B-1 |\n'), /^B-\d+$/), /G4/)

  const badSectionTable = '## Core conclusion\n\nText.\n\n| a | b |\n|---|---|\n| 1 |\n'
  assert.throws(() => sectionBody(badSectionTable, 'Core conclusion'), /G11/)
  assert.throws(() => hasSection(badSectionTable, 'Core conclusion'), /G11/)
  assert.throws(() => hasLine(badSectionTable, 'Text'), /G11/)
  assert.throws(() => keyLines(parseDocument(badSectionTable)), /G11/)
  assert.throws(() => labeledLines(parseDocument(badSectionTable)), /G11/)
  assert.throws(() => topHeaderValue(`- outcome_kind: adopted\n\n${badSectionTable}`, 'outcome_kind'), /G11/)

  assert.throws(() => labeledLines(parseDocument('# Brief\n\n- Run: a\n- run: b\n')), /G15/)
  assert.throws(() => labeledLines(parseDocument('## Brief\n\n- Decision question: a\n- decision question: b\n')), /G15/)
  assert.throws(() => keyLines(parseDocument('- run_id: a\n- Run_Id: b\n')), /G15/)
  assert.throws(() => keyLines(parseDocument('## Details\n\n- run_id: a\n- Run_Id: b\n')), /G15/)
  assert.deepEqual(
    labeledLines(parseDocument('# Brief\n\n- Decision question: expand?\n```\n- Hidden: no\n```\n')),
    [{ label: 'Decision question', value: 'expand?', section: null }],
  )
  assert.throws(() => labeledLines(parseDocument('```\n- Decision question: x\n')), /G4/)
})

test('the grammar names its rule id for every malformed document', () => {
  const cases: Array<[string, () => void]> = [
    ['G4', () => hasSection('## A\n\n```\n## B\n', 'A')],
    ['G8', () => sectionTable('## Run posture\n\n| field | value |\n|---|---|\n| family | x |\n\n'
      + '## Run posture\n\n| field | value |\n|---|---|\n| family | y |\n', 'Run posture')],
    ['G11', () => sectionTable('## T\n\n| a | b |\n|---|---|\n| 1 |\n', 'T')],
    ['G12', () => sectionTable('## T\n\n| a | b |\n| 1 | 2 |\n', 'T')],
    ['G13', () => sectionTable('## T\n\n| a |\n|---|\n| 1 |\n\ntext\n\n| a |\n|---|\n| 2 |\n', 'T')],
    ['G15', () => topHeaderValue('- x: 1\n- X: 2\n', 'x')],
  ]
  for (const [rule, read] of cases) {
    try {
      read()
      assert.fail(`${rule} case did not fail`)
    } catch (error) {
      const grammar = error as { rule?: string }
      assert.equal(grammar.rule, rule, errorMessage(error))
    }
  }
})

test('G16: key lines name their scope, and a fenced one is not a key line', () => {
  const text = '- question: viable\n\n## Details\n\n- owner: lead\n\n```\n- note: ignored\n```\n'
  const rows = keyLines(parseDocument(text))
  assert.deepEqual(rows.map(row => [row.key, row.value, row.section]), [
    ['question', 'viable', null],
    ['owner', 'lead', 'details'],
  ])
})

test('a level-1 heading ends a level-2 section', () => {
  assert.equal(sectionBody('## Open gaps\n\n# Appendix\n\nnone\n', 'Open gaps'), '')
  assert.equal(
    sectionTable('## T\n\n| a |\n|---|\n| 1 |\n\n# Appendix\n\n| b |\n|---|\n| 2 |\n', 'T')!.data.length,
    1,
    'an appendix table after a level-1 heading is not the section table',
  )
  assert.equal(
    sectionBody('## Basis Items\n\n| a |\n|---|\n| 1 |\n\n# Appendix\n\nprose\n', 'Basis Items')!.includes('prose'),
    false,
  )
})

test('a cell ending in an escaped pipe keeps the pipe', () => {
  assert.deepEqual(splitRow('| a | b \\|'), ['a', 'b \\|'])
  assert.deepEqual(splitRow('| a | b |'), ['a', 'b'])
  assert.deepEqual(splitRow('| a | b \\\\|'), ['a', 'b \\\\'], 'an escaped backslash leaves a real trailing pipe')
})

test('a mid-row escaped backslash leaves a real separator', () => {
  assert.deepEqual(splitRow(String.raw`| a | b \\| c |`), ['a', String.raw`b \\`, 'c'])
  assert.deepEqual(splitRow(String.raw`| a | b \\| c \\|`), ['a', String.raw`b \\`, String.raw`c \\`])
})

test('an unclosed HTML comment fails the read naming G21', () => {
  const text = '## T\n\n<!--\n## Hidden\n'
  assert.equal(parseDocument(text).issues[0]!.rule, 'G21')
  assert.throws(() => hasSection(text, 'T'), /G21/)
})

test('a commented-out heading is invisible to G8 and table ownership', () => {
  assert.equal(hasSection('<!--\n## Basis Items\n-->\n', 'Basis Items'), false)
  const text = '## T\n\n<!--\n## Notes\n-->\n\n| a |\n|---|\n| 1 |\n'
  assert.equal(hasSection(text, 'Notes'), false, 'a commented heading is not a section')
  assert.equal(sectionTable(text, 'T')!.data.length, 1, 'the commented heading does not steal the table')
  assert.doesNotThrow(() => sectionTable(text, 'T'))
})

test('a required section is not satisfied by a deeper heading', () => {
  assert.equal(hasSection('### Basis Items\n\n| a |\n|---|\n| 1 |\n', 'Basis Items'), false)
  assert.equal(sectionTable('### Basis Items\n\n| a |\n|---|\n| 1 |\n', 'Basis Items'), null)
})

test('parseDocument preserves tables after commented pipe lines and rejects G11 mismatched delimiter widths', () => {
  const afterCommentedPipe = [
    '## Basis Items',
    '',
    '<!-- old table',
    '| fake | col | -->',
    '| a | b |',
    '|---|---|',
    '| 1 | 2 |',
  ].join('\n')
  const table = sectionTable(afterCommentedPipe, 'Basis Items')
  assert.ok(table, 'table immediately following commented pipe line must remain visible')
  assert.deepEqual(table.headers, ['a', 'b'])
  assert.deepEqual(table.data, [['1', '2']])

  // A second real table after a commented pipe line still triggers G13.
  const twoTables = [
    '## Basis Items',
    '',
    '| a | b |',
    '|---|---|',
    '| 1 | 2 |',
    '<!-- | fake | -->',
    '| c | d |',
    '|---|---|',
    '| 3 | 4 |',
  ].join('\n')
  assert.throws(() => sectionTable(twoTables, 'Basis Items'), /G13/)

  // Delimiter row width mismatch must fail with G11.
  const shortDelim = '## Basis Items\n\n| a | b |\n|---|\n| 1 | 2 |\n'
  assert.throws(() => sectionTable(shortDelim, 'Basis Items'), /G11/)
  const wideDelim = '## Basis Items\n\n| a | b |\n|---|---|---|\n| 1 | 2 |\n'
  assert.throws(() => sectionTable(wideDelim, 'Basis Items'), /G11/)
})

test('parseDocument ignores single-line inline triple-backtick code span while still gating unclosed multiline fences', () => {
  const inline = parseDocument('```foo```\nhello\n')
  assert.deepEqual(inline.issues, [])
  assert.equal(inline.fences[0], false)
  assert.equal(inline.fences[1], false)

  const tildeInline = parseDocument('~~~bar~~~\n')
  assert.equal(tildeInline.issues.some(i => i.rule === 'G4'), true)

  const validFence = parseDocument('```json\n{"a":1}\n```\n')
  assert.deepEqual(validFence.issues, [])
  assert.equal(validFence.fences[1], true)
})

test('markdown comment, header, and duplicate-heading grammar fail closed symmetrically', () => {
  for (const doc of [
    'Note: ` <!--\n## Core conclusion\nForged inside comment\n-->\n',
    '<!--\n`` `-->`\n## Core conclusion\nForged inside comment\n-->\n',
  ]) {
    assert.deepEqual(parseDocument(doc).issues, [])
    assert.equal(sectionBody(doc, 'Core conclusion'), null)
  }
  assert.throws(() => headerValue('## Empty\n# Title\n- outcome_kind: adopted\n', 'outcome_kind'), /G16/)
  assert.throws(() => headerValue('# Top\n- outcome_kind: adopted\n## Body\ntext\n# Footer\n- outcome_kind: rejected\n', 'outcome_kind'), /G16/)
  assert.throws(() => sectionBody('# Doc\n## Intro\n### Core conclusion\ndecoy\n## Core conclusion\nreal\n', 'Core conclusion'), /G8/)
  assert.throws(() => sectionBody('# Doc\n## Core conclusion\nreal\n## Intro\n### Core conclusion\ndecoy\n', 'Core conclusion'), /G8/)
})

