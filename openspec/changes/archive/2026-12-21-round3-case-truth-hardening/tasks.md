# Tasks

## 1. Red tests (29 cards, one independent regression each)

- [x] 1.1 BUG-892 — `tests/contracts/cockpit-settings-client.spec.ts` :: a read started during an in-flight save does not revert the saved settings.
- [x] 1.2 BUG-893 — `tests/contracts/dsh-whole-client-decision.vitest.ts` :: resume pending HITL inserts the localized draft into the real composer.
- [x] 1.3 BUG-894 — `tests/contracts/situation-engine.spec.ts` :: a panel verdict write changes the fingerprint and refetches process detail.
- [x] 1.4 BUG-895 — `tests/contracts/stage-spine.spec.ts` :: a superseded run is not derived as running and has no active stage.
- [x] 1.5 BUG-896 — `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: under syncStale the accept-pack control is disabled and does not POST.
- [x] 1.6 BUG-897 — `tests/lib/host/host-session-link.spec.ts` :: a session auto-linked once relinks after a valid bind to another case.
- [x] 1.7 BUG-898 — `tests/lib/host/host-session-link.spec.ts` :: a verified session relinks a stale owner through session/enter.
- [x] 1.8 BUG-899 — `tests/lib/host/host-reanchor-and-breaker.spec.ts` :: read-only bizsim_check and bizsim_calc preview stay exempt while the breaker is tripped.
- [x] 1.9 BUG-900 — `tests/lib/host/host-apply.spec.ts` :: Loader config rejects a non-string defaultWorkspace.env value.
- [x] 1.10 BUG-901 — `tests/lib/host/host-credentials.spec.ts` :: a valid four-space refs document yields the candidate names.
- [x] 1.11 BUG-902 — `tests/cli/init-workspace.e2e.ts` :: BSIM_CASES is refused before bsim init writes.
- [x] 1.12 BUG-903 — `tests/cli/setup-data.e2e.ts` :: doctor fails a setup record that still carries casesRoot.
- [x] 1.13 BUG-904 — `tests/cli/setup-data.e2e.ts` :: the doctor --data setup-record delete hint is profile-scoped.
- [x] 1.14 BUG-905 — `tests/cli/concurrency.e2e.ts` :: adopt --move waits for or refuses a live writer lock.
- [x] 1.15 BUG-906 — `tests/cli/uninstall.e2e.ts` :: a failed setup-record removal leaves the profile patch byte-identical.
- [x] 1.16 BUG-907 — `tests/cli/agent-pack-writers.e2e.ts` :: trace --write and a failing check refuse an agent-pack mismatch without writing.
- [x] 1.17 BUG-908 — `tests/lib/run/state-sequence-invariants.spec.ts` :: a null rerun watermark still refuses evidence that predates invalidated_at.
- [x] 1.18 BUG-909 — `tests/lib/run/review-route.spec.ts` :: rerun does not erase a human review_route stop.
- [x] 1.19 BUG-917 — `tests/lib/run/round2-writer-roundtrip.spec.ts` :: research record round-trips a comment delimiter or CRLF URL through checkSources.
- [x] 1.20 BUG-918 — `tests/lib/gates/did-settlement.e2e.ts` :: every B-*/DEC-*/SRC-* and named evidence file in FINAL sections resolves.
- [x] 1.21 BUG-919 — `tests/lib/gates/bilingual-gates.spec.ts` :: a placeholder in the Evidence map claim cell fails final and brief.
- [x] 1.22 BUG-920 — `tests/lib/method/round1-numeric-truth.spec.ts` :: a unit naming two currencies or an unparsed scale token is rejected by the scenario gate.
- [x] 1.23 BUG-921 — `tests/lib/run/run.spec.ts` :: a validated candidate route still needs its candidate PEV-C lane.
- [x] 1.24 BUG-922 — `tests/lib/run/run.spec.ts` :: renderDecisionPack degrades when the brief gate rejects a stale digest.
- [x] 1.25 boundary: keep existing boundary tests green for each subfamily (valid settings, healthy session link, live owner refusal, breaker reset, valid config, two-space credentials, normal init/doctor/adopt/uninstall, readable rerun, valid route, valid research URL, valid FINAL, real units, candidates-phase PEV, clean pack).
- [x] 1.26 BUG-923 — `tests/checks/openspec/archive-change.test.ts` :: a link-only --issue refuses an archived card.
- [x] 1.27 BUG-924 — `tests/checks/dev/run-silent.test.ts` :: run-silent --timeout stops the whole process group.
- [x] 1.28 BUG-925 — `tests/checks/quality/mutants.test.ts` :: mutants --changed-since selects a renamed mutated file from its old path.
- [x] 1.29 BUG-926 — `tests/checks/quality/coverage-gate.test.ts` :: coverage --update refuses a partial lcov and leaves the ledger intact.
- [x] 1.30 BUG-927 — `tests/checks/test/suite-discovery.test.ts` :: multiple --lane flags run only the selected lanes.
- [x] 1.31 boundary: existing archive/coverage/mutants/runner/timeout behaviour stays green.

## 2. Fixes (5 owner subfamilies)

- [x] 2.1 client (892–896): settings read epoch; real composer draft; fingerprint `process.steps`; superseded status; syncStale accept-pack.
- [x] 2.2 host (897–901): linked Set clear; stale-owner listener; breaker read-only exempt; config env types; credentials indentation.
- [x] 2.3 CLI (902–907): BSIM_CASES; doctor casesRoot; doctor --data hint; adopt --move lock; uninstall rollback; trace/check agent pack.
- [x] 2.4 state (908–909): null watermark fail closed; review_route stop blocks rerun.
- [x] 2.5 gates (917–922): research escaping; final refs; placeholder; unit predicate; PEV candidate lane; pack degrade.
- [x] 2.6 dev tooling (923–927): archived-card guard; run-silent process group; mutants --no-renames; coverage --update fail closed + baseline-guard deletion; runner lane filter.

## 3. Integration

- [x] 3.1 Run `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm verify:closeout`, `pnpm typecheck`, `pnpm build:pack`.
- [x] 3.2 Generate per-card reverse patches and fill `## 红绿证据`; `pnpm backlog:prove-red <card>` RED→GREEN for all 29; move cards to 已落修.
- [x] 3.3 Independent review (subagent) and archive the change + all 29 cards.

