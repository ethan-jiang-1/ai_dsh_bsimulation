---
status: 已修
opened: 2026-12-02
severity: P1
fix: case-move-lock-and-archive-refusal
review: agent
reviewed: 2026-12-03
reviewer: subagent:2dd7eac5-ba6e-4af6-91d0-fa9cb115e516
review_note: independent review PASS; backlog:prove-red BUG-358-restore-purge-bypass-writer-lock RED then GREEN
---

# BUG-358: bsim restore and purge move or delete a bundle without taking the writer lock

## 症状

`openspec/specs/run/protocol/spec.md` §A case move joins the writer lock 要求移动案件目录的操作加入写锁并在写锁预算内等待活跃持锁者。`BUG-344` 仅对 `archiveCase` 调用点加锁，`bsim restore` 与 `bsim purge` 仍不取 `.bsim.lock`，在活跃持锁者持锁期间仍立即执行移动或递归删除。

## 根因

- **trigger**：`bsim restore` 或 `bsim purge` 与一个持锁 writer 并发。
- **mechanism**：`packages/bizsim-pack/src/lib/case-ops.mjs::withCaseMove` 是 `archiveCase`、`restoreCase` 与 `purgeCase` 共用的移动骨架，但锁只加在 `case-archive.mjs::archiveCase` 的调用点上，骨架本身未强制 `lockSource`；`restoreCase` 和 `purgeCase` 直接移动/递归删除源目录，绕过 `state.mjs::withLock`。
- **owner**：`packages/bizsim-pack/src/lib/case-ops.mjs::withCaseMove` 与 `packages/bizsim-pack/src/lib/case-archive.mjs`（`archiveCase`、`restoreCase`、`purgeCase`）。
- **boundary**：`--to` 改名、sidecar 校验、目标非空拒绝与无锁时的顺序操作保持不变；`restore` 搬走后也不得在目标目录残留 `.bsim.lock`。
- **falsifier**：反向补丁把 `withCaseMove` 的 `lockSource` 与 `restoreCase`/`purgeCase` 的锁选项撤掉，持锁期间 `restore`/`purge` 不再等待而是立刻抢跑或删掉持锁目录，回归变红。

## 复现

```sh
node --test --test-name-pattern="restore and purge wait for a live writer lock" tests/cli/concurrency.e2e.mjs
```

## 本该红的检查

- **并发入口**：`tests/cli/concurrency.e2e.mjs` 只覆盖 writer × writer 与 writer × archive，没有 writer × restore/purge 的交错。
- **粒度一致**：`withCaseMove` 是三个命令共用的移动骨架，但锁只加在 `archiveCase` 的调用点上；骨架本身没有"移动必须持锁"的断言。

## 修复编组

- 编组: cluster
- 共同契约: case move lock lifecycle (`run/protocol::A case move joins the writer lock`): all case moves (`archive`/`restore`/`purge`) hold the writer lock via `withCaseMove`, clean carried locks exception-safely in `finally`, turn post-archive `ENOENT` into a readable `.archive` refusal, and never recreate an archived case directory as a ghost dir
- 同组: BUG-358-restore-purge-bypass-writer-lock, BUG-359-concurrent-archive-failure-text-unreadable, BUG-360-archive-carried-lock-removal-not-exception-safe, BUG-387-archive-ghost-dir-from-unlocked-and-postlock-writers
- 不并组: BUG-385 (lock primitive already archived); BUG-384/386/388/389 (CLI writer locks & TOCTOU); BUG-390/391 (adopt/export copy filter & exclusive target)
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: restore and purge wait for a live writer lock
- 边界: `tests/lib/case/case-archive.spec.mjs` 的 restore/purge 既有用例必须保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="restore and purge wait for a live writer lock" tests/cli/concurrency.e2e.mjs` -> FAIL (`AssertionError: restore must refuse while another process holds the lock (0 !== 0)`)
- 后绿: 同一命令 -> pass (1/1); 5 套并发/归档/路径/锁/追踪套件 79/79 pass
- 变异: `pnpm backlog:prove-red BUG-358-restore-purge-bypass-writer-lock`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -111,7 +111,6 @@ export function restoreCase(archivedDir, { to = null } = {}) {
       sourceAnchor: isArchivedDir(resolved) ? runsRoot : path.dirname(resolved),
       sourceLabel: 'restore source',
       sourceMissingMessage: `archived case not found: ${resolved}`,
-      lockSource: isArchivedDir(resolved),
     },
     ({ source }) => {
       if (!isArchivedDir(source)) throw new Error(`not an archived case (parent must be ${ARCHIVE_DIR}): ${source}`);
@@ -172,7 +171,6 @@ export function purgeCase(archivedDir, { id, yes = false } = {}) {
       sourceAnchor: isArchivedDir(resolved) ? runsRoot : path.dirname(resolved),
       sourceLabel: 'purge source',
       sourceMissingMessage: `archived case not found: ${resolved}`,
-      lockSource: isArchivedDir(resolved),
     },
     ({ source }) => {
       if (!isArchivedDir(source)) throw new Error(`refusing to purge a non-archived case: ${source}`);
```

## 修复关联

- 修复 change：`case-move-lock-and-archive-refusal`
- 落地系统路径：`packages/bizsim-pack/src/lib/case-ops.mjs`、`packages/bizsim-pack/src/lib/case-archive.mjs`
- 回归测试：`tests/cli/concurrency.e2e.mjs`、`tests/lib/case/case-archive.spec.mjs`
- 删掉了哪份事实副本或调用者义务：把源目录持锁义务收口到共享移动骨架 `withCaseMove({ lockSource: true })`，消除 `archiveCase`/`restoreCase`/`purgeCase` 各自手记 `withLock` 的缺口。
