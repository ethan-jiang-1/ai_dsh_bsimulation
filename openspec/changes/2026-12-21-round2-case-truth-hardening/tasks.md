# Tasks

## 1. Round 2 fixes (8 WPs)

- [x] 1.1 read/containment — BUG-859, 867, 888: red tests first, fix `read.ts`, boundary green.
- [x] 1.2 parser budgets — BUG-860, 861, 862, 863, 864, 865: zstd aggregate budget, PDF/OOXML linear scans, tail window, tar case-fold.
- [x] 1.3 gate totality — BUG-866, 868, 869, 886, 887, 885: gateData wrappers, digest classification, runGates, legacy agent_pack, deep JSON, closed Gate line.
- [x] 1.4 state/evidence — BUG-874, 877, 878, 879: takeover journal rollback, watermark fail-closed, rerun invalidation in transaction, reviewed-H2 route guard.
- [x] 1.5 cockpit/projection — BUG-873, 875, 876, 883: process detail labels, researchApprovalOf, FINAL receipt, versioned phase gates.
- [x] 1.6 shell guard — BUG-880: ANSI-C quoting decoded before write fence and role guard.
- [x] 1.7 writer roundtrip — BUG-881, 882, 884: research backticks, leading-whitespace question, pending option label.
- [x] 1.8 CLI/tooling — BUG-870, 871, 872, 889, 890: setup rollback, archive-change ordering, pre-push renames, unknown --help, agent_pack writers.
- [x] 1.9 docs/maps: register new suites in `tests/lib/README.md` and `tests/checks/README.md`; design.md Bug cluster + Guard Decision Table.

- [x] 1.10 shell line-continuation follow-up — BUG-891: red test in bash-differential, skip backslash-newline before tokenization in shellStatements/shellPipelines.

## 2. Sighting

- [x] 2.1 Real entry: the 33 permanent regressions plus the WP PoCs exercise `bsim check`, `bsim init`, `bsim rerun`, `bsim session --takeover`, `bsim publish`, `bsim setup`, the cockpit projection route, the bash guard, archive-change and pre-push.
- [x] 2.2 Falsifier: each card's reverse patch re-introduces its symptom and its named regression goes red (`pnpm backlog:prove-red <card>` RED→GREEN).

## 3. Integration

- [x] 3.1 Build the pack after source changes (`pnpm build:pack`).
- [x] 3.2 Run the full lanes and gates (see Delivery Record.实际跑了什么).
- [x] 3.3 Record each card's red→green evidence and reverse patch; run prove-red per card; close the cards.

## Delivery Record

- 外部行为: 33 张卡（BUG-859..891）全部修复：gate hostile 读取返回 contained data（无 throw、无 gate crashed、无 errno/绝对路径）；解析器 bounded；writer→reader 与 projection↔谓词一致；状态序列原子；CLI/工具链回滚与守卫；ANSI-C quoting 被 shell 守卫识别。
- 影响面: `packages/bizsim-pack/scripts/bsim/cli-main.ts`, `packages/bizsim-pack/scripts/bsim/commands/ledger.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/setup.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/hitl/egress.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/lib/brief-core.ts`, `packages/bizsim-pack/src/lib/case-tar.ts`, `packages/bizsim-pack/src/lib/check.ts`, `packages/bizsim-pack/src/lib/decisions.ts`, `packages/bizsim-pack/src/lib/digest.ts`, `packages/bizsim-pack/src/lib/gates/basis.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/gate-data.ts`, `packages/bizsim-pack/src/lib/gates/panel.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/plan.ts`, `packages/bizsim-pack/src/lib/gates/record.ts`, `packages/bizsim-pack/src/lib/gates/scenario.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/gates/trace.ts`, `packages/bizsim-pack/src/lib/ingest-ooxml.ts`, `packages/bizsim-pack/src/lib/ingest-pdf.ts`, `packages/bizsim-pack/src/lib/init.ts`, `packages/bizsim-pack/src/lib/present-receipt.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/read.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/session-log.ts`, `packages/bizsim-pack/src/lib/shell.ts`, `packages/bizsim-pack/src/lib/state.ts`, `tests/checks/README.md`, `tests/checks/dev/pre-push-route.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/cli/agent-pack-writers.e2e.ts`, `tests/cli/commands-errors.spec.ts`, `tests/cli/setup-leftover.e2e.ts`, `tests/contracts/defensive-coverage.spec.ts`, `tests/hitl/bash-differential.e2e.ts`, `tests/lib/README.md`, `tests/lib/cockpit/process-detail-portability.spec.ts`, `tests/lib/cockpit/projection-v9.spec.ts`, `tests/lib/cockpit/round2-projection-truth.spec.ts`, `tests/lib/gates/hostile-artifact-matrix.spec.ts`, `tests/lib/gates/round2-brief-roundtrip.spec.ts`, `tests/lib/gates/round2-gate-totality.spec.ts`, `tests/lib/host/round2-takeover-journal.spec.ts`, `tests/lib/run/lock-internals.spec.ts`, `tests/lib/run/round1-protocol-evidence.spec.ts`, `tests/lib/run/round2-containment-residuals.spec.ts`, `tests/lib/run/round2-parser-budgets.e2e.ts`, `tests/lib/run/round2-question-roundtrip.spec.ts`, `tests/lib/run/round2-read-containment.spec.ts`, `tests/lib/run/round2-rerun-transaction.spec.ts`, `tests/lib/run/round2-writer-roundtrip.spec.ts`, `tests/lib/run/state-sequence-invariants.spec.ts`, `tools/dev/pre-push.ts`, `tools/openspec/archive-change.ts`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: gate error path / parser budget / containment / state sequence / projection drift / writer roundtrip / CLI exit / shell guard
- 选层理由: 每条都是 in-process spec（最低真实 seam）或 CLI e2e；无 browser/model 参与。解析器的时耗/超时预算用 .e2e（子进程才能强制超时），其余为 spec。
- 台阶: 2
- 实际跑了什么: `pnpm verify:closeout` = `pnpm verify` 32 gates PASS + `pnpm test:spec` 168 files / 1615 tests + `pnpm test:e2e` 68 files / 621 tests；`pnpm test:checks` = 106 files / 873 tests；`pnpm typecheck` PASS；`pnpm build:pack` OK。
- 证据坐标: design.md Bug cluster 表；各 WP 的 round2-* 测试文件
- 先红检查: 33 条永久回归在修复前分别红（每卡独立 title）；逐卡 prove-red RED→GREEN。
- 未执行的检查: none

## Deviation Register

- none: no deviation.
