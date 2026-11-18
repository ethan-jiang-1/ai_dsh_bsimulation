# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/gates/did-settlement.e2e.mjs` :: `FINAL Human decision record must cite the H2 decision`
- [x] 1.2 `tests/lib/gates/did-settlement.e2e.mjs` :: `FINAL source map resolves B-* and evidence files`
- [x] 1.3 `tests/lib/gates/artifact-gates.spec.mjs` :: `panel/brief.md Run must match state.run_id`
- [x] 1.4 `tests/lib/gates/artifact-gates.spec.mjs` :: `PANEL consensus and dissent agree with the verdicts`

## 2. Implementation

- [x] 2.1 `src/lib/gates/final.mjs`: the human record must cite the H2 decision
- [x] 2.2 `src/lib/gates/final.mjs`: the source map resolves `B-*`, `SRC-*`, and named evidence files
- [x] 2.3 `src/lib/gates/panel.mjs`: the brief's `- Run:` equals `state.run_id`
- [x] 2.4 `src/lib/gates/panel.mjs`: the chair's consensus/dissent agree with the verdicts
- [x] 2.5 fixtures: `writeFinal` cites the H2 id; `writePanel` writes the real run id

## 3. Sighting

- [x] 3.1 Real entry: the corrected fixtures pass; each mutation fails naming the row/line
- [x] 3.2 Falsifier: remove any one check; its named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-151/152/155/156
- [x] 4.3 `pnpm test:spec`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: `bsim check --gate final` fails when `## Human decision record` cites any `DEC-*` other than the H2 `candidate_disposition`, and when a source-map row's `B-*`, `SRC-*`, or named evidence file does not resolve in the case; `bsim check --gate panel` fails when `panel/brief.md`'s `- Run:` is another run, or when the chair's consensus contradicts the verdicts (a single verdict over a split panel, or `none` dissent over a split); `bsim advance` regenerates the derived compass before reading it, so a hand-edited compass is repaired rather than blocking; the fixtures cite the real H2 id and write the real run id.
- 影响面: `packages/bizsim-pack/src/lib/gates/final.mjs`, `packages/bizsim-pack/src/lib/gates/panel.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`, `tests/helpers/bundle/final.mjs`, `tests/helpers/bundle/panel.mjs`, `tests/lib/gates/did-settlement.e2e.mjs`, `tests/lib/gates/artifact-gates.spec.mjs`, `tests/lib/gates/grammar-corpus.spec.mjs`, `tests/fixtures/grammar/panel/valid/brief.md`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the four tests run by name before the fix (all red: the wrong DEC, the unknown B-*, the wrong run binding, and the unsupported consensus passed); after the fix both files (41 tests) pass, and the corpus fixture (4 tests) passes; `pnpm test:census` (174 suites); `pnpm test:spec` (76 files), `pnpm test:checks` (50 files; artifact lag only before the re-cut); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-151/152/155/156.
- 证据坐标: `tests/lib/gates/did-settlement.e2e.mjs` :: `FINAL Human decision record must cite the H2 decision`, `FINAL source map resolves B-* and evidence files`; `tests/lib/gates/artifact-gates.spec.mjs` :: `panel/brief.md Run must match state.run_id`, `PANEL consensus and dissent agree with the verdicts`.
- 先红检查: before the fix the human record accepted any existing DEC, the source map ignored the basis/evidence cells, the brief's `- Run:` was never compared, and the chair's two lines were never read; each test failed at its first assertion.
- 未执行的检查: full `pnpm verify` (including `pack-install`) is deferred to the branch close; no L1-L4 face (aggregate cross-references).

## Deviation Register

- deviation: `bsim advance` now regenerates `CURRENT.md` before running its gates (the derived file must not block the repair that normalizes it); the stock `writeFinal`/`writePanel` fixtures now cite the real H2 id and run id, so several tests were rebound to the honest value.
