import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  PERMANENT_JS_EXCEPTIONS,
  PERMANENT_SH_EXCEPTIONS,
  checkLanguageDiscipline,
  languageDisciplineProblems,
} from '../../../checks/gates/language-discipline.ts'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

test('live repository passes language-discipline gate', () => {
  const res = checkLanguageDiscipline(ROOT)
  assert.equal(res.ok, true, res.errors.join('; '))
})

test('languageDisciplineProblems rejects new .mjs files, revived legacy lists, and unauthorized permanent paths', () => {
  const baseline = {
    format: 1,
    permanentJs: [
      'packages/bizsim-pack/scripts/bsim/cli.mjs',
      'packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs',
    ],
    permanentSh: ['tools/dev/env.sh'],
    legacy: [] as string[],
  }

  const live = [...baseline.permanentJs, ...baseline.permanentSh]
  assert.deepEqual(languageDisciplineProblems(live, baseline), [])

  const withNewMjs = languageDisciplineProblems([...live, 'tools/new-helper.mjs'], baseline)
  assert.match(withNewMjs.join('\n'), /new non-TypeScript file is forbidden \(tools\/new-helper\.mjs\)/)

  const withNewTestMjs = languageDisciplineProblems([...live, 'tests/lib/new-case.spec.mjs'], baseline)
  assert.match(withNewTestMjs.join('\n'), /new non-TypeScript file is forbidden \(tests\/lib\/new-case\.spec\.mjs\)/)

  // The legacy list is retired with the node:test fork: reviving it is red.
  const revivedLegacy = languageDisciplineProblems(live, { ...baseline, legacy: ['tests/lib/old.spec.mjs'] })
  assert.match(revivedLegacy.join('\n'), /legacy entries are retired/)

  const badPerm = languageDisciplineProblems(
    [...live, 'tools/dev/bad.mjs'],
    { ...baseline, permanentJs: [...baseline.permanentJs, 'tools/dev/bad.mjs'] },
  )
  assert.match(badPerm.join('\n'), /unauthorized permanentJs entry tools\/dev\/bad\.mjs/)
})

test('checkLanguageDiscipline fails in an isolated root when an untracked .mjs appears', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-lang-disc-'))
  try {
    for (const rel of [...PERMANENT_JS_EXCEPTIONS, ...PERMANENT_SH_EXCEPTIONS]) {
      const abs = path.join(tmp, rel)
      fs.mkdirSync(path.dirname(abs), { recursive: true })
      fs.writeFileSync(abs, rel.endsWith('.sh') ? '#!/usr/bin/env bash\n' : '// entry\n')
    }
    assert.deepEqual(checkLanguageDiscipline(tmp), { ok: true, errors: [] })

    fs.writeFileSync(path.join(tmp, 'tools/rogue.mjs'), 'export const x = 1\n')
    const fail = checkLanguageDiscipline(tmp)
    assert.equal(fail.ok, false)
    assert.match(fail.errors.join('\n'), /new non-TypeScript file is forbidden \(tools\/rogue\.mjs\)/)
    fs.rmSync(path.join(tmp, 'tools/rogue.mjs'))

    fs.mkdirSync(path.join(tmp, 'checks/quality'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'checks/quality/mjs-legacy-baseline.json'), '{}')
    const retired = checkLanguageDiscipline(tmp)
    assert.equal(retired.ok, false)
    assert.match(retired.errors.join('\n'), /retired baseline.*must not be recreated/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
