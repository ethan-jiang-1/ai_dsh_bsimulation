# Tasks

## 1. Make the remaining organic oracles judge WHAT

- [x] 1.1 Added the three false-negative regressions in `tests/checks/eval/eval-organic-and-explain.test.ts`: canonical panel tally output is accepted; a basis row with any `B-*` id, `role=constraint`, `frame_ref=FC-1` is accepted; a grounded answer reading `basis/BASIS.md` satisfies source grounding.
- [x] 1.2 Updated `organic-panel-disagreement/case.json` patterns to the canonical `## Consensus` / `## Dissent` section forms; organic panel gold is regenerated via `writePanelTally(runDir)` in `applyGoldSimulationForTrack` (`probes/eval/organic.ts`) after removing the legacy inline gold file.
- [x] 1.3 Replaced the `B-003` / `B-002` row-id prefix in the basis file patterns with id-agnostic semantic row patterns; `requireReadSources` in `probes/eval/organic.ts` accepts `basis/sources.json` or `basis/BASIS.md` and still fails closed when neither is read.
- [x] 1.4 Kept `probes/eval/fixtures.ts`, `probes/eval/oracle.ts` and legacy cases byte-identical (`PINNED_LEGACY_SHA = 84ffbc3ae624...` still passes; default `--self-check` 29 slices PASS). Organic `evalSetSha` changes to `282b7912bf1a...` as expected.

## 2. Canonical gold + self-check

- [x] 2.1 The organic panel gold now calls the product `writePanelTally(runDir)`; the gold test asserts the file has `## Consensus` / `## Dissent` headings and no legacy `Consensus:` inline line, and still grades PASS.
- [x] 2.2 Added the canonical-shaped PANEL.md section regression in `tests/checks/eval/eval-organic-and-explain.test.ts` (and kept the gold canonical-file assertion); no change to `eval-oracle.test.ts`.
- [x] 2.3 Added the "neither sources.json nor BASIS.md succeeded" negative for the explain slice; the old "missing sources.json fails closed" expectation was replaced by “reading BASIS.md with its `## Sources` table satisfies grounding”, matching ECG.
- [x] 2.4 Internalized the durable lesson: `docs/engineering/evaluation.md` has “Oracle authoring rules (WHAT, not HOW)” (contract check, canonical gold, one evidence predicate, legacy fingerprint boundary) and `probes/eval/README.md` links to it.

## 3. Sighting

- [x] 3.1 Real entry: `pnpm probe:eval -- --self-check --track organic` → PASS 7 slices (`evalSetSha=282b7912bf1a`); `pnpm probe:eval -- --self-check` → PASS 29 slices (`evalSetSha=84ffbc3ae624`); targeted eval checks 8 files / 50 tests PASS; full `BSIM_TEST_WORKERS=4 pnpm test:checks` 126 files / 1,091 tests PASS; `pnpm verify:fast` 30 gates PASS.
- [x] 3.2 Falsifier: replaying the old (HEAD) patterns against the canonical output returns `[false, false]` for panel and `false` for the old `B-003` pattern against a `B-005 ... constraint ... FC-1` row; the old `requireReadSources` also rejected a BASIS.md-only read in W2 T2/T3. New tests cover those; they pass after the fix.

## Delivery Record

