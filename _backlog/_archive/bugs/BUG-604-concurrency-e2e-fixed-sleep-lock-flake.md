---
status: 已修
opened: 2026-12-06
severity: P2
fix: test-and-probe-determinism
family: harness-probe-determinism
review: agent
reviewed: 2026-12-07
reviewer: subagent:ebec4b1d-c3ed-418e-bb1a-153317c1d970
review_note: backlog:prove-red BUG-604-concurrency-e2e-fixed-sleep-lock-flake RED then GREEN; 34/34 concurrency+preflight+prove-red tests PASS; subagent:ebec4b1d PASS on a4ddcb51
---

# BUG-604: tests/cli/concurrency.e2e.mjs uses 1000ms lock hold sleep and flakes under parallel coverage load

## 症状

- **契约要求**：`docs/engineering/testing.md`（`Anti-flake iron law`）规定禁止用固定时间 `sleep()` 同步并发状态，必须以可观测状态/进程协议同步；`tests/cli/concurrency.e2e.mjs` 应在全量并发覆盖率运行下稳定通过。
- **实际表现**：运行 `pnpm run release:preflight`（内部触发 `pnpm test:coverage` 并行执行 245 个测试文件）时，`tests/cli/concurrency.e2e.mjs` 用例 `restore and purge wait for a live writer lock` 偶发失败：
  `AssertionError [ERR_ASSERTION]: purge must refuse while another process holds the lock`（`actual: 0, expected: not 0`）。

## 根因

- **Trigger**：高 CPU 并发负载下（如 `pnpm test:coverage` 或 `pnpm run release:preflight`），派生 `bsim purge` 子进程并完成 Node + ESM 加载耗时超过 1000ms。
- **Mechanism**：`tests/fixtures/lock-holder.mjs` 仅支持固定时长 `Atomics.wait(..., Number(ms))` 持锁；`tests/cli/concurrency.e2e.mjs` 的纯持锁拒绝用例（`restore`/`purge`、`blockedTrace`、`blockedPlan`、`blockedAdvance`）复用该固定时长持锁（800ms–3200ms），当 `bsim purge` 在并发覆盖率重负载下启动慢于 1000ms 时，持锁进程已提前释放 `.bsim.lock`，导致 `blockedPurge` 正常成功（exit 0）并删掉归档目录，触发假红。
- **Boundary**：仅测试“持锁超过宽等待预算后自动放行”或“多写者并发等待后收敛”的调用方（`tests/lib/run/comparison-set.e2e.mjs` 与 `concurrency.e2e.mjs` 中的 timed wait-and-proceed 用例）需要继续保持 2 参数数值 `ms` 模式不受影响；纯持锁拒绝用例通过显式 `--manual` 释放协议消除固定时长竞态。
- **Falsifier**：在 `hold()` 后人为延迟 1200ms 再启动 `bsim purge`，固定 sleep 实现必失败，而显式释放协议必稳定返回非零锁定错误。

## 复现

1. 在全量并发负载下运行 `pnpm run release:preflight`（或 `pnpm test:coverage` 并发跑 245 文件）；
2. 观察 `tests/cli/concurrency.e2e.mjs` 中 `restore and purge wait for a live writer lock` 在 `BSIM_LOCK_WAIT_MS=60` 断言 `blockedPurge.status !== 0` 处偶发返回 `0` 失败（已于 `2026-12-06` 实测 `pnpm run release:preflight` 复现）。

## 本该红的检查

- **类型/同步缺口**：`tests/cli/concurrency.e2e.mjs` 单独空载运行时子进程启动仅 ~150ms（远小于 1000ms 窗口），掩盖了固定超时持锁在全量并发覆盖率负载下的竞态。

## 修复编组

- 编组: cluster
- 共同契约: Repo verification harness, probes, and prove-red observe deterministic process, storage, and runner signals without fixed sleep timers, unregistered workspace assumptions, or unstripped ANSI formatting
- 同组: BUG-604-concurrency-e2e-fixed-sleep-lock-flake, BUG-605-decision-signedin-probe-unregistered-workspace, BUG-607-prove-red-vitest4-ansi-counts
- 不并组: BUG-602, BUG-603, BUG-606: shipped cockpit/ui client bundle contract
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/cli/concurrency.e2e.mjs` :: `restore and purge wait for a live writer lock`
- Boundary：持锁子进程改为显式控制释放，消除固定 1000ms 竞态窗口，并在 `pnpm test:coverage` 并发负载下稳定通过；数值 `ms` 模式保持兼容。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="restore and purge wait for a live writer lock" tests/cli/concurrency.e2e.mjs` -> FAIL (`AssertionError: restore must refuse while another process holds the lock`, `actual: 0`)
- 后绿: 同一命令 -> PASS (`660ms`)
- 变异: `pnpm backlog:prove-red BUG-604-concurrency-e2e-fixed-sleep-lock-flake`（反向补丁见下）

```diff
diff --git a/tests/fixtures/lock-holder.mjs b/tests/fixtures/lock-holder.mjs
--- a/tests/fixtures/lock-holder.mjs
+++ b/tests/fixtures/lock-holder.mjs
@@ -1,30 +1,12 @@
 /**
- * Test fixture: hold one case's writer lock either for N milliseconds or until
- * stdin receives a line / EOF (`--manual`). A separate process is the only way
- * to exercise the cross-process lock deterministically.
+ * Test fixture: hold one case's writer lock for N milliseconds, then exit.
+ * A separate process is the only way to exercise the cross-process lock.
  */
-import fs from 'node:fs';
 import { withLock } from '../../packages/bizsim-pack/src/lib/state.mjs';
 
-const [dir, ms, mode] = process.argv.slice(2);
+const [dir, ms] = process.argv.slice(2);
 withLock(dir, () => {
   process.stdout.write('held\n');
-  if (mode === '--manual') {
-    const buf = Buffer.alloc(1);
-    while (true) {
-      try {
-        const read = fs.readSync(0, buf, 0, 1, null);
-        if (read === 0 || buf[0] === 0x0a) break;
-      } catch (err) {
-        if (err && err.code === 'EAGAIN') {
-          Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
-          continue;
-        }
-        break;
-      }
-    }
-  } else {
-    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(ms));
-  }
+  Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(ms));
   process.stdout.write('released\n');
 });
```

## 修复关联

- change: `test-and-probe-determinism`
- 落地路径：`tests/fixtures/lock-holder.mjs`、`tests/cli/concurrency.e2e.mjs`
- 同类扫描：全量扫描 `tests/` 全部 `hold()` 调用——已将 `tests/cli/concurrency.e2e.mjs` 中全部 3 处同类纯持锁拒绝（`BSIM_LOCK_WAIT_MS: '60'`）固定时长调用（`blockedTrace` 1000ms、`blockedPlan` 800ms、`blockedAdvance` `HOLD_MS`）一并迁至 `holdManual()`；其余调用（`tests/lib/run/comparison-set.e2e.mjs` 与 `concurrency.e2e.mjs` 中的并发等待放行用例）显式测试定时持锁自动释放语义，保留数值 `ms` 模式并实跑 PASS。
