---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
review: agent
reviewed: 2026-12-23
reviewer: subagent:437a3ca9-025b-4f4e-9e04-47a522547a94
review_note: pnpm backlog:prove-red BUG-1104-store-terminal-failure-codes-omit-route-codes -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)
---

# BUG-1104: Client store TERMINAL_FAILURE_CODES omits run-set-as-workspace, invalid-run, and projection-unreadable

## 症状

When `bizsim/projection` returns HTTP 404 `run-set-as-workspace`, HTTP 400 `invalid-run`, or HTTP 400 `projection-unreadable` after a session previously loaded valid data, `store.ts` retains stale case data (`syncStale: true`) and leaves `passiveBySession` stale.

## 根因

`packages/bizsim-pack/src/client/contract/store.ts` (`TERMINAL_FAILURE_CODES`, `load`) omits three non-transient terminal codes emitted by `routes.ts`. Boundary: transient 5xx/network failures may keep stale data marked `syncStale: true`.

## 复现

Pre-seed `entry("session:s-term").data` and return each code:
- `run-set-as-workspace` (404) → `{ retainedStaleData: true, syncStale: true }`
- `invalid-run` (400) → `{ retainedStaleData: true, syncStale: true }`
- `projection-unreadable` (400) → `{ retainedStaleData: true, syncStale: true }`

## 本该红的检查

缺少 `projectionRoute` 终态错误码集合与客户端 `TERMINAL_FAILURE_CODES` 的 owner-pair 校验（Round 6 `BUG-1039` 仅补了部分 code）。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/cockpit/round7-cockpit-and-client.spec.ts` :: `clears stale data on run-set-as-workspace, invalid-run, and projection-unreadable codes`

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "clears stale data on run-set-as-workspace, invalid-run, and projection-unreadable codes" tests/lib/cockpit/round7-cockpit-and-client.spec.ts` -> failed with reverse patch applied
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-1104-store-terminal-failure-codes-omit-route-codes` -> RED (reverse patch) -> GREEN (clean HEAD at 6df9fa3c)

```diff
diff --git b/packages/bizsim-pack/src/client/contract/store.ts a/packages/bizsim-pack/src/client/contract/store.ts
index 6734fe9a..5fc0a49c 100644
--- b/packages/bizsim-pack/src/client/contract/store.ts
+++ a/packages/bizsim-pack/src/client/contract/store.ts
@@ -249,9 +249,6 @@ const TERMINAL_FAILURE_CODES = new Set([
   'no-run',
   'no-case',
   'not-a-run',
-  'run-set-as-workspace',
-  'invalid-run',
-  'projection-unreadable',
   'state-unreadable',
   'state-invalid',
   'symlink-run',
```

## 修复关联

- `packages/bizsim-pack/src/client/contract/store.ts` (`TERMINAL_FAILURE_CODES`, `load`)
- `packages/bizsim-pack/src/cockpit/routes.ts` (`projectionRoute`)
- 来源：Round 7 Hunter #4。
