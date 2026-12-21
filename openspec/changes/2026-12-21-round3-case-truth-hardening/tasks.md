# Tasks

## 1. Red tests (24 cards, one independent regression each)

- [ ] 1.1 BUG-892 — `tests/contracts/cockpit-settings-client.spec.ts` :: a read started during an in-flight save does not revert the saved settings.
- [ ] 1.2 BUG-893 — `tests/contracts/dsh-whole-client-decision.vitest.ts` :: resume pending HITL inserts the localized draft into the real composer.
- [ ] 1.3 BUG-894 — `tests/contracts/situation-engine.spec.ts` :: a panel verdict write changes the fingerprint and refetches process detail.
- [ ] 1.4 BUG-895 — `tests/contracts/stage-spine.spec.ts` :: a superseded run is not derived as running and has no active stage.
- [ ] 1.5 BUG-896 — `tests/lib/cockpit/round1-cockpit-truth-boundaries.spec.ts` :: under syncStale the accept-pack control is disabled and does not POST.
- [ ] 1.6 BUG-897 — `tests/lib/host/host-session-link.spec.ts` :: a session auto-linked once relinks after a valid bind to another case.
- [ ] 1.7 BUG-898 — `tests/lib/host/host-session-link.spec.ts` :: a verified session relinks a stale owner through session/enter.
- [ ] 1.8 BUG-899 — `tests/lib/host/host-reanchor-and-breaker.spec.ts` :: read-only bizsim_check and bizsim_calc preview stay exempt while the breaker is tripped.
- [ ] 1.9 BUG-900 — `tests/lib/host/host-apply.spec.ts` :: Loader config rejects a non-string defaultWorkspace.env value.
- [ ] 1.10 BUG-901 — `tests/lib/host/host-credentials.spec.ts` :: a valid four-space refs document yields the candidate names.
- [ ] 1.11 BUG-902 — `tests/cli/init-workspace.e2e.ts` :: BSIM_CASES is refused before bsim init writes.
- [ ] 1.12 BUG-903 — `tests/cli/setup-data.e2e.ts` :: doctor fails a setup record that still carries casesRoot.
- [ ] 1.13 BUG-904 — `tests/cli/setup-data.e2e.ts` :: the doctor --data setup-record delete hint is profile-scoped.
- [ ] 1.14 BUG-905 — `tests/cli/concurrency.e2e.ts` :: adopt --move waits for or refuses a live writer lock.
- [ ] 1.15 BUG-906 — `tests/cli/uninstall.e2e.ts` :: a failed setup-record removal leaves the profile patch byte-identical.
- [ ] 1.16 BUG-907 — `tests/cli/agent-pack-writers.e2e.ts` :: trace --write and a failing check refuse an agent-pack mismatch without writing.
- [ ] 1.17 BUG-908 — `tests/lib/run/state-sequence-invariants.spec.ts` :: a null rerun watermark still refuses evidence that predates invalidated_at.
- [ ] 1.18 BUG-909 — `tests/lib/run/review-route.spec.ts` :: rerun does not erase a human review_route stop.
- [ ] 1.19 BUG-917 — `tests/lib/run/round2-writer-roundtrip.spec.ts` :: research record round-trips a comment delimiter or CRLF URL through checkSources.
- [ ] 1.20 BUG-918 — `tests/lib/gates/did-settlement.e2e.ts` :: every B-*/DEC-*/SRC-* and named evidence file in FINAL sections resolves.
- [ ] 1.21 BUG-919 — `tests/lib/gates/bilingual-gates.spec.ts` :: a placeholder in the Evidence map claim cell fails final and brief.
- [ ] 1.22 BUG-920 — `tests/lib/method/round1-numeric-truth.spec.ts` :: a unit naming two currencies or an unparsed scale token is rejected by the scenario gate.
- [ ] 1.23 BUG-921 — `tests/lib/run/run.spec.ts` :: a validated candidate route still needs its candidate PEV-C lane.
- [ ] 1.24 BUG-922 — `tests/lib/run/run.spec.ts` :: renderDecisionPack degrades when the brief gate rejects a stale digest.
- [ ] 1.25 boundary: keep existing boundary tests green for each subfamily (valid settings, healthy session link, live owner refusal, breaker reset, valid config, two-space credentials, normal init/doctor/adopt/uninstall, readable rerun, valid route, valid research URL, valid FINAL, real units, candidates-phase PEV, clean pack).

## 2. Fixes (5 owner subfamilies)

- [ ] 2.1 client (892–896): settings read epoch; real composer draft; fingerprint `process.steps`; superseded status; syncStale accept-pack.
- [ ] 2.2 host (897–901): linked Set clear; stale-owner listener; breaker read-only exempt; config env types; credentials indentation.
- [ ] 2.3 CLI (902–907): BSIM_CASES; doctor casesRoot; doctor --data hint; adopt --move lock; uninstall rollback; trace/check agent pack.
- [ ] 2.4 state (908–909): null watermark fail closed; review_route stop blocks rerun.
- [ ] 2.5 gates (917–922): research escaping; final refs; placeholder; unit predicate; PEV candidate lane; pack degrade.

## 3. Integration

- [ ] 3.1 Run `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:checks`, `pnpm verify:closeout`, `pnpm typecheck`, `pnpm build:pack`.
- [ ] 3.2 Generate per-card reverse patches and fill `## 红绿证据`; `pnpm backlog:prove-red <card>` RED→GREEN for all 24; move cards to 已落修.
- [ ] 3.3 Independent review (subagent) and archive the change + all 24 cards.

## 4. Sighting

- [ ] 4.1 Real entry: the 24 permanent regressions plus `runtime/round3-hunt/*` PoCs exercise CLI, gates, host, client store and the real whole-client harness.
- [ ] 4.2 Falsifier: revert each card's fix hunk; its named regression must go red; restore.

## Delivery Record

- 外部行为: 24 张卡（BUG-892..909, 917..922）修复：case truth 与 authored truth 一致、fail closed、失败无残留。
- 影响面: `packages/bizsim-pack/src/client/contract/settings.ts`, `store.ts`, `studio-store.ts`, `stage-spine.ts`, `situation.ts`, `viewer-lock.ts`, `src/client/decision/dossier-sections.tsx`, `src/host/session-link.ts`, `retry-breaker.ts`, `credentials.ts`, `src/lib/publish.ts`, `present-receipt.ts`, `decisions.ts`, `research.ts`, `src/lib/gates/final.ts`, `brief.ts`, `scenario.ts`, `pev.ts`, `src/lib/pack.ts`, `src/shared/what-if.ts`, `scripts/bsim/commands/{lifecycle,setup,doctor,adopt,uninstall,ledger,check,rerun}.ts`（修复后按实际 git diff 对账）
- 验收面: L0
- 证据等级: deterministic test
- 失败类: stale state / projection drift / CLI exit / transaction residue / gate predicate
- 选层理由: 大多是 in-process spec；CLI 行为用 `.e2e.ts`；client 交互用既有 whole-client harness。无 browser/model 参与。
- 台阶: 2
- 实际跑了什么: （完成后填实际命令与数字）
- 证据坐标: design.md Bug cluster 表；各子族的 round3 回归
- 先红检查: （完成后填）
- 未执行的检查: （完成后填）

## Deviation Register

- none: no deviation.
