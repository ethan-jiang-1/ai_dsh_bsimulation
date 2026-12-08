import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { repoRoot } from '../../../checks/gates/lib.ts'
import { checkOpenSpec, cliVersionWarning, declaredCliVersion } from '../../../checks/gates/openspec.ts'

const root = repoRoot()

function pin(manifest: Record<string, unknown>): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cli-pin-'))
  fs.writeFileSync(path.join(tmp, 'package.json'), JSON.stringify(manifest), 'utf8')
  return tmp
}

test('the CLI version warning is derived from package.json', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')) as {
    devDependencies: Record<string, string>
  }
  const exact = pin({ devDependencies: { '@fission-ai/openspec': '2.1.1' } })
  const range = pin({ devDependencies: { '@fission-ai/openspec': '~2.1.1' } })
  const caret = pin({ devDependencies: { '@fission-ai/openspec': '^2.1.1' } })
  const none = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-cli-pin-'))
  try {
    assert.equal(declaredCliVersion(root), manifest.devDependencies['@fission-ai/openspec'])
    assert.equal(cliVersionWarning(exact, '2.1.1'), null)
    assert.match(cliVersionWarning(exact, '1.14.3') ?? '', /expected 2\.1\.1 from package\.json/)
    assert.equal(cliVersionWarning(range, '2.1.4'), null)
    assert.match(cliVersionWarning(range, '2.2.0') ?? '', /expected 2\.1\.1 from package\.json/)
    assert.equal(cliVersionWarning(caret, '2.2.0'), null)
    assert.match(cliVersionWarning(caret, '3.0.0') ?? '', /expected 2\.1\.1 from package\.json/)
    assert.match(cliVersionWarning(none, '2.1.1') ?? '', /does not declare @fission-ai\/openspec/)
  } finally {
    for (const dir of [exact, range, caret, none]) fs.rmSync(dir, { recursive: true, force: true })
  }
})

test('checkOpenSpec fails when the project schema does not validate', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-schema-gate-'))
  try {
    fs.mkdirSync(path.join(tmp, 'openspec/schemas/bizsim'), { recursive: true })
    fs.writeFileSync(path.join(tmp, 'openspec/schemas/bizsim/schema.yaml'), 'name: [unclosed\n', 'utf8')
    fs.symlinkSync(path.join(root, 'node_modules'), path.join(tmp, 'node_modules'), 'dir')

    const result = checkOpenSpec(tmp)
    assert.equal(result.ok, false)
    assert.match(result.errors.join('; '), /schema validate bizsim failed/)
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true })
  }
})
