import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { bsim } from '../helpers/run.ts'

/** The `uninstall/clean --json` output this suite reads. */
interface UninstallOutput {
  legacyRows: boolean
  setupRecord: string
  rowsRemoved: string[]
  rowsKept: string[]
  pluginRemoveCommand: string
}

const HEADER = `# Your patch layer for this dsh profile, applied after every bundle layer:
# a top-level YAML array of loader patch entries (id-targeted config
# overrides, disables, and insert lists; \`!!js\` expressions allowed).`

function record(home: string, _docs: string) {
  return {
    schema: 2,
    profiles: {
      bizsim: {
        home,
        profile: 'bizsim',
        cli: path.join(home, 'profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs'),
        installSpec: 'already-installed',
        port: 3132,
        pack: { name: 'dsh-bizsim-pack', version: '0.3.0', digest: 'a'.repeat(64) },
      },
    },
  }
}

function temp() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-uninstall-'))
  const home = path.join(root, 'home')
  const profile = path.join(home, 'profiles/bizsim')
  const docs = path.join(home, 'workspace-documents')
  fs.mkdirSync(profile, { recursive: true })
  fs.writeFileSync(path.join(profile, 'package.json'), JSON.stringify({
    name: 'dsh-profile-bizsim',
    private: true,
    dsh: { profile: { bundles: ['@deepseek-ai/dsh-base', '@deepseek-ai/dsh-web-app', 'dsh-bizsim-pack'] } },
  }, null, 2))
  const rows = [
    `- id: workspace-controller\n  name: '@deepseek-ai/dsh-api-workspace-controller'\n  config:\n    documentsDirectory: ${JSON.stringify(docs)}`,
    '- id: agent-preset-registry\n  name: \'@deepseek-ai/dsh-agent-preset-registry\'\n  config:\n    default: lead',
    '- id: locale\n  name: \'@deepseek-ai/dsh-client-locale\'\n  config:\n    preference: zh',
    '- id: ui-trajectory\n  disabled: true',
  ]
  fs.writeFileSync(path.join(profile, 'cordis.patch.yml'), `${HEADER}\n\n${rows.join('\n\n')}\n`)
  fs.mkdirSync(path.join(home, 'bizsim'), { recursive: true })
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), `${JSON.stringify(record(home, docs), null, 2)}\n`)
  return { root, home, profile, docs, patch: path.join(profile, 'cordis.patch.yml') }
}

function readPatch(file: string): string {
  return fs.readFileSync(file, 'utf8')
}

test('uninstall removes only the setup record and leaves the profile patch byte-identical', () => {
  const { home, profile, patch } = temp()
  const before = readPatch(patch)
  const result = bsim(['uninstall', '--home', home, '--profile', 'bizsim', '--json'])
  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout) as UninstallOutput
  assert.equal(output.legacyRows, false)
  assert.equal(output.setupRecord, 'removed')
  assert.equal(readPatch(patch), before, 'the default uninstall edited the profile patch')
  assert.equal(fs.existsSync(path.join(home, 'bizsim/setup.json')), false)
  assert.equal(fs.existsSync(profile), true)
})

test('uninstall --legacy-rows removes exactly the rows 0.3.x wrote', () => {
  const { home, patch } = temp()
  const result = bsim(['uninstall', '--home', home, '--profile', 'bizsim', '--legacy-rows', '--json'])
  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout) as UninstallOutput
  assert.deepEqual(output.rowsRemoved.sort(), ['agent-preset-registry', 'locale', 'ui-trajectory', 'workspace-controller'])
  assert.deepEqual(output.rowsKept, [])
  const after = readPatch(patch)
  assert.match(after, /# Your patch layer for this dsh profile/)
  assert.doesNotMatch(after, /id: workspace-controller|id: agent-preset-registry|id: locale|id: ui-trajectory/)
  assert.equal(after.trimEnd().endsWith('[]'), true)
})

