# Proposal: session-summary-fidelity-and-publish-freeze

## Why

Two trace fidelity defects appeared in frozen deliverables (`BUG-317`):
1. `contentText` in `packages/bizsim-pack/src/lib/session-log.mjs` fell back to `.text` across arrays lacking `type: 'text'`, leaking `{ type: 'reasoning', text }` blocks into `lastAssistant` and `assistantText` (even letting reasoning-only sessions appear to have visible assistant output in `check:trace`). Also `summarizeSessionLog` only counted `team/member` in `counts.teamMembers`, missing `subagent/catalog` events.
2. `publishRun` (`packages/bizsim-pack/src/lib/publish.mjs`) did not refresh `logs/session-summary.json` after `present` / `publish` / `update_goal complete` / `turn/end`, leaving closed+published cases frozen at premature `turns: 0, goal.phase: active` snapshots when moved off `DSH_HOME`.

## 可观察断言

- 入口: `summarizeSessionLog` / `bsim check <run> --gate trace` / `bsim publish <run>` -> 迁移离线案例后运行 `bsim trace <run>`
- 看到: `assistantText` 与 `lastAssistant` 仅提取对用户可见文本而排除 `reasoning`/`thinking` 思考块（仅含思考块时 `check:trace` 拒批），`counts.teamMembers` 计入子代理目录事件，且 `bsim publish` 时刷新冻结的 `logs/session-summary.json`。
- 反例: 若 `contentText` 退回读取 `reasoning` 块或 `publish.mjs` 不调用 `freezeTraceSummary`，`tests/lib/evidence/session-log.spec.mjs` (`summarizeSessionLog excludes reasoning blocks from assistantText/lastAssistant and publish refreshes frozen summary`) 与 `tests/lib/evidence/trace.spec.mjs` 必红。

## What Changes

- Exclude `type: 'reasoning'` and `type: 'thinking'` blocks from `contentText` in `packages/bizsim-pack/src/lib/session-log.mjs`, and count `subagent/catalog` entries in `counts.teamMembers`.
- Refresh `logs/session-summary.json` via `freezeTraceSummary(runDir)` inside `accept` in `packages/bizsim-pack/src/lib/publish.mjs` when `DSH_HOME` is readable.
- Add regression tests in `tests/lib/evidence/session-log.spec.mjs` and `tests/lib/evidence/trace.spec.mjs`, and update the legacy `session-log.spec.mjs` synthetic assertion that previously expected `'only reasoning'`.
- 明确不做：不把原始 `DSH` 会话日志文件拷贝进案例包，也不改变离线无日志时 `publish` 依靠 `logs/present.jsonl` 收据降级通过的契约。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `run-protocol`: Refresh frozen `logs/session-summary.json` on publish in `A closed run keeps a frozen trace summary`.
- `run-gates`: Ignore `reasoning`/`thinking` blocks when verifying visible assistant output in `The trace gate requires a completed turn with provable provenance`.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/publish.mjs`, `tests/lib/evidence/session-log.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`
- Compatibility: string `content` and `type: 'text'` blocks remain unchanged; best-effort freeze preserves `publish` offline fallback when `DSH_HOME` is absent.
- Acceptance: `session-log.spec.mjs`, `trace.spec.mjs`, `publish.spec.mjs`, `cockpit-process.spec.mjs`, `document-only.test.mjs`, `pnpm typecheck`, and `pnpm backlog:prove-red` PASS.

## Decomposition

- source_issue: `BUG-317-frozen-session-summary-premature-and-reasoning-leak`
- change_count: 1
- this_change: session-summary-fidelity-and-publish-freeze
- carried_issues: none
- why_this_many: One execution-projection fidelity & freeze lifecycle pair between `session-log.mjs` and `publish.mjs`.
- not_split_because: Freezing at publish captures the cleaned `summarizeSessionLog` output (`lastAssistant`, `turns`, `teamMembers`, `goal`).
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.mjs`
- seam: protocol
- bounded question: How should session summary extraction exclude reasoning blocks and keep frozen post-publish snapshots current?
- adjacent contracts: `freezeTraceSummary` (`src/lib/trace.mjs`), `accept` (`src/lib/publish.mjs`), `checkTrace` (`src/lib/gates/trace.mjs`)
- evidence seam: `tests/lib/evidence/session-log.spec.mjs`, `tests/lib/evidence/trace.spec.mjs`
- not in scope: storing raw DSH event logs inside run directories or changing `receipt-only` offline publish
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.mjs`
- discovery entry: `bsim trace <run>` / `bsim check <run> --gate trace` / `bsim publish <run>`
- earliest capture layer: `tests/lib/evidence/session-log.spec.mjs`
