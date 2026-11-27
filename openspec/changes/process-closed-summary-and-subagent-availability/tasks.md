# Tasks

## 1. Process closed summary and subagent log availability

- [x] 1.1 Add failing regression test in `tests/lib/cockpit/cockpit-process.spec.mjs` (`BUG-306`) and update `tests/contracts/cockpit-documents.spec.mjs`
- [x] 1.2 Gate `closedDelivered` (`cockpit/process.mjs`), add `hasSessionLog` (`lib/session-log.mjs`), add `process.subagentUnavailable` (`dictionaries-{zh,en}.mjs`), disable unavailable subagent buttons (`surfaces/process.mjs`), and rebuild `client.js`
- [x] 1.3 Prove red->green via `pnpm backlog:prove-red` and update `docs/reference/spec-trace.md` on archive

## 2. Sighting

- [x] 2.1 Real entry: `ProcessTab` on `validated` run with `FINAL.md` shows `待关闭与交付`, and missing `state.subagents` id shows disabled unavailable button
- [x] 2.2 Falsifier: remove `phase.state !== 'pending'` and `sub.available === false` checks; regression test and `prove-red` fail red

## Delivery Record

- 外部行为: 非 `closed` 阶段即使存在 `deliverables/FINAL.md` 也仅摘要为 `待关闭与交付`；缺失子会话日志的条目在 `Process` 中明确显示不可用且禁用打开操作，不再打开空白分屏。
- 影响面: `packages/bizsim-pack/src/cockpit/process.mjs`, `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/client/surfaces/process.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/client.js`, `tests/lib/cockpit/cockpit-process.spec.mjs`, `tests/contracts/cockpit-documents.spec.mjs`
- 验收面: L0, L1, L2
- 证据等级: deterministic test, accepted-contract consistency
- 实际跑了什么: `pnpm build:client && node --test tests/lib/cockpit/cockpit-process.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/checks/gates/document-only.test.mjs && pnpm typecheck`
- 证据坐标: `tests/lib/cockpit/cockpit-process.spec.mjs :: unclosed phase never claims closedDelivered summary and missing subagent session surfaces clear unavailable state`
- 先红检查: `node --test tests/lib/cockpit/cockpit-process.spec.mjs` failed before fix (`closedDelivered !== closedPending`)
- 未执行的检查: 无

## Deviation Register

- none: scoped server+client ProcessTab fix for `BUG-306` | no deviation
