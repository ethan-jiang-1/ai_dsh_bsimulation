# Proposal: bare-uuid-subagent-session-discovery

## Why

DSH v4 child subagent sessions created via `@deepseek-ai/dsh-tool-subagent` store their session logs under bare RFC-4122 UUID directory names (`77d549fe-2627-47ed-8c0f-bac0a694d251`) rather than `session-<uuid>`. However, `packages/bizsim-pack/src/lib/session-log.mjs` (`SESSION_ID = /^session-[A-Za-z0-9-]+$/`) and `packages/bizsim-pack/src/lib/gates/pev.mjs` (`checkValidatorEvidence` checking `/^session-/`) reject bare UUIDs, causing `listChildSubagents`, `findSessionDir`, `hasSessionLog`, and `buildProcessDetail().subagents` to return empty arrays (`[]`) on real runs and causing `check:pev` to reject bare-UUID `validated_by` ids (`BUG-312`).

## 可观察断言

- 入口: 在 `DSH_HOME` 含真实裸 UUID 子代理日志的案例上调用 `GET /bizsim/projection?detail=process`（或 `listChildSubagents`）及 `bsim check <run> --gate pev`。
- 看到: `buildProcessDetail().subagents` 列出全部裸 UUID 子代理（含 `available: true` 与角色标签），且 `check:pev` 接受合法 `validator` 裸 UUID 作为 `validated_by` 并拒绝非 `validator` 子会话或路径穿越目录。
- 反例: 若 `session-log.mjs` 退回只匹配 `/^session-[A-Za-z0-9-]+$/`，`tests/lib/evidence/session-log.spec.mjs :: listChildSubagents and process projection discover bare-UUID DSH subagent sessions` 立即变红。

## What Changes

- Export `isSessionId` from `packages/bizsim-pack/src/lib/session-log.mjs` accepting both `session-[A-Za-z0-9-]+` and bare RFC-4122 UUIDs (`^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i`), while still rejecting traversal, hidden dirs, and arbitrary directory names.
- Reuse `isSessionId` in `packages/bizsim-pack/src/lib/gates/pev.mjs` (`checkValidatorEvidence`) so bare-UUID `validator` child sessions validate cleanly and non-validator bare UUIDs remain rejected.
- Update pinned module exports in `tests/contracts/module-surface.spec.mjs`, add permanent regressions in `tests/lib/evidence/session-log.spec.mjs` and `tests/lib/gates/pev-contract.e2e.mjs`, and add delta specs for `cockpit` and `run-gates`.
- 明确不做：不改变根会话 `session-<id>` 的 `attachSession` 契约，不扫描隐藏目录或符号链接目录。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: Discover bare-UUID DSH child subagent sessions in `session-log` and `buildProcessDetail().subagents`.
- `run-gates`: Accept bare-UUID `validator` child session ids in `checkPev` while continuing to reject non-validator child sessions.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/session-log.mjs`, `packages/bizsim-pack/src/lib/gates/pev.mjs`, `tests/contracts/module-surface.spec.mjs`, `tests/lib/evidence/session-log.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`
- Compatibility: `session-<id>` format remains fully supported; path traversal and non-session directories stay rejected.
- Acceptance: `session-log.spec.mjs`, `cockpit-process.spec.mjs`, `pev-contract.e2e.mjs`, `case-boundaries.e2e.mjs`, and `module-surface.spec.mjs` pass after failing red on the unfixed tree (`BUG-312`).

## Decomposition

- source_issue: `BUG-312-cockpit-subagents-empty-for-uuid-child-sessions`
- change_count: 1
- this_change: bare-uuid-subagent-session-discovery
- carried_issues: none
- why_this_many: One shared session-id recognition contract across `session-log.mjs` and `pev.mjs`.
- not_split_because: `isSessionId` in `session-log.mjs` is the single owner consumed by `process.mjs` and `pev.mjs`.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/session-log.mjs`
- seam: gate
- bounded question: Which session id shapes should DSH child session discovery and PEV validator verification accept?
- adjacent contracts: `buildProcessDetail` (`src/cockpit/process.mjs`) and `checkValidatorEvidence` (`src/lib/gates/pev.mjs`)
- evidence seam: `tests/lib/evidence/session-log.spec.mjs`, `tests/lib/gates/pev-contract.e2e.mjs`
- not in scope: `attachSession` root-session id validation or `trace.mjs` workspace scan
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/session-log.mjs`
- discovery entry: `ProcessTab` / `bsim check --gate pev`
- earliest capture layer: `session-log.mjs` (`isSessionId`)
