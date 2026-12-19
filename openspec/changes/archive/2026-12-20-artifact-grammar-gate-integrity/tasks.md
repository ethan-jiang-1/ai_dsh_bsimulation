# Tasks

## 1. Grammar and gate truth red→green

- [x] 1.1 Add seven named Round 1 regressions in `tests/lib/gates/round1-artifact-grammar-gates.spec.ts`.
- [x] 1.2 Fix ledger/brief cell escaping, gap-prefix escaping, comment/backtick parsing, header scope, G8 ambiguity symmetry, gate totality/path portability, brief/final digest body comparison, reviewed CURRENT Gate derivation, prototype-safe lookups, panel seat checks, scenario metric-id checks, and the in-case symlink leaf write regression.
- [x] 1.3 Keep existing document/md/ledger/brief/gates/calc suites green.

## 2. Sighting

- [x] 2.1 Real entry: the seven direct entry points from Round 1 C6 (ledger rows, writeBrief→checkBrief, parseDocument/headerValue, runGate, brief/final/structure, computeWhatIfMetric/panel, scenario gate/Studio).
- [x] 2.2 Falsifier: restoring a single old escape/parser/digest/lookup branch makes the matching named regression red.

## Delivery Record

- 外部行为: writer outputs round-trip through their gates; malformed Markdown fails by the same grammar rules in any heading order; gates are total and portable for corrupt artifacts, recompute the brief region and reviewed Gate line, reject prototype keys and duplicate panel/scenario seats.
- 影响面: `packages/bizsim-pack/src/lib/document.ts`, `packages/bizsim-pack/src/lib/ledger.ts`, `packages/bizsim-pack/src/lib/brief-render.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/write.ts`, `packages/bizsim-pack/src/lib/value.ts`, `packages/bizsim-pack/src/lib/calc.ts`, `packages/bizsim-pack/src/lib/methods/what-if.ts`, `packages/bizsim-pack/src/client/contract/what-if-calc.ts`, `tests/lib/gates/round1-artifact-grammar-gates.spec.ts`, `tests/contracts/module-surface.spec.ts`, `tests/lib/README.md`, `tests/lib/run/round1-untrusted-input-containment.spec.ts`
- 验收面: none
- 证据等级: deterministic test
- 失败类: writer/parser round-trip / gate totality and path portability / self-declared digest trust / prototype lookup / duplicate identity
- 选层理由: each fix is observed at the existing public-ish in-process seam (ledger writer+reader, writeBrief→checkBrief, parseDocument, runGate, computeWhatIfMetric, scenario gate+Studio); no model loop is needed.
- 台阶: 2
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts tests/lib/gates/round1-artifact-grammar-gates.spec.ts` 7/7 passed; adjacent command `pnpm exec vitest run --config vitest.config.ts tests/lib/gates tests/lib/method/document.spec.ts tests/lib/method/md.spec.ts tests/lib/method/calc.spec.ts tests/lib/method/simulation-methods.spec.ts tests/lib/run/run-record.spec.ts tests/lib/run/human-control.e2e.ts tests/lib/run/state.e2e.ts` = 25 files 353 tests passed; `pnpm typecheck` PASS; `pnpm lint` PASS after the final edits; final `pnpm verify` 32 gates PASS (1 archive warning), after review fixes.
- 证据坐标: `tests/lib/gates/round1-artifact-grammar-gates.spec.ts`, `tests/lib/gates/artifact-gates.spec.ts` (including `appendContained refuses a symlinked leaf via O_NOFOLLOW and leaves outside targets intact`), `tests/lib/gates/brief.e2e.ts`, `tests/lib/gates/grammar-corpus.spec.ts`, `tests/lib/method/document.spec.ts`
- 先红检查: before fixes Round 1 C6 probes saw ledger G21/G4/G11, writeBrief ok + checkBrief false, runGate thrown/path leak, G21/G16/G8 bypasses, forged brief accepted, toString crash and duplicate lens panel green, duplicate metric gate green.
- 未执行的检查: `pnpm test:spec`, `pnpm test:client:whole`, `pnpm test:checks`, `pnpm test:coverage`, `pnpm test:mutants` and all-lanes `pnpm test` (this change claims no acceptance face).

## Deviation Register

- Added one regression repair not named by a card: `appendContained` now opens the lexical leaf under its validated root so O_NOFOLLOW still rejects in-case symlink leaves after BUG-821 canonical targeting; covered by existing `tests/lib/gates/artifact-gates.spec.ts` :: appendContained refuses a symlinked leaf via O_NOFOLLOW and leaves outside targets intact.