test('uninstall --legacy-rows keeps a row the user edited and names it', () => {
  const { home, docs, patch } = temp()
  const edited = path.join(docs, 'somewhere-else')
  fs.writeFileSync(patch, readPatch(patch).replace(docs, edited))
  const result = bsim(['uninstall', '--home', home, '--profile', 'bizsim', '--legacy-rows', '--json'])
  assert.equal(result.status, 0, result.stderr)
  const output = JSON.parse(result.stdout) as UninstallOutput
  assert.deepEqual(output.rowsRemoved.sort(), ['agent-preset-registry', 'locale', 'ui-trajectory'])
  assert.deepEqual(output.rowsKept, ['workspace-controller'])
  const after = readPatch(patch)
  assert.match(after, /id: workspace-controller/)
  assert.match(after, /somewhere-else/)
})

test('uninstall --legacy-rows keeps user-owned rows and is idempotent', () => {
  const { home, patch } = temp()
  fs.writeFileSync(patch, `${readPatch(patch)}\n- id: tool-web\n  name: '@deepseek-ai/dsh-tool-web'\n`)
  const first = bsim(['uninstall', '--home', home, '--profile', 'bizsim', '--legacy-rows', '--json'])
  assert.equal(first.status, 0, first.stderr)
  const afterFirst = readPatch(patch)
  assert.match(afterFirst, /id: tool-web/)
  const second = bsim(['uninstall', '--home', home, '--profile', 'bizsim', '--legacy-rows', '--json'])
  assert.equal(second.status, 0, second.stderr)
  assert.deepEqual((JSON.parse(second.stdout) as UninstallOutput).rowsRemoved, [])
  assert.equal(readPatch(patch), afterFirst)
})

test('uninstall leaves workspace runs and sessions alone', () => {
  const { root, home } = temp()
  const run = path.join(root, 'project/runs/case-kept')
  fs.mkdirSync(run, { recursive: true })
  fs.writeFileSync(path.join(run, 'state.json'), '{"kind":"kept"}\n')
  const result = bsim(['uninstall', '--home', home, '--profile', 'bizsim', '--json'])
  assert.equal(result.status, 0, result.stderr)
  assert.match((JSON.parse(result.stdout) as UninstallOutput).pluginRemoveCommand, /dsh plugin --profile bizsim remove dsh-bizsim-pack/)
  assert.equal(fs.readFileSync(path.join(run, 'state.json'), 'utf8'), '{"kind":"kept"}\n')
})

test('uninstall refuses the global home without --allow-global', () => {
  const global = path.join(os.homedir(), '.dsh')
  const result = bsim(['uninstall', '--home', global, '--profile', 'bizsim'], { DSH_HOME: '' })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /global DSH home/)
})

test('uninstall refuses a home nested inside the global DSH home', () => {
  const fakeHome = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-uninstall-nested-'))
  const nested = path.join(fakeHome, '.dsh', 'nested')
  fs.mkdirSync(nested, { recursive: true })
  const result = bsim(['uninstall', '--home', nested, '--profile', 'bizsim'], {
    HOME: fakeHome,
    DSH_HOME: '',
    BSIM_HOME: '',
  })
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /global DSH home/)
})

test('uninstall without --json prints the human report', () => {
  const { home } = temp()
  const result = bsim(['uninstall', '--home', home, '--profile', 'bizsim'])
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /profile patch: untouched/)
})

test('uninstall refuses a home that is a file', () => {
  const { root } = temp()
  const file = path.join(root, 'home-file')
  fs.writeFileSync(file, 'x')
  const result = bsim(['uninstall', '--home', file, '--profile', 'bizsim'])
  assert.notEqual(result.status, 0)
  assert.match(result.stderr, /not a directory/)
})

test('a failed setup-record removal leaves the profile patch byte-identical', () => {
  const { home, patch } = temp()
  const before = readPatch(patch)
  // A corrupt setup record makes removeSetup throw after reading the registry.
  fs.writeFileSync(path.join(home, 'bizsim/setup.json'), '{ not json\n')
  const result = bsim(['uninstall', '--home', home, '--profile', 'bizsim', '--legacy-rows', '--json'])
  assert.notEqual(result.status, 0, 'a corrupt setup record must fail the uninstall')
  assert.match(result.stderr, /invalid setup\.json/)
  assert.equal(readPatch(patch), before, 'the failed uninstall edited the user-owned profile patch')
  assert.equal(fs.readFileSync(path.join(home, 'bizsim/setup.json'), 'utf8'), '{ not json\n')
})
