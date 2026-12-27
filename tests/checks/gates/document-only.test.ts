import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { test } from 'vitest'
import assert from 'node:assert/strict'
import {
  ALLOW,
  ERROR_SWALLOW_CEILINGS,
  MAX_PACK_LINT_ALLOW,
  checkDocumentOnly,
  collectErrorSwallowHits,
  scannedFiles,
  violationsIn,
  type ErrorSwallowKind,
} from '../../../checks/gates/document-only.ts'
import { parseTsSourceFile } from '../../../checks/gates/ts-ast.ts'
import { ROOT } from '../../helpers/run.ts'

test('a table-row scan in any src/lib module is named, including Probe P4 pipe regexes', () => {
  const source = "export function checkX(text) {\n  if (!text.split('\\n').some((l) => l.trim().startsWith('|'))) return;\n}\n"
  assert.match(violationsIn(source, 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /table-row scan/)
  assert.match(violationsIn("const cells = line.split('|');\n", 'packages/bizsim-pack/src/lib/decisions.ts').join('; '), /table-row scan/)
  assert.match(violationsIn('const cells = line.split(/\\|/);\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /table-row scan/)
  assert.match(violationsIn('if (/^\\|/.test(line)) {}\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /table-row scan/)
  assert.match(violationsIn('const ok = /^\\|\\s*DEC-\\d+\\s*\\|/.test(text);\n', 'packages/bizsim-pack/src/lib/gates/final.ts').join('; '), /table-row scan/)
  const p4FinalRegex = "const row = new RegExp(`^\\\\|\\\\s*${escape(id)}\\\\s*\\\\|`, 'm');\n"
  assert.match(violationsIn(p4FinalRegex, 'packages/bizsim-pack/src/lib/gates/final.ts').join('; '), /table-row scan/)
})

test('a heading or fence scan in any src/lib module is named', () => {
  assert.match(violationsIn('const H = /^##\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/)
  assert.match(violationsIn('const H = /^#{1,6}\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/gates/panel.ts').join('; '), /heading scan/)
  assert.match(violationsIn('const H = /^###\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/)
  assert.match(violationsIn('const H = /^#+\\s+(.+)$/;\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/)
  assert.match(violationsIn('if (line.startsWith("## ")) {}\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/)
  assert.match(violationsIn("const H = new RegExp('^##\\\\s');\n", 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /heading scan/)
  assert.match(violationsIn('if (line.startsWith("```")) {}\n', 'packages/bizsim-pack/src/lib/x.mjs').join('; '), /fence scan/)
})

test('a key-line, digest, or verdict regex, or uncontained raw case write in src/lib is named', () => {
  assert.match(violationsIn('const m = /^\\s*-\\s*([^:]+):\\s*(.*)$/.exec(line);\n', 'packages/bizsim-pack/src/lib/gates/panel.ts').join('; '), /key-line scan/)
  assert.match(violationsIn('const d = body.match(/^- brief_digest:\\s*([a-f0-9]{64})\\s*$/m);\n', 'packages/bizsim-pack/src/lib/brief-render.ts').join('; '), /key-line scan/)
  assert.match(violationsIn('const v = text.match(/validation_verdict:\\s*(\\S+)/i);\n', 'packages/bizsim-pack/src/lib/decisions.ts').join('; '), /verdict regex/)
  assert.match(violationsIn("fs.writeFileSync(file, 'x', 'utf8');\n", 'packages/bizsim-pack/src/lib/trace.ts').join('; '), /raw file write/)
  assert.match(violationsIn("fs.appendFileSync(file, 'x', 'utf8');\n", 'packages/bizsim-pack/src/lib/ledger.ts').join('; '), /raw file write/)
})

test('a structural has() needle is named', () => {
  assert.match(violationsIn("has(text, '## Core conclusion')", 'packages/bizsim-pack/src/lib/gates/x.mjs').join('; '), /structural has\(\)/)
})

test('bare key-line, fence, heading, table and raw-write variants are named', () => {
  const lib = (file: string): string => `packages/bizsim-pack/src/lib/${file}`
  const cases: ReadonlyArray<readonly [string, string]> = [
    ['/^- brief_digest:/.test(l)', 'key-line scan'],
    ['/^-\\s+status:/.test(l)', 'key-line scan'],
    ['/^\\s*[-*]\\s+(\\w+):/.exec(l)', 'key-line scan'],
    ['/^```/.test(l)', 'fence scan'],
    ['/^~~~/.test(l)', 'fence scan'],
    ['/^\\s*```/.test(l)', 'fence scan'],
    ['/^(#{1,6})\\s/.exec(l)', 'heading scan'],
    ['/^ {0,3}#{1,6} /.test(l)', 'heading scan'],
    ["l.startsWith('#')", 'heading scan'],
    ['/^\\s*\\|/.test(l)', 'table-row scan'],
    ["l[0]==='|'", 'table-row scan'],
    ["l.charAt(0)==='|'", 'table-row scan'],
    ["fs.promises.writeFile(f, 'x')", 'raw file write'],
    ["fsp.writeFile(f, 'x')", 'raw file write'],
    ["import {writeFileSync} from 'node:fs';", 'raw file write'],
    ['fs.createWriteStream(f)', 'raw file write'],
    ['fs.renameSync(a, b)', 'raw file write'],
  ]
  for (const [source, id] of cases) {
    assert.match(violationsIn(source, lib('gates/x.mjs')).join('; '), new RegExp(id), source)
  }
})

test('iterating a section body for content is allowed', () => {
  const source = "export function checkX(text) {\n  for (const line of text.split('\\n')) {\n    if (line.startsWith('- ')) continue;\n  }\n}\n"
  assert.deepEqual(violationsIn(source, 'packages/bizsim-pack/src/lib/gates/x.mjs'), [])
})

test('document-only scans all of src/lib with an empty allowlist', () => {
  assert.deepEqual(ALLOW, {})
  const files = scannedFiles(ROOT)
  assert.ok(files.some(rel => rel.endsWith('/decisions.ts')), 'must scan non-gate src/lib modules')
  assert.ok(files.some(rel => rel.endsWith('/gates/panel.ts')), 'must scan gate modules')
  assert.deepEqual(checkDocumentOnly(ROOT).errors, [])
})

test('a bare case read or write in any case-domain module fails no-raw-case-fs', () => {
  assert.match(
    violationsIn('fs.readFileSync(file);\n', 'packages/bizsim-pack/src/lib/gates/final.ts').join('; '),
    /no-raw-case-fs/,
  )
  assert.match(
    violationsIn('fs.readdirSync(dir);\n', 'packages/bizsim-pack/src/cockpit/process.ts').join('; '),
    /no-raw-case-fs/,
  )
  assert.match(
    violationsIn('fs.readFileSync(file);\n', 'packages/bizsim-pack/src/lib/ledger.ts').join('; '),
    /no-raw-case-fs/,
  )
  assert.match(
    violationsIn("import { readFileSync } from 'node:fs';\n", 'packages/bizsim-pack/scripts/bsim/commands/calc.ts').join('; '),
    /no-raw-case-fs/,
  )
  assert.match(
    violationsIn("import { readFileSync as r } from 'node:fs';\nr(file);\n", 'packages/bizsim-pack/scripts/bsim/commands/calc.ts').join('; '),
    /no-raw-case-fs/,
  )
  assert.match(
    violationsIn("import nodeFs from 'node:fs';\nnodeFs.symlinkSync(a, b);\n", 'packages/bizsim-pack/src/lib/gates/final.ts').join('; '),
    /no-raw-case-fs/,
  )
  assert.match(
    violationsIn("import fsp from 'node:fs/promises';\nfsp.rm(file);\n", 'packages/bizsim-pack/src/lib/gates/final.ts').join('; '),
    /no-raw-case-fs/,
  )
  assert.deepEqual(
    violationsIn('fs.readFileSync(file);\n', 'packages/bizsim-pack/scripts/bsim/commands/setup.ts'),
    [],
    'DSH-home/deployment domain modules are excluded from no-raw-case-fs',
  )
  assert.deepEqual(
    violationsIn('fs.readFileSync(file);\n', 'packages/bizsim-pack/src/lib/read.ts'),
    [],
    'case I/O kernel modules are excluded from no-raw-case-fs',
  )
  assert.deepEqual(
    violationsIn('const files = caseFiles(runDir);\nfiles.read(file);\n', 'packages/bizsim-pack/src/lib/gates/final.ts'),
    [],
    'the contained reader is the allowed channel',
  )
})

test('AST domain rules ignore comments and catch TOCTOU, destructive ambient defaults, duplicate predicates, and dev ports', () => {
  const commentOnly = "// fs.readFileSync(file)\n// line.split('|')\n// withPortBusy(3132)\nexport const ok = true;\n"
  assert.deepEqual(violationsIn(commentOnly, 'packages/bizsim-pack/src/lib/gates/final.ts'), [])

  const toctou = [
    'export function badWrite(p) {',
    '  if (fs.existsSync(p)) {',
    '    fs.writeFileSync(p, "x");',
    '  }',
    '}',
  ].join('\n')
  assert.match(
    violationsIn(toctou, 'packages/bizsim-pack/scripts/bsim/commands/setup.ts').join('; '),
    /no-exists-before-write-toctou/,
  )

  const destructive = [
    'export const wipe = {',
    '  destructive: true,',
    '  run() { return process.env.DSH_HOME || os.homedir(); },',
    '};',
  ].join('\n')
  assert.match(
    violationsIn(destructive, 'packages/bizsim-pack/scripts/bsim/commands/clean.ts').join('; '),
    /no-ambient-default-in-destructive-cli/,
  )
  const namedDestructive = 'export const clean = { run() { return process.env.DSH_HOME; } };\n'
  assert.match(
    violationsIn(namedDestructive, 'packages/bizsim-pack/scripts/bsim/commands/clean.ts').join('; '),
    /no-ambient-default-in-destructive-cli/,
  )
  const missingDestructiveFlag = 'export const clean = { usage: "bsim clean", run() { return 0; } };\n'
  assert.match(
    violationsIn(missingDestructiveFlag, 'packages/bizsim-pack/scripts/bsim/commands/clean.ts').join('; '),
    /destructive:\s*true/,
  )

  const rmdirToctou = 'function f(d) { if (fs.existsSync(d)) fs.rmdirSync(d); }\n'
  assert.match(
    violationsIn(rmdirToctou, 'packages/bizsim-pack/scripts/bsim/commands/setup.ts').join('; '),
    /no-exists-before-write-toctou/,
  )

  const devPort = 'await withPortBusy(3132, async () => {});\n'
  assert.match(
    violationsIn(devPort, 'tests/cli/some.e2e.mjs').join('; '),
    /no-hardcoded-dev-port-in-tests/,
  )
  assert.deepEqual(
    violationsIn('assert.match(readme, /3132/);\n', 'tests/contracts/readme-facts.spec.mjs'),
    [],
    'contract assertions in tests/contracts/ are not port bindings',
  )
})

test('line-level reasoned exemptions pass while unreasoned or stale exemptions fail', () => {
  const reasoned = [
    '// bizsim-lint-allow no-raw-case-fs: reads CLI-supplied external input path',
    "const raw = fs.readFileSync(externalPath, 'utf8');",
  ].join('\n')
  assert.deepEqual(
    violationsIn(reasoned, 'packages/bizsim-pack/scripts/bsim/commands/research.ts'),
    [],
  )

  const unreasoned = [
    '// bizsim-lint-allow no-raw-case-fs',
    "const raw = fs.readFileSync(externalPath, 'utf8');",
  ].join('\n')
  assert.match(
    violationsIn(unreasoned, 'packages/bizsim-pack/scripts/bsim/commands/research.ts').join('; '),
    /bizsim-lint-allow.*reason/i,
  )

  const stale = [
    '// bizsim-lint-allow no-raw-case-fs: no longer uses raw fs',
    'const data = caseFiles(runDir).read("basis/BASIS.md");',
  ].join('\n')
  assert.match(
    violationsIn(stale, 'packages/bizsim-pack/src/lib/research.ts').join('; '),
    /stale|unused/i,
  )
})

test('no-duplicate-exported-predicate flags duplicate is*/has* exports across modules', () => {
  const dup = violationsIn('', 'packages/bizsim-pack/src/lib/x.mjs', ALLOW, {
    extraSources: [
      { rel: 'packages/bizsim-pack/src/lib/a.mjs', source: 'export function isRunDir(x) { return Boolean(x); }\n' },
      { rel: 'packages/bizsim-pack/src/cockpit/b.mjs', source: 'export const isRunDir = (x) => Boolean(x);\n' },
    ],
  })
  assert.match(dup.join('; '), /no-duplicate-exported-predicate.*isRunDir/)
})

test('no-silent-error-collapse and no-unchecked-json-deref catch silent collapse and raw JSON derefs', () => {
  const silentCatch = 'function f() { try { return x(); } catch { return null; } }\n'
  assert.match(
    violationsIn(silentCatch, 'packages/bizsim-pack/src/lib/pack.ts').join('; '),
    /no-silent-error-collapse/,
  )

  const codeCheckedCatch = 'function f() { try { return x(); } catch (e) { if (e?.code === "ENOENT") return null; throw e; } }\n'
  assert.deepEqual(
    violationsIn(codeCheckedCatch, 'packages/bizsim-pack/src/lib/pack.ts'),
    [],
    'inspecting error.code before returning null passes no-silent-error-collapse',
  )

  const reasonedAllowCatch = [
    'function f() {',
    '  try { return x(); } catch {',
    '    // bizsim-lint-allow no-silent-error-collapse: best-effort cleanup when host socket already closed',
    '    return null;',
    '  }',
    '}',
  ].join('\n')
  assert.deepEqual(
    violationsIn(reasonedAllowCatch, 'packages/bizsim-pack/src/lib/pack.ts'),
    [],
    'reasoned line exemption passes no-silent-error-collapse',
  )

  const rawJsonDeref = 'function itemsOf(raw) { return JSON.parse(raw).items; }\n'
  assert.match(
    violationsIn(rawJsonDeref, 'packages/bizsim-pack/src/lib/pack.ts').join('; '),
    /no-unchecked-json-deref/,
  )

  const checkedJson = 'function parseOnly(raw) { const v = JSON.parse(raw); return v; }\n'
  assert.deepEqual(
    violationsIn(checkedJson, 'packages/bizsim-pack/src/lib/pack.ts'),
    [],
  )

  const mapCatch = 'function f() { try { return x(); } catch { return new Map(); } }\n'
  assert.match(
    violationsIn(mapCatch, 'packages/bizsim-pack/src/lib/pack.ts').join('; '),
    /no-silent-error-collapse/,
  )

  const partialTailCatch = 'function f() { try { return x(); } catch (e) { if (e instanceof GrammarError) return { unreadable: true }; return null; } }\n'
  assert.match(
    violationsIn(partialTailCatch, 'packages/bizsim-pack/src/lib/pack.ts').join('; '),
    /no-silent-error-collapse/,
  )

  const assignFallbackCatch = 'function f() { let version = 1; try { version = x(); } catch { version = 1; } return version; }\n'
  assert.match(
    violationsIn(assignFallbackCatch, 'packages/bizsim-pack/src/lib/pack.ts').join('; '),
    /no-silent-error-collapse/,
  )

  const multiStmtJsonDeref = 'function itemsOf(raw) { const data = JSON.parse(raw); return data.items; }\n'
  assert.match(
    violationsIn(multiStmtJsonDeref, 'packages/bizsim-pack/src/lib/pack.ts').join('; '),
    /no-unchecked-json-deref/,
  )

  const guardedMultiStmtJson = [
    'function itemsOf(raw) {',
    '  const data = JSON.parse(raw);',
    '  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("bad");',
    '  return data.items;',
    '}',
  ].join('\n')
  assert.deepEqual(
    violationsIn(guardedMultiStmtJson, 'packages/bizsim-pack/src/lib/pack.ts'),
    [],
  )
})

test('checkDocumentOnly enforces the monotonic MAX_PACK_LINT_ALLOW ceiling', () => {
  const debt = JSON.parse(
    fs.readFileSync(path.join(ROOT, 'checks/quality/document-debt.baseline.json'), 'utf8'),
  ) as { format: number; maxPackLintAllow: number; errorSwallowCeilings: Record<string, number> }
  assert.equal(debt.format, 1)
  assert.equal(MAX_PACK_LINT_ALLOW, debt.maxPackLintAllow)
  assert.deepEqual(ERROR_SWALLOW_CEILINGS, debt.errorSwallowCeilings)
  assert.equal(checkDocumentOnly(ROOT).ok, true)
  const strict = checkDocumentOnly(ROOT, { maxPackLintAllow: 1 })
  assert.equal(strict.ok, false)
  assert.match(strict.errors.join('\n'), /bizsim-lint-allow count \(\d+\) exceeds ceiling 1/)
})

test('no-raw-case-fs catches aliased, bracket, dynamic import, extracted, destructured, and promises aliases', () => {
  const file = 'packages/bizsim-pack/src/lib/example.ts'
  const samples = [
    "import fs from 'node:fs'; const f = fs; f.writeFileSync('state.json', '{}')",
    "import * as fs from 'node:fs'; fs['writeFileSync']('state.json', '{}')",
    "export async function go() { const m = await import('node:fs'); m.writeFileSync('state.json', '{}') }",
    "import fs from 'node:fs'; const w = fs.writeFileSync; w('state.json', '{}')",
    "import fs from 'node:fs'; const { writeFileSync: wf } = fs; wf('state.json', '{}')",
    "import fs from 'node:fs'; const p = fs.promises; export const go = () => p.writeFile('state.json', '{}')",
  ]
  for (const sample of samples) {
    assert.match(violationsIn(sample, file).join('; '), /no-raw-case-fs/, sample)
  }
})

test('no-ambient-default-in-destructive-cli catches bracket env, destructuring, named homedir/cwd, and alias names', () => {
  const file = 'packages/bizsim-pack/scripts/bsim/commands/clean.ts'
  const samples = [
    "export const clean = { destructive: true, run() { return process.env['DSH_HOME'] } }",
    'export const clean = { destructive: true, run() { const { DSH_HOME, BSIM_HOME } = process.env; return DSH_HOME ?? BSIM_HOME } }',
    "import { homedir } from 'node:os'; import { cwd } from 'node:process'; export const clean = { destructive: true, run() { return homedir() + cwd() } }",
    'export const cleanCommand = { run() { return process.env.DSH_HOME } }',
  ]
  for (const sample of samples) {
    assert.match(violationsIn(sample, file).join('; '), /no-ambient-default-in-destructive-cli/, sample)
  }
})

test('no-silent-error-collapse ignores single-letter substring hits and catches wrapped partial-catch returns', () => {
  const file = 'packages/bizsim-pack/src/lib/example.ts'
  const samples = [
    "function f() { try { return JSON.parse('x') } catch (e) { errors.push('ignored'); return null } }",
    "function f() { try { return JSON.parse('x') } catch (e) { console.warn('failed'); return null } }",
    "function f() { try { return JSON.parse('x') } catch (err: any) { if (err.code === 'ENOENT') return null; if (true) return null } }",
    "function f() { try { return JSON.parse('x') } catch (err: any) { if (err.code === 'ENOENT') return null; const out = null; return out } }",
  ]
  for (const sample of samples) {
    assert.match(violationsIn(sample, file).join('; '), /no-silent-error-collapse/, sample)
  }
})

test('checkDocumentOnly enforces downward-only error-swallow ratchet ceilings across all 5 categories', () => {
  assert.deepEqual(ERROR_SWALLOW_CEILINGS, {
    emptyCatch: 45,
    catchContinue: 6,
    catchStringSentinel: 7,
    dotCatchSwallow: 10,
    uncheckedResponseJsonCast: 0,
  })
  assert.equal(checkDocumentOnly(ROOT).ok, true)

  const tight = checkDocumentOnly(ROOT, {
    errorSwallowCeilings: {
      emptyCatch: ERROR_SWALLOW_CEILINGS.emptyCatch - 1,
      catchContinue: ERROR_SWALLOW_CEILINGS.catchContinue - 1,
      catchStringSentinel: ERROR_SWALLOW_CEILINGS.catchStringSentinel - 1,
      dotCatchSwallow: ERROR_SWALLOW_CEILINGS.dotCatchSwallow - 1,
      uncheckedResponseJsonCast: 0,
    },
  })
  assert.equal(tight.ok, false)
  const tightMsg = tight.errors.join('\n')
  assert.match(tightMsg, /\[error-swallow-ratchet:emptyCatch\] count \(45\) exceeds ceiling 44/)
  assert.match(tightMsg, /\[error-swallow-ratchet:catchContinue\] count \(6\) exceeds ceiling 5/)
  assert.match(tightMsg, /\[error-swallow-ratchet:catchStringSentinel\] count \(7\) exceeds ceiling 6/)
  assert.match(tightMsg, /\[error-swallow-ratchet:dotCatchSwallow\] count \(10\) exceeds ceiling 9/)
  assert.doesNotMatch(tightMsg, /\[error-swallow-ratchet:uncheckedResponseJsonCast\]/)

  const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'bsim-swallow-ratchet-'))
  try {
    const srcDir = path.join(tmpRoot, 'packages/bizsim-pack/src/lib')
    fs.mkdirSync(srcDir, { recursive: true })
    const zeroCeilings: Record<ErrorSwallowKind, number> = {
      emptyCatch: 0,
      catchContinue: 0,
      catchStringSentinel: 0,
      dotCatchSwallow: 0,
      uncheckedResponseJsonCast: 0,
    }
    const cases: ReadonlyArray<readonly [ErrorSwallowKind, string]> = [
      ['emptyCatch', 'export function a() { try { return 1 } catch {} return 0 }\n'],
      ['catchContinue', 'export function b(xs: number[]) { for (const x of xs) { try { void x } catch { continue } } }\n'],
      ['catchStringSentinel', "export function c() { try { return 'ok' } catch { return 'unknown' } }\n"],
      ['dotCatchSwallow', 'export function d(p: Promise<unknown>) { return p.catch(() => null) }\n'],
      ['uncheckedResponseJsonCast', 'export async function e(r: Response) { return (await r.json()) as { ok: boolean } }\n'],
    ]
    for (const [kind, code] of cases) {
      const target = path.join(srcDir, 'sample.ts')
      fs.writeFileSync(target, code, 'utf8')
      const res = checkDocumentOnly(tmpRoot, { errorSwallowCeilings: zeroCeilings })
      assert.equal(res.ok, false, `expected ${kind} injection to fail`)
      assert.match(res.errors.join('\n'), new RegExp(`\\[error-swallow-ratchet:${kind}\\] count \\(1\\) exceeds ceiling 0`))
      assert.match(res.errors.join('\n'), /packages\/bizsim-pack\/src\/lib\/sample\.ts:1/)
    }

    const nestedCast = collectErrorSwallowHits(
      parseTsSourceFile('packages/bizsim-pack/src/client/x.ts', 'export async function f(r: Response) { return (await r.json()) as unknown as { a: number } }\n'),
      'packages/bizsim-pack/src/client/x.ts',
    )
    assert.equal(nestedCast.uncheckedResponseJsonCast.length, 1)

    const parenCatchObj = collectErrorSwallowHits(
      parseTsSourceFile('packages/bizsim-pack/src/client/y.ts', 'export function g(r: Response) { return r.json().catch(() => ({})) }\n'),
      'packages/bizsim-pack/src/client/y.ts',
    )
    assert.equal(parenCatchObj.dotCatchSwallow.length, 1)
  } finally {
    fs.rmSync(tmpRoot, { recursive: true, force: true })
  }
})
