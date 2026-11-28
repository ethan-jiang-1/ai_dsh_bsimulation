# Tasks

## 1. Support bare-UUID DSH subagent session ids in one owner

- [x] 1.1 Add failing regression tests in `tests/lib/evidence/session-log.spec.mjs` and `tests/lib/gates/pev-contract.e2e.mjs` (`BUG-312`)
- [x] 1.2 Export `isSessionId` from `packages/bizsim-pack/src/lib/session-log.mjs` (accepting `session-*` and bare UUIDs), reuse it in `packages/bizsim-pack/src/lib/gates/pev.mjs`, and update `tests/contracts/module-surface.spec.mjs`
- [x] 1.3 Run `pnpm backlog:prove-red BUG-312-cockpit-subagents-empty-for-uuid-child-sessions`, obtain independent subagent review, and update `docs/reference/spec-trace.md`

## 2. Sighting

- [x] 2.1 Real entry: `buildProcessDetail` and `listChildSubagents` return bare-UUID child subagents with `available: true`, and `check:pev` accepts a validator bare-UUID while rejecting non-validator UUIDs
- [x] 2.2 Falsifier: restore `SESSION_ID`-only matching in `session-log.mjs`; `session-log.spec.mjs` and `prove-red` fail red

## Delivery Record

- 外部行为: `listChildSubagents`、`findSessionDir`、`hasSessionLog` 与 Cockpit Process 视图可正常发现真实 DSH 裸 UUID 子代理会话；`check:pev` 接受真实的 `validator` 裸 UUID 子会话 ID 并拒绝非 `validator` 子会话。
- 影响面: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `tests/contracts/module-surface.spec.mjs`, `tests/lib/evidence/session-log.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `node --test tests/lib/evidence/session-log.spec.mjs tests/lib/cockpit/cockpit-process.spec.mjs tests/lib/gates/pev-contract.e2e.mjs tests/contracts/module-surface.spec.mjs tests/installation/case-boundaries.e2e.mjs && pnpm typecheck`
- 证据坐标: `tests/lib/evidence/session-log.spec.mjs :: listChildSubagents and process projection discover bare-UUID DSH subagent sessions`
- 先红检查: `node --test --test-name-pattern="listChildSubagents and process projection discover bare-UUID DSH subagent sessions" tests/lib/evidence/session-log.spec.mjs` failed before fix (`null !== '.../77d549fe-...'`); `tests/lib/gates/pev-contract.e2e.mjs` failed before fix (`validated_by 77d549fe-... must be validator or a validator child session id`)
- 未执行的检查: 无

## Deviation Register

- none: unified `isSessionId` predicate across `session-log.mjs` and `pev.mjs` | no deviation
