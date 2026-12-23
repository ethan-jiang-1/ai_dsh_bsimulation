import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { ROOT } from '../../helpers/paths.ts'
import { lcovTotals, mergeLcovTexts, skipErrors } from '../../../checks/test/run.ts'

const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')) as {
  scripts?: Record<string, string>
}
const command = pkg.scripts?.['test:coverage'] ?? ''
// The coverage flags moved out of package.json into the one test runner; this
// test follows the flags to their new home instead of asserting a command string.
const runner = fs.readFileSync(path.join(ROOT, 'checks/test/run.ts'), 'utf8')
const vitestCfg = fs.readFileSync(path.join(ROOT, 'vitest.config.ts'), 'utf8')

test('the coverage command delegates to the test runner', () => {
  assert.match(command, /checks\/test\/run\.ts --all --coverage/, 'test:coverage must run every lane through the runner')
})

test('the coverage floor measures the shipped pack, not the test corpus', () => {
  assert.match(runner, /BSIM_COVERAGE_SCOPE/, 'coverage must scope instrumentation to the product package')
  assert.match(runner, /--coverage/, 'the Vitest runner must enable coverage')
  assert.match(vitestCfg, /packages\/bizsim-pack\/src\/\*\*\/\*\.\{mjs,js,ts,tsx\}/,
    'the all-scope instrumentation names the product src tree')
  assert.match(vitestCfg, /packages\/bizsim-pack\/lib\/\*\*/,
    'the generated client bundle stays excluded')
  assert.match(vitestCfg, /packages\/bizsim-pack\/src\/\{client,shared\}\/\*\*/,
    'the default scope instruments only the client/shared modules')
})


test('coverage percentages are printed as advice, never a second gate', () => {
  assert.doesNotMatch(runner, /COVERAGE_THRESHOLDS|combinedThresholdErrors/,
    'the per-file ledger is the sole coverage gate; percentages move too much to gate')
  assert.match(runner, /coverage percentages \(advisory, not gated\)/)
  const readme = fs.readFileSync(path.join(ROOT, 'checks/README.md'), 'utf8')
  assert.match(readme, /Percentages are printed, not gated/)
})

test('mergeLcovTexts union-merges duplicate SF entries and normalizes absolute paths', () => {
  const repoRoot = '/repo/work'
  const nodeLcov = [
    'SF:/repo/work/packages/bizsim-pack/src/shared/contracts.ts',
    'FN:1,parseValue',
    'FNDA:2,parseValue',
    'BRDA:3,0,0,1',
    'BRDA:3,0,1,0',
    'DA:1,2',
    'DA:2,0',
    'end_of_record',
  ].join('\n')
  const vitestLcov = [
    'SF:packages/bizsim-pack/src/shared/contracts.ts',
    'FN:1,parseValue',
    'FNDA:3,parseValue',
    'BRDA:3,0,0,0',
    'BRDA:3,0,1,4',
    'DA:1,1',
    'DA:2,5',
    'end_of_record',
  ].join('\n')
  const merged = mergeLcovTexts(repoRoot, [nodeLcov, vitestLcov])
  assert.match(merged, /^SF:packages\/bizsim-pack\/src\/shared\/contracts\.ts$/m)
  assert.match(merged, /^FNDA:5,parseValue$/m)
  assert.match(merged, /^DA:1,3$/m)
  assert.match(merged, /^DA:2,5$/m)
  assert.match(merged, /^BRDA:3,0,0,1$/m)
  assert.match(merged, /^BRDA:3,0,1,4$/m)
  assert.match(merged, /^LF:2$/m)
  assert.match(merged, /^LH:2$/m)
  assert.match(merged, /^BRF:2$/m)
  assert.match(merged, /^BRH:2$/m)
  assert.deepEqual(lcovTotals(merged), {
    lf: 2, lh: 2, brf: 2, brh: 2, fnf: 1, fnh: 1,
    linePct: 100, branchPct: 100, functionPct: 100,
  })
})

test('mergeLcovTexts does not double the denominator when runtimes number branches differently', () => {
  const nodeLcov = [
    'SF:packages/bizsim-pack/src/lib/x.ts',
    'FN:1,alpha',
    'FNDA:1,alpha',
    'BRDA:3,0,0,1',
    'BRDA:3,0,1,0',
    'DA:1,1',
    'end_of_record',
  ].join('\n')
  // Same two source branches, but a different block numbering and anonymous function name.
  const vitestLcov = [
    'SF:packages/bizsim-pack/src/lib/x.ts',
    'FN:1,(anonymous_0)',
    'FNDA:0,(anonymous_0)',
    'BRDA:3,5,0,0',
    'BRDA:3,5,1,0',
    'DA:1,2',
    'end_of_record',
  ].join('\n')
  const merged = mergeLcovTexts('/repo', [nodeLcov, vitestLcov])
  assert.deepEqual(lcovTotals(merged), {
    lf: 1, lh: 1, brf: 2, brh: 1, fnf: 1, fnh: 1,
    linePct: 100, branchPct: 50, functionPct: 100,
  })
  assert.match(merged, /^DA:1,3$/m, 'line hits still sum across runtimes')
  // A branch nobody covered stays uncovered: the best-of rule never invents hits.
  const cold = mergeLcovTexts('/repo', [nodeLcov.replace('BRDA:3,0,0,1', 'BRDA:3,0,0,0'), vitestLcov])
  assert.equal(lcovTotals(cold).brh, 0)
})

