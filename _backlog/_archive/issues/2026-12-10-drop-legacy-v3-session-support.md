---
status: 已结
opened: 2026-12-10
type: Task
review: agent
reviewed: 2026-12-10
reviewer: subagent:b8eeaf0a-ffca-44be-bbb8-c6fbfeaa1b9b
review_note: AC1: session-log.ts SUPPORTED_GENERATIONS=[v4] + inspectSessionDir + catalog-only childSessionCandidates (tests/lib/evidence/session-log-cost.spec.ts, session-log.spec.ts); AC2: publish.ts uses SUPPORTED_GENERATIONS + trajectory-diagnose.ts catalog-only loadBucketTree (tests/contracts/defensive-coverage.spec.ts, trajectory-diagnose.spec.ts); AC3: run/evidence spec delta + rejected/run.md R-022 + {v3}/{v5}/{v3,v4}/{v4,v5} tests (tests/lib/evidence/session-adapter.e2e.ts); AC4: typecheck/lint/verify:fast 29/29 + 171 targeted tests + 1393 test:spec + independent review PASS
---

# Issue: Drop legacy DSH v3 session-log support and bucket-scan fallback

## 问题与期望结果

Pinned `vendor/dsh` is on session format `v4` (`SESSION_FORMAT_VERSION = 4`), where every local child subagent is recorded via `subagent/catalog` events on its parent log and historical v3 logs are migrated by DSH itself. Keeping legacy DSH `v3` session-log compatibility (`SUPPORTED_GENERATIONS = ['v4', 'v3']`) and the pre-catalog single-bucket fallback (`realChildDirs`, `sessionLogGeneration`, `authoritative` branching in `session-log.ts`, and the fallback loop in `trajectory-diagnose.ts::loadBucketTree`) adds dead compatibility branches and splits the mental model of child discovery.

Per explicit rolling-forward user direction (2026-12-10), drop legacy DSH `v3` session-log support and the bucket-scan fallback entirely:

1. Supported session-log generation is `v4` only (`SUPPORTED_GENERATIONS = ['v4']`). Legacy `session.v3.jsonl` / `session.v3.jsonl.zstd` logs fail closed as unsupported generations (`unsupported: ['v3']`) naming `v4`.
2. Child-session discovery (`childSessionCandidates`, `listChildSubagents`, `traceFacts`, `diagnoseRun`) is unconditionally `subagent/catalog`-authoritative with zero workspace-bucket directory scanning.
3. `publish.ts` reads `SUPPORTED_GENERATIONS` from `session-log.ts` instead of hardcoding `v4/v3`.

## 当前情况

- `packages/bizsim-pack/src/lib/session-log.ts`: declares `SUPPORTED_GENERATIONS = ['v4', 'v3']`, maintains `sessionLogGeneration`, `realChildDirs`, and `{ ids, authoritative }` branching in `readParentCatalog` / `childSessionCandidates` solely for pre-catalog v3 logs.
- `packages/bizsim-pack/src/lib/publish.ts:184`: hardcodes `this pack supports v4/v3`.
- `packages/bizsim-pack/src/lib/trajectory-diagnose.ts`: keeps `hasCatalog` and a secondary `childSessionCandidates` + `readSessionHeader` fallback loop in `loadBucketTree` solely for pre-catalog v3 logs.
- `openspec/specs/run/evidence/spec.md`: lists `v3`/`v4` as supported generations and keeps a legacy DSH v3 single-bucket fallback scenario.
- `openspec/rejected/run.md` (`R-022`): mentions the pre-catalog legacy fallback in its `Instead` clause.

## 未决问题

- 无（用户已明确拍板放弃过老的 DSH v3 兼容与扫桶回退，按滚动开发推进）。

## 下一步

- [ ] 通过 OpenSpec change `drop-legacy-v3-session-support` 移除 v3 代际支持与扫桶回退、更新 `run/evidence` spec 与测试并归档。

## 方案与取舍

- 已排查 `openspec/rejected/run.md` 与 `openspec/triggers.md`：
  - 命中 `R-021`（unsupported session-log generations 必须 fail closed，不静默降级）：本变更完全遵循 `R-021`，`v3` 与 `v5` 一样走 `unsupported` 显式报错。
  - 命中 `R-022`（禁止扫全 home 或 mtime cap，要求 `subagent/catalog` 为权威）：本变更进一步收紧 `R-022` 的 `Instead` 路线，彻底去掉 pre-catalog legacy 扫桶回退，不构成 reopen/supersede。
  - `openspec/triggers.md` 无相关未触发项受影响。
- 取舍：不保留“仅读 v3 但不扫桶”的中间态，因为 DSH 早已切至 v4 且仓库内除 3 个专门测 v3 回退的单测外无任何 `session.v3` 夹具；直接将 `SUPPORTED_GENERATIONS` 收敛为 `['v4']` 最简洁无分叉。

## 验收标准

- AC1: `packages/bizsim-pack/src/lib/session-log.ts` declares `SUPPORTED_GENERATIONS = ['v4']`, deletes `realChildDirs` / `sessionLogGeneration` / bucket-scan fallback, and makes `readParentCatalog` / `childSessionCandidates` unconditionally `subagent/catalog`-only (`corrupt` or missing parent log returns `[]` with zero sibling opens).
- AC2: `packages/bizsim-pack/src/lib/publish.ts` derives its supported-generations error message from `SUPPORTED_GENERATIONS` (no hardcoded `v4/v3`), and `packages/bizsim-pack/src/lib/trajectory-diagnose.ts::loadBucketTree` uses a single catalog-only path without the legacy fallback loop.
- AC3: `openspec/specs/run/evidence/spec.md` (via change delta) and `openspec/rejected/run.md` (`R-022` `Instead`) reflect v4-only generations and unconditional catalog-only discovery; `v3` logs are explicitly tested as unsupported generation `['v3']` across lookup, trace gate, publish, and zero-sibling-open evidence tests.
- AC4: `pnpm verify:fast`, `pnpm typecheck`, `pnpm lint`, `pnpm test:spec`, affected e2e suites, and independent read-only review all PASS; `vendor/dsh` remains untouched.

## Change map

- change_count: 1
- changes: drop-legacy-v3-session-support
- why_this_many: Single `run/evidence` contract refinement dropping legacy DSH v3 session-log generation support and bucket-scan fallback across `session-log.ts`, `publish.ts`, and `trajectory-diagnose.ts`.
- not_split_because: Generation list, catalog-only child discovery, spec delta, and regression tests are one atomic contract cutover.
- landing_order: 1/1

## 落地关联

- change: `drop-legacy-v3-session-support` (archived 2026-12-10)
