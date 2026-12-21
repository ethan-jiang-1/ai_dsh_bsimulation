# Tasks

## 1. Red tests (5 cards, one independent regression each)

- [ ] 1.1 BUG-923 — add `a link-only --issue refuses an archived card` to `tests/checks/openspec/archive-change.test.ts`.
- [ ] 1.2 BUG-924 — add `--timeout stops the whole process group` to `tests/checks/dev/run-silent.test.ts` (grandchild gone after exit 124).
- [ ] 1.3 BUG-925 — add `--changed-since selects a renamed mutated file from its old path` to `tests/checks/quality/mutants.test.ts` (temp git repo + git mv).
- [ ] 1.4 BUG-926 — add `coverage --update refuses a partial lcov and leaves the ledger intact` to `tests/checks/quality/coverage-gate.test.ts`.
- [ ] 1.5 BUG-927 — add `multiple --lane flags run only the selected lanes` to `tests/checks/test/suite-discovery.test.ts`.
- [ ] 1.6 boundary: existing archive/coverage/mutants/runner/timeout behaviour stays green.

## 2. Fixes

- [ ] 2.1 BUG-923 — archived-card guard covers the link-only `--issue` branch; linkCard never edits an archived card.
- [ ] 2.2 BUG-924 — timeout branch creates a process group and kills the whole group; waits; exit 124 preserved.
- [ ] 2.3 BUG-925 — `defaultChangedFilesSince()` uses `--no-renames` (old+new paths).
- [ ] 2.4 BUG-926 — coverage --update fails closed on a partial lcov; baseline-guard reports a removed per-file entry.
- [ ] 2.5 BUG-927 — targets = union of the selected lanes (not all files).

## 3. Integration

- [ ] 3.1 Run `pnpm test:checks`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm verify:closeout`, `pnpm typecheck`.
- [ ] 3.2 Generate per-card reverse patches and fill `## 红绿证据`; `pnpm backlog:prove-red <card>` RED→GREEN for all 5; move cards to 已落修.
- [ ] 3.3 Independent review (subagent) and archive the change + all 5 cards.

## 4. Sighting

- [ ] 4.1 Real entry: the 5 permanent regressions plus `runtime/round3-hunt/dev-tooling/probe-*.ts` exercise the real CLI/tools.
- [ ] 4.2 Falsifier: revert each card's fix hunk; its named regression must go red; restore.

## Delivery Record

- 外部行为: 5 张卡（BUG-923..927）修复：工具链只报告实际跑过/实际存在的证据，不静默放宽 baseline，不改归档历史。
- 影响面: `tools/openspec/archive-change.ts`, `tools/backlog/move.ts`, `tools/dev/run-silent.sh`, `checks/mutants/run.ts`, `checks/verify/coverage.ts`, `checks/quality/coverage-gate.ts`, `checks/quality/baseline-guard.ts`, `checks/test/run.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/dev/run-silent.test.ts`, `tests/checks/quality/mutants.test.ts`, `tests/checks/quality/coverage-gate.test.ts`, `tests/checks/test/suite-discovery.test.ts`（修复后按实际 git diff 对账）
- 验收面: L0
- 证据等级: deterministic test
- 失败类: tooling exit / baseline relaxation / archive history / process timeout
- 选层理由: 都是 `tests/checks/**` 工具链自测（最低真实 seam）；run-silent 超时需真实子进程。
- 台阶: 2
- 实际跑了什么: （完成后填实际命令与数字）
- 证据坐标: design.md Bug cluster 表；`tests/checks/**`
- 先红检查: （完成后填）
- 未执行的检查: （完成后填）

## Deviation Register

- none: no deviation.
