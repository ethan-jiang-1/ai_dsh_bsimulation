# Tasks

## 1. Shell role fence

- [x] 1.1 Red test: `tests/hitl/round9-harness-audit.spec.ts` denies gzip/bzip2/zip/git-clean/git-restore/nested-shell writes, output flags on read-only heads (`git diff --output[=]`, `tree -o`), and destructive `panel` ancestor moves; cat/head/ls/grep stay allowed.
- [x] 1.2 Implementation: the egress traversal accepts an optional path matcher, checks matcher output targets on read-only heads, and the Lead role guard fails closed on a worker-owned path/ancestor mention without adding writer-table cases.
- [x] 1.3 Existing shell/egress/host-role suites remain green.

## 2. Baseline ratchet

- [x] 2.1 Red test: a committed baseline relaxation on a GitHub push compares to `HEAD~1`, not `HEAD`.
- [x] 2.2 Implementation: CI base resolution uses an explicit pre-push/PR SHA, then `HEAD~1`; no CI base is an error; workflow supplies `github.event.before`.
- [x] 2.3 CI env isolation: baseline-guard tests save/delete/restore `GITHUB_ACTIONS`, `BSIM_BASELINE_BASE`, and `GITHUB_BASE_REF`, so a GitHub Actions job running `pnpm test` stays green.

## 3. Lifecycle and allowlist

- [x] 3.1 Red test: a legacy `closed`+`draft_by_agent` state stays accepted for `bsim advance --to closed` repair, but `phaseSkill` no longer returns `deliver`.
- [x] 3.2 Implementation: `phaseSkill` returns `deliver` only for `closed_unpublished`, and `nextAction` now points at the re-advance repair instead of publishing a legacy state; the documented repair path and blocked/superseded control states are preserved.
- [x] 3.3 Complexity allowlist entries now require a named `approver` in both the gate and baseline guard.

## 4. Eval hygiene and judge manifest

- [x] 4.1 Red test: `checkEvalHygiene` rejects `test`/`judge`/`score`/`candidate`; judge manifests require `vendor`, `blind`, `orderSwap`, calibration, and an exact snapshot.
- [x] 4.2 Implementation in `probes/eval/fixtures.ts` and `probes/eval/stats.ts`; existing 26 cases and 3 negative controls remain green.

## 5. Defect-class recurrence truth

- [x] 5.1 `defect-class` exposes `allTimeCount` alongside on-disk `count` and matches the cold rollup.
- [x] 5.2 Round ≥2 cards require `前提证伪`; non-mutant escalation assets must be tests under `tests/`.
- [x] 5.3 Template, bug-fix method, and checks README updated.

## 6. Sighting

- [x] 6.1 Real entry: `evaluateHostToolGuard` denies unknown worker-path writers; `checkBaselineGuard` fails a push relaxation; `phaseSkill` no longer offers `deliver` for the legacy closed pair; `checkEvalHygiene` rejects the new tokens; `probe:defect-class` reports both counts.
- [x] 6.2 Falsifier: remove the matcher/base/phaseSkill/token/premise line and the named test goes red; restore it.

## Delivery Record

- 外部行为: an unknown shell writer naming a worker-owned artifact is denied; a GitHub push baseline relaxation compares to its previous commit; a legacy closed repair state is no longer offered as deliver; eval and class gates reject the named negative cases.
- 影响面: `checks/README.md`, `checks/gates/complexity.ts`, `checks/quality/baseline-guard.ts`, `checks/quality/complexity-budget.json`, `checks/mutants/baseline.json`, `tools/backlog/defect-class.ts`, `tools/backlog/templates/bug.md`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/hitl/role-guard.ts`, `packages/bizsim-pack/src/lib/navigation.ts`, `probes/analyze/defect-class.ts`, `probes/analyze/README.md`, `probes/eval/fixtures.ts`, `probes/eval/stats.ts`, `probes/eval/README.md`, `.github/workflows/release-canary.yml`, `openspec/methods/bug-fix.md`, `tests/`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: shell fence bypass / baseline ratchet fail-open / illegal state / eval prompt leakage / class recurrence drift
- 选层理由: the in-process guard/validator/predicate suites see the same shell classifier, state validator, eval hygiene and class reader the real entries use; a browser or model run adds no assertion face for these deterministic predicates.
- 台阶: 2
- 实际跑了什么: `pnpm build:pack` (fresh shipped lib), `pnpm typecheck` PASS; `pnpm test:checks` 119 files / 1021 tests PASS; `pnpm test:spec` 186 files / 1871 tests PASS; `pnpm test:e2e` 69 files / 664 tests PASS; `pnpm test:mutants --record-baseline` 80/80 killed; `pnpm probe:eval -- --self-check` PASS (26 slices, 3 negative controls); `pnpm verify` PASS (32 gates, one pre-existing `_backlog/_archive` warning; `--strict-warnings` exits 1 only on that warning).
- 证据坐标: `tests/hitl/round9-harness-audit.spec.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/lib/run/navigation.e2e.ts`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-stats.test.ts`, `tests/checks/analyze/defect-class.test.ts`, `tests/checks/analyze/round8-defect-class-truth.test.ts`, `tests/checks/backlog/backlog-move.test.ts`, `checks/mutants/baseline.json`
- 先红检查: pre-change audit observed the gzip guard allow, push base HEAD fallback, closed legacy `deliver` offer, and eval hygiene acceptance of the four missing tokens; each has a new assertion that fails on the old behavior.
- 未执行的检查: `test:coverage`, `test:client:whole`, `test:page:dsh` (not required for this host-side/eval-gate change)
- 删除项: the new shell matcher reuses the existing egress traversal instead of adding writer heads (R-060); no prose rule was deleted. The closed-state validator stays compatible with the documented legacy repair path.

## Deviation Register

- none: all work lands inside the planned owner files; no capability, schema or vendor change.