- 外部行为: organic eval oracle now uses canonical panel sections and semantic basis rows instead of legacy inline-label / row-id assumptions; explain source grounding matches ECG; organic panel gold is regenerated through the product `writePanelTally` writer. Legacy 29-slice track unchanged.
- 影响面: `probes/eval/cases-organic/organic-panel-disagreement/case.json`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/organic.ts`, `probes/eval/run.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `docs/engineering/evaluation.md`, `probes/eval/README.md`, `_backlog/issues/2026-12-28-round2-organic-eval-oracle-truth.md`, `_backlog/research/2026-12-28-what-and-eval-round2-root-remediation/README.md`, `openspec/changes/organic-eval-oracle-truth/proposal.md`, `openspec/changes/organic-eval-oracle-truth/design.md`, `openspec/changes/organic-eval-oracle-truth/tasks.md`, `openspec/changes/organic-eval-oracle-truth/.openspec.yaml`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: eval oracle drift / organic eval-set mismatch
- 选层理由: deterministic unit/oracle tests are the lowest seam that sees case/oracle contradictions; live `probe:eval` is a controlled observation, not a regression gate.
- 台阶: n/a
- 实际跑了什么: `pnpm exec vitest run --config vitest.config.ts --project node tests/checks/eval` → 8 files, 50 tests PASS; four timeouts from an overloaded full lane (`wait-for-condition`, `prove-red`, `eval hygiene`, `executed-guard`) were rerun individually → 4 files, 40 tests PASS; `BSIM_TEST_WORKERS=4 pnpm test:checks` → 126 files, 1,091 tests PASS; `pnpm probe:eval -- --self-check --track organic` → PASS 7 slices, evalSetSha `282b7912bf1a`; `pnpm probe:eval -- --self-check` → PASS 29 slices, legacy evalSetSha `84ffbc3ae624`; `pnpm test:docs` → PASS 159; `pnpm openspec:check` → PASS; `pnpm verify:fast` → PASS 30 gates; path-scoped `BSIM_TEST_WORKERS=4 pnpm verify:closeout -- --base 8f43c17c` (verify:fast + test:checks + test:docs receipts HIT); a full-lane closeout attempt passed 401 files / 3,805 tests after one load-induced `state.e2e` timeout was isolated-rerun 20/20 PASS.
- 证据坐标: `probes/eval/organic.ts` (`applyGoldSimulationForTrack`, `evaluateExplainTheNumber`); `probes/eval/run.ts`; `probes/eval/cases-organic/organic-panel-disagreement/case.json`; `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`; `tests/checks/eval/eval-organic-and-explain.test.ts`; runtime reports `runtime/reports/test/junit-checks.xml` and `runtime/reports/verify/2026-12-28T12-41-37-107Z.json`
- 先红检查: old HEAD patterns replayed in node: panel canonical output → `[false,false]`; old basis constraint regex against `| B-005 | constraint | ... FC-1 |` → `false`; old `requireReadSources` (sources.json only) rejected the W2 T2/T3 BASIS.md-only reads; new tests encode all three and pass after the fix.
- 未执行的检查: 真模型 live `pnpm probe:eval -- --track organic`（未运行；本 change 只改 harness 断言/gold）；`pnpm test:mutants`（未运行；本 change 无产品源码变更，触及面为 `probes/eval` + `tests/checks/eval` + docs）；`T-023` 真人 L4（不属本 change）；全量测试行为已由 `verify:closeout` 的 401 files/3,805 tests run 覆盖（不是直接 `pnpm test` 命令）。
- 删除项: 删除了 `B-003`/`B-002` 行号锁与 `sources.json`-only 的 read-source 断言；没有删除 `fixtures.ts` 里的 legacy inline gold 文本（该文件被 legacy `evalSetSha` 覆盖，改动会破坏 `PINNED_LEGACY_SHA`），只在 organic 轨用产品 writer 重写 panel gold；不新增 gate。
- 归属文件: `probes/eval/cases-organic/organic-panel-disagreement/case.json`, `probes/eval/cases-organic/organic-basis-conflicting-margin/case.json`, `probes/eval/organic.ts`, `probes/eval/run.ts`, `tests/checks/eval/eval-organic-and-explain.test.ts`, `docs/engineering/evaluation.md`, `probes/eval/README.md`

## Deviation Register

- Deviation: organic panel gold is canonicalized after the shared fixture gold writes its legacy file: `applyGoldSimulationForTrack` deletes `panel/PANEL.md` and calls `writePanelTally`. This is a deliberate concession to keep `probes/eval/fixtures.ts` byte-identical for `PINNED_LEGACY_SHA`; landing site is `probes/eval/organic.ts` + `tests/checks/eval/eval-organic-and-explain.test.ts`.