## 4. Sighting

- [x] 4.1 Real entry: the 29 permanent regressions plus `runtime/round3-hunt/*` PoCs exercise CLI, gates, host, client store and the real whole-client harness.
- [x] 4.2 Falsifier: revert each card's fix hunk; its named regression must go red; restore.

## Delivery Record

- 外部行为: 29 张卡（BUG-892..927）修复：case truth 与 authored truth 一致、fail closed、失败无残留。
- 影响面: `checks/mutants/run.ts`, `checks/quality/baseline-guard.ts`, `checks/test/run.ts`, `checks/verify/coverage.ts`, `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`, `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`, `packages/bizsim-pack/scripts/bsim/commands/ingest.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/setup.ts`, `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts`, `packages/bizsim-pack/scripts/bsim/workspace.ts`, `packages/bizsim-pack/src/client/contract/settings.ts`, `packages/bizsim-pack/src/client/contract/situation.ts`, `packages/bizsim-pack/src/client/contract/stage-spine.ts`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/host/credentials.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/host/session-link.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `tests/checks/dev/run-silent.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/quality/coverage-gate.test.ts`, `tests/checks/quality/mutants.test.ts`, `tests/checks/test/suite-discovery.test.ts`, `tests/cli/agent-pack-writers.e2e.ts`, `tests/cli/concurrency.e2e.ts`, `tests/cli/init-workspace.e2e.ts`, `tests/cli/setup-data.e2e.ts`, `tests/cli/uninstall.e2e.ts`, `tests/contracts/cockpit-client-interactions.spec.ts`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `tests/contracts/cockpit-settings-client.spec.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/contracts/situation-engine.spec.ts`, `tests/contracts/stage-spine.spec.ts`, `tests/helpers/whole-client-harness.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/gates/bilingual-gates.spec.ts`, `tests/lib/gates/did-settlement.e2e.ts`, `tests/lib/host/host-apply.spec.ts`, `tests/lib/host/host-credentials.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/host-session-link.spec.ts`, `tests/lib/method/round1-numeric-truth.spec.ts`, `tests/lib/run/review-route.spec.ts`, `tests/lib/run/round2-writer-roundtrip.spec.ts`, `tests/lib/run/run.spec.ts`, `tests/lib/run/state-sequence-invariants.spec.ts`, `tools/backlog/move.ts`, `tools/dev/run-silent.sh`, `tools/openspec/archive-change.ts`, `tools/backlog/new.ts`, `_backlog/bugs/README.md`
- 验收面: L0
- 证据等级: deterministic test
- 失败类: stale state / projection drift / CLI exit / transaction residue / gate predicate
- 选层理由: 大多是 in-process spec；CLI 行为用 `.e2e.ts`；client 交互用既有 whole-client harness。无 browser/model 参与。
- 台阶: 2
- 实际跑了什么: `pnpm typecheck` PASS；`pnpm test:spec` 168 files / 1634 tests PASS；`pnpm test:e2e` 68 files / 643 tests PASS；`pnpm test:checks` 106 files / 878 tests PASS；`pnpm build:pack` OK；`pnpm verify` 32 gates PASS（`pnpm verify:closeout` exit 0）。
- 证据坐标: design.md Bug cluster 表；各子族的 round3 回归
- 先红检查: 29 条新永久回归修复前分别红（各 implementer 记录在 `runtime/round3-hunt/*/IMPLEMENTATION-EVIDENCE.md` / `RED-GREEN.md`）；逐卡 `prove-red` RED→GREEN。
- 未执行的检查: none
- 归属文件: `checks/mutants/run.ts`, `checks/quality/baseline-guard.ts`, `checks/test/run.ts`, `checks/verify/coverage.ts`, `packages/bizsim-pack/scripts/bsim/commands/adopt.ts`, `packages/bizsim-pack/scripts/bsim/commands/check.ts`, `packages/bizsim-pack/scripts/bsim/commands/doctor.ts`, `packages/bizsim-pack/scripts/bsim/commands/ingest.ts`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.ts`, `packages/bizsim-pack/scripts/bsim/commands/rerun.ts`, `packages/bizsim-pack/scripts/bsim/commands/setup.ts`, `packages/bizsim-pack/scripts/bsim/commands/uninstall.ts`, `packages/bizsim-pack/scripts/bsim/workspace.ts`, `packages/bizsim-pack/src/client/contract/settings.ts`, `packages/bizsim-pack/src/client/contract/situation.ts`, `packages/bizsim-pack/src/client/contract/stage-spine.ts`, `packages/bizsim-pack/src/client/contract/store.ts`, `packages/bizsim-pack/src/client/contract/types.ts`, `packages/bizsim-pack/src/client/contract/viewer-lock.ts`, `packages/bizsim-pack/src/client/decision/dossier-sections.tsx`, `packages/bizsim-pack/src/host/credentials.ts`, `packages/bizsim-pack/src/host/retry-breaker.ts`, `packages/bizsim-pack/src/host/session-link.ts`, `packages/bizsim-pack/src/index.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/pev.ts`, `packages/bizsim-pack/src/lib/gates/sources.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/src/lib/publish.ts`, `packages/bizsim-pack/src/lib/research.ts`, `packages/bizsim-pack/src/lib/trace.ts`, `packages/bizsim-pack/src/shared/methods/multi-period-cashflow.ts`, `packages/bizsim-pack/src/shared/what-if.ts`, `tests/checks/dev/run-silent.test.ts`, `tests/checks/openspec/archive-change.test.ts`, `tests/checks/quality/coverage-gate.test.ts`, `tests/checks/quality/mutants.test.ts`, `tests/checks/test/suite-discovery.test.ts`, `tests/cli/agent-pack-writers.e2e.ts`, `tests/cli/concurrency.e2e.ts`, `tests/cli/init-workspace.e2e.ts`, `tests/cli/setup-data.e2e.ts`, `tests/cli/uninstall.e2e.ts`, `tests/contracts/cockpit-client-interactions.spec.ts`, `tests/contracts/cockpit-client-surfaces.spec.ts`, `tests/contracts/cockpit-settings-client.spec.ts`, `tests/contracts/dsh-whole-client-decision.vitest.ts`, `tests/contracts/situation-engine.spec.ts`, `tests/contracts/stage-spine.spec.ts`, `tests/helpers/whole-client-harness.ts`, `tests/hitl/round1-host-guard-boundary.spec.ts`, `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts`, `tests/lib/delivery/pack.e2e.ts`, `tests/lib/gates/bilingual-gates.spec.ts`, `tests/lib/gates/did-settlement.e2e.ts`, `tests/lib/host/host-apply.spec.ts`, `tests/lib/host/host-credentials.spec.ts`, `tests/lib/host/host-reanchor-and-breaker.spec.ts`, `tests/lib/host/host-session-link.spec.ts`, `tests/lib/method/round1-numeric-truth.spec.ts`, `tests/lib/run/review-route.spec.ts`, `tests/lib/run/round2-writer-roundtrip.spec.ts`, `tests/lib/run/run.spec.ts`, `tests/lib/run/state-sequence-invariants.spec.ts`, `tools/backlog/move.ts`, `tools/dev/run-silent.sh`, `tools/openspec/archive-change.ts`, `tools/backlog/new.ts`, `_backlog/bugs/README.md`

## Deviation Register

- none: no deviation.
