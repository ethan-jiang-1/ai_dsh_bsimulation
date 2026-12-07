import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { checkLanguageDiscipline, languageDisciplineProblems } from '../../../checks/gates/language-discipline.mjs'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..')

void test('live repository passes language-discipline gate', () => {
  const res = checkLanguageDiscipline(ROOT)
  assert.equal(res.ok, true, res.errors.join('; '))
})

void test('languageDisciplineProblems rejects new .mjs files, stale legacy entries, and unauthorized permanent paths', () => {
  const baseline = {
    format: 1,
    permanentJs: [
      'packages/bizsim-pack/scripts/bsim/cli.mjs',
      'packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs',
    ],
    permanentSh: ['tools/dev/env.sh'],
    legacy: ['checks/gates/root.mjs', 'tests/lib/old.spec.mjs'],
  }

  const live = [
    ...baseline.permanentJs,
    ...baseline.permanentSh,
    ...baseline.legacy,
  ]
  assert.deepEqual(languageDisciplineProblems(live, baseline), [])

  const withNewMjs = languageDisciplineProblems([...live, 'tools/new-helper.mjs'], baseline)
  assert.match(withNewMjs.join('\n'), /new non-TypeScript file is forbidden \(tools\/new-helper\.mjs\)/)

  const withNewTestMjs = languageDisciplineProblems([...live, 'tests/lib/new-case.spec.mjs'], baseline)
  assert.match(withNewTestMjs.join('\n'), /new non-TypeScript file is forbidden \(tests\/lib\/new-case\.spec\.mjs\)/)

  const staleLegacy = languageDisciplineProblems(
    live.filter(rel => rel !== 'tests/lib/old.spec.mjs'),
    baseline,
  )
  assert.match(staleLegacy.join('\n'), /stale legacy entry tests\/lib\/old\.spec\.mjs no longer exists/)

  const badPerm = languageDisciplineProblems(
    [...live, 'tools/dev/bad.mjs'],
    { ...baseline, permanentJs: [...baseline.permanentJs, 'tools/dev/bad.mjs'] },
  )
  assert.match(badPerm.join('\n'), /unauthorized permanentJs entry tools\/dev\/bad\.mjs/)
})

void test('checkLanguageDiscipline fails in an isolated root when an untracked .mjs appears', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-lang-disc-'))
  try {
    fs.mkdirSync(path.join(tmp, 'checks/quality'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/scripts/bsim'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'packages/bizsim-pack/scaffold/templates/run/bin'), { recursive: true })
    fs.mkdirSync(path.join(tmp, 'tools/dev'), { recursive: true })

    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/scripts/bsim/cli.mjs'), '// cli\n')
    fs.writeFileSync(path.join(tmp, 'packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs'), '// bin\n')
    fs.writeFileSync(path.join(tmp, 'tools/dev/env.sh'), '#!/usr/bin/env bash\n')
    fs.writeFileSync(
      path.join(tmp, 'checks/quality/mjs-legacy-baseline.json'),
      JSON.stringify({
        format: 1,
        permanentJs: [
          'packages/bizsim-pack/scripts/bsim/cli.mjs',
          'packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs',
        ],
        permanentSh: ['tools/dev/env.sh'],
        legacy: [],
      }),
    )
    assert.deepEqual(checkLanguageDiscipline(tmp), { ok: true, errors: [] })

    fs.writeFileSync(path.join(tmp, 'tools/rogue.mjs'), 'export const x = 1\n')
    const fail = checkLanguageDiscipline(tmp)
    assert.equal(fail.ok, false)
    assert.match(fail.errors.join('\n'), /new non-TypeScript file is forbidden \(tools\/rogue\.mjs\)/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
