---
status: 已修
opened: 2026-11-30
severity: P2
fix: 2026-11-30-lock-wait-budget
review: agent
reviewed: 2026-11-30
reviewer: subagent:570411ad-d4c6-4430-8865-8a91e6557585
review_note: backlog:prove-red: RED (not ok 1 - a lock-wait budget wider than the hold still yields exactly one owner) then GREEN (same case passes). APPROVE by subagent:570411ad; nits fixed in 728252e4.
---

# BUG-322: 并发 bind 写者在全量测试下偶发双输（单跑稳定通过）

## 症状

`pnpm test` 全量（221 files，并行）中 `tests/cli/concurrency.e2e.mjs :: concurrent bind writers leave exactly one owner` 偶发红：

```
[{"status":2,"stderr":"bsim: run is locked by another bsim process: /var/folders/…/project/runs/case-run/.bsim.lock"},
 {"status":2,"stderr":"bsim: run is locked by another bsim process: /var/folders/…/project/runs/case-run/.bsim.lock"}]
```

两个并发写者**都**被锁拒绝（status 2），而用例要求恰好一个成功、一个被拒。单独跑该套件两次均 2/2 绿；全量复跑亦绿。违反的是 `docs/engineering/testing.md` 的 reliability 规则：「单跑才绿」是 spec 的缺陷，不是环境不稳。

观察日期：2026-11-30（0.5.6，本地 macos arm64，`pnpm test` 全量）。

## 根因

**机制（已定性，确定性复现）。** `withLock` 的等待预算是硬编码的 2000ms（`packages/bizsim-pack/src/lib/state.mjs`）。持锁方一旦健康存活超过这个预算，**等待的写者全部**以 `run is locked by another bsim process` 失败：契约要求"恰好一个所有者"，实际得到零个。

确定性证据（单跑、同机）：

| 持锁时长 | 两个并发 `bsim session` 的结果 |
|---|---|
| 2500ms | 两个都 status 2 / `run is locked by another bsim process` |
| 4000ms | 两个都 status 2 / 同上 |

即"持锁超过默认预算 ⇒ 恰好一个所有者必然不成立"，与负载无关。全量并行跑里第二个用例只把持锁设为 600ms、裕度 3.3×，而持锁进程是 `Atomics.wait` 阻塞的 node 子进程；55 个 e2e 套件并发时它被调度延迟跨过 2s，于是两个写者同时超时。

**为什么是产品缺陷。** 安全方向对（都失败＝不双写），可用性方向错：一个健康的持锁方还在写，等待方就退出；而预算是常量，操作者无法调宽。

**boundary。** 持锁方死掉时 `reclaimStaleLock` 仍须立即回收（不等满预算）；无人持锁时单个写者仍须立即成功；进程内重入（`heldLocks`）仍不走等待。证伪观察：kill 持锁方后，第二个写者应在远小于预算的时间内成功（既有用例覆盖）。

## 复现

未稳定复现。已观察：
- `pnpm test`（全量并行）1 次红，随后同样命令 1 次绿；
- `node --import ./checks/test/preload.mjs --test tests/cli/concurrency.e2e.mjs` 连续 2 次 2/2 绿。

候选放大条件（未验证）：全量运行时 e2e 车道 55 个套件并发，锁文件所在临时目录与进程调度更拥挤。

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 共同契约: none（单卡）
- 同组: none
- 不并组: none: 本卡只改一个契约——等待预算的可配性与取值

## 修好判据

- 永久回归: `tests/cli/concurrency.e2e.mjs` :: a lock-wait budget wider than the hold still yields exactly one owner
- 保持绿色: 同套件 `a held lock fails a second writer closed, then the writer proceeds`（默认预算下仍 fail-fast）；`tests/lib/run/` 的锁与事务用例；持锁方被 kill 后仍立即回收
- 可配置性: `BSIM_LOCK_WAIT_MS` 是部署可调项（正整数），非法值 fail-closed

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test tests/cli/concurrency.e2e.mjs`（实现前）-> `not ok 3 a lock-wait budget wider than the hold still yields exactly one owner`，证据 `exactly one writer must own the run: [{"status":2,"stderr":"bsim: run is locked by another bsim process: …"},{"status":2,…}]`；`not ok 4` 因 `BSIM_LOCK_WAIT_MS` 被忽略而无报错
- 后绿: 同一命令（实现后）-> 4/4 pass
- 变异: `pnpm backlog:prove-red BUG-322-concurrent-bind-writers-flake-under-load`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/state.mjs a/packages/bizsim-pack/src/lib/state.mjs
index 8727f420..9086d2d9 100644
--- b/packages/bizsim-pack/src/lib/state.mjs
+++ a/packages/bizsim-pack/src/lib/state.mjs
@@ -322,26 +322,6 @@ function reclaimStaleLock(lock) {
   }
 }
 
-/**
- * How long a writer waits for a healthy peer before failing closed.
- *
- * A fixed budget makes availability depend on machine load: a peer that holds
- * the lock longer than the constant leaves every waiter rejected, so a run ends
- * with zero owners where the contract wants exactly one (BUG-322). The value is
- * deployment-varying — a busy host or a slow filesystem wants a wider margin —
- * so `BSIM_LOCK_WAIT_MS` overrides the 2000ms default. A malformed value fails
- * closed instead of silently waiting forever.
- * @returns {number} the wait budget in milliseconds
- */
-export function lockWaitMs() {
-  const raw = String(process.env.BSIM_LOCK_WAIT_MS ?? '').trim();
-  if (raw === '') return 2000;
-  if (!/^[1-9][0-9]{0,6}$/.test(raw)) {
-    throw new Error(`BSIM_LOCK_WAIT_MS must be a positive integer of milliseconds (got ${JSON.stringify(raw)})`);
-  }
-  return Number(raw);
-}
-
 /**
  * Serialize writers of one run bundle. Re-entrant inside one process, so a
  * command can take the lock and still call mutateState; cross-process callers
@@ -354,7 +334,7 @@ export function withLock(runDir, fn) {
   const lock = path.join(dir, '.bsim.lock');
   const claim = `${lock}.reclaim`;
   const token = `${process.pid}:${crypto.randomBytes(6).toString('hex')}`;
-  const deadline = Date.now() + lockWaitMs();
+  const deadline = Date.now() + 2000;
   for (;;) {
     if (fs.existsSync(claim)) {
       clearStaleClaim(claim);
```

## 修复关联

- fix: `2026-11-30-lock-wait-budget`
- 系统路径: `packages/bizsim-pack/src/lib/state.mjs`（新增 `lockWaitMs()`；`withLock` 的 deadline 改读它）、`tests/cli/concurrency.e2e.mjs`（新增两条用例）
- 同类扫过: 所有写者都经 `mutateState` → `withLock` 这一处等待循环，没有第二处独立预算；`reclaimStaleLock` 不死等，持锁方被 kill 后仍立即回收（既有用例覆盖）