test('mergeLcovTexts measures lines on the most precise report and still sums hits', () => {
  // Node lists every line of the file (2 = a type-only line); V8/istanbul lists only executable lines.
  const nodeLcov = [
    'SF:packages/bizsim-pack/src/host/x.ts',
    'DA:1,0',
    'DA:2,0',
    'DA:3,4',
    'DA:4,0',
    'end_of_record',
  ].join('\n')
  const vitestLcov = [
    'SF:packages/bizsim-pack/src/host/x.ts',
    'DA:1,2',
    'DA:3,1',
    'DA:4,0',
    'end_of_record',
  ].join('\n')
  const merged = mergeLcovTexts('/repo', [nodeLcov, vitestLcov])
  assert.doesNotMatch(merged, /^DA:2,/m, 'a line only the verbose reporter lists is not executable')
  assert.match(merged, /^DA:1,2$/m)
  assert.match(merged, /^DA:3,5$/m, 'hits still sum across runtimes')
  assert.match(merged, /^DA:4,0$/m, 'a line no runtime executed stays uncovered')
  assert.deepEqual(
    { lf: lcovTotals(merged).lf, lh: lcovTotals(merged).lh },
    { lf: 3, lh: 2 },
  )
})

test('the precise branch ratchets live in the baseline, not a decimal Node threshold', () => {
  // Node truncates decimal thresholds and aggregates across scopes; the gate owns the host floor
  // (re-derived at 82 for the single Vitest runner) and 66 (client).
  const baseline = JSON.parse(fs.readFileSync(path.join(ROOT, 'checks/quality/coverage-baseline.json'), 'utf8')) as {
    branchFloor?: number
    clientBranchFloor?: number
  }
  assert.equal(baseline.branchFloor, 82)
  assert.equal(baseline.clientBranchFloor, 66)
})

test('the per-file coverage gate runs both host and client scopes after a single coverage run', () => {
  const post = pkg.scripts?.['posttest:coverage'] ?? ''
  assert.match(post, /checks\/verify\/coverage\.ts/, 'a coverage run must end with the host baseline check')
  assert.match(post, /checks\/verify\/coverage\.ts --client --lcov runtime\/reports\/test\/vitest-coverage\/lcov\.info/, 'a single coverage pass must also enforce the client baseline')
  assert.match(runner, /runtime\/reports\/test\/lcov\.info/, 'coverage must emit the lcov the gate reads')
})

test('the tests README states the scope and the client limit', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'tests/README.md'), 'utf8')
  assert.match(readme, /packages\/bizsim-pack/, 'the README must name the measured scope')
  assert.match(readme, /client/, 'the README must name the uninstrumented client half')
})

test('the tests README describes the client limit, and does not claim the opposite', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'tests/README.md'), 'utf8')
  // The old assertion was `/client/`, which is satisfied by the sentence "the
  // client is fully covered". A guard that cannot fail on the wrong claim is not
  // a guard: require the negative statement and the concrete file.
  assert.match(
    readme,
    /client\.js`[\s\S]{0,120}?(not|never)[\s\S]{0,40}?instrumented/i,
    'tests/README must state that the client bundle is NOT instrumented, and name the file',
  )
  assert.doesNotMatch(
    readme,
    /client\.js`[\s\S]{0,80}?is (fully )?covered/i,
    'tests/README must never claim the client is covered; it is loaded as text and never enters the report',
  )
})

test('the floor numbers live in the runner and nowhere else', () => {
  const readme = fs.readFileSync(path.join(ROOT, 'tests/README.md'), 'utf8')
  // "measured ~85.1 against a floor of 85" was a second copy of a fact that
  // changes whenever a test lands. The value belongs to the command.
  assert.doesNotMatch(
    readme,
    /floor of \d/,
    'tests/README restates a coverage floor; point at the runner and `pnpm test:coverage` instead',
  )
  assert.doesNotMatch(
    pkg.scripts?.['test:coverage'] ?? '',
    /--test-coverage-lines/,
    'the thresholds belong to the runner; package.json keeps only the entry',
  )
})

test('ignores zero-DA runtime records when merging LCOV coverage', () => {
  const real = [
    'SF:packages/bizsim-pack/src/a.ts',
    'DA:1,1',
    'DA:2,0',
    'DA:3,0',
    'end_of_record',
  ].join('\n')
  const zeroDa = [
    'SF:packages/bizsim-pack/src/a.ts',
    'FN:1,foo',
    'FNDA:0,foo',
    'end_of_record',
  ].join('\n')
  const merged = mergeLcovTexts('/repo', [real, zeroDa])
  assert.match(merged, /^LF:3$/m)
  assert.match(merged, /^LH:1$/m)
})

test('fails closed on skipped cases with unresolved lane identity', () => {
  const xml = '<testsuite name="display-name"><testcase classname="display-name" name="a"><skipped/></testcase></testsuite>'
  const errs = skipErrors(xml, 'fake.xml')
  assert.equal(errs.length, 1)
  assert.match(errs[0] ?? '', /unresolved lane/)
})
