# Tasks

## 1. RED Tests & Implementation

- [x] 1.1 Update `tests/lib/evidence/session-log.spec.mjs` and add `summarizeSessionLog excludes reasoning blocks from assistantText/lastAssistant and publish refreshes frozen summary` plus trace verification in `tests/lib/evidence/trace.spec.mjs`; confirm RED before editing `src/`.
- [x] 1.2 Update `contentText` and `summarizeSessionLog` in `packages/bizsim-pack/src/lib/session-log.mjs` and call `freezeTraceSummary(runDir)` inside `accept` in `packages/bizsim-pack/src/lib/publish.mjs`.

## 2. Sighting

- [x] 2.1 Real entry: `summarizeSessionLog` ignores `reasoning`/`thinking` blocks, `check:trace` rejects reasoning-only output, and `publishRun` updates `logs/session-summary.json`.
- [x] 2.2 Falsifier: revert `contentText` reasoning guard and `publish.mjs` `freezeTraceSummary` call; `session-log.spec.mjs` fails RED (`pnpm backlog:prove-red`).

## Delivery Record

- 外部行为: `contentText` 排除 `reasoning`/`thinking` 思考块以避免污染 `assistantText`/`lastAssistant` 及放行无可见文本的坏会话，`counts.teamMembers` 计入 `subagent/catalog`，且 `publishRun` 在 `accepted_working_view` 时刷新 `logs/session-summary.json`（保留 `DSH_HOME` 缺失时的 `receipt-only` 降级能力）。
- 影响面: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/publish.mjs`, `tests/lib/evidence/session-log.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`
- 验收面: L1
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/evidence/session-log.spec.mjs tests/lib/evidence/trace.spec.mjs tests/lib/delivery/publish.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/checks/gates/document-only.test.mjs && pnpm typecheck` -> 111/111 pass + typecheck PASS
- 证据坐标: `tests/lib/evidence/session-log.spec.mjs :: summarizeSessionLog excludes reasoning blocks from assistantText/lastAssistant and publish refreshes frozen summary`
- 先红检查: `node --test --test-name-pattern="summarizeSessionLog excludes reasoning blocks from assistantText/lastAssistant and publish refreshes frozen summary" tests/lib/evidence/session-log.spec.mjs` -> FAIL (`'more hidden thinking' !== 'visible reply'`)
- 未执行的检查: `pnpm verify` 与全量 `pnpm test` 将于全部 bug 收口后统一执行

## Deviation Register

- none: single ownership in `session-log.mjs` + `publish.mjs` | no deviation
