---
status: 已落修
opened: 2026-12-02
severity: P1
fix: case-lock-authority
---

# BUG-344: bsim archive only samples .bsim.lock, then renames the bundle out from under a live writer

## 症状

`bsim archive` 的并发保护是"看一眼 `.bsim.lock` 在不在，然后直接 `fs.renameSync`"，**不持有锁**：

```js
const lockFile = path.join(source, '.bsim.lock');
if (pathExists(lockFile)) throw new Error('refusing to archive a locked case; wait for bsim to finish: ' + lockFile);
```

与 `bsim decide` 并发时，写者可以在"检查通过之后、rename 之前"取得同一把锁并提交决策；archive 随后把整个 case 目录移进 `.archive/`，写者对旧路径的写入落空。同一脚本（SIGSTOP 只放大 OS 本可给出的窗口）实测到两种交错：

- 我复现到的分支（2/2 次）：writer 在提交中失败 `bsim: state.json missing in …/runs/case-ghost`（exit 2）；归档副本（revision 1、DEC-001）缺 DEC-002；`bsim restore` 成功，但客户看到的那次 `decide` 丢了，错误文本还指向 state.json 而不是"案例已被归档"。
- 会话证据里的最坏分支 `runtime/explore/c6-2026-12-02/evidence/ghost-repro/`：writer 成功打印 `DEC-002`（exit 0），却在原路径重建了一个只含 `state.json`/`CURRENT.md` 的幽灵目录（revision 2 / DEC-002，无 `DECISIONS.md`），而归档副本里有 DEC-002 行；`bsim restore` 报 `restore target is not empty`；`bsim check --gate record` 对两半都 PASS。

即并发写者与归档之间没有互斥；最坏情况把权威状态劈成两半，且现有 gate 看不见。

契约出处：CHARTER §2「One state writer」；作战卡 C6 的 Oracle「恰好一个写者成功 / revision 单调」；`openspec/specs/` 未见 archive 的并发条款（本身是缺口）。

## 根因

**触发**：`bsim archive` 与持锁 writer（`bsim decide`）并发。

**机制**：`case-archive.mjs` 的并发保护是"看一眼 `$source/.bsim.lock` 在不在"，然后 `fs.renameSync`——`state.mjs::withLock`（O_EXCL 建锁 + stale 回收 + 有界等待）已经导出却没有被调用，`withCaseMove` 只校验 realpath、重叠与目标非空。writer 的 `appendDecision` 在 `withLock` 内一次写 `DECISIONS.md` 行与 `state.json` revision；rename 落进这段窗口就把一次提交劈成两半。第二个机制：`withLock` 的清理路径是 `<source>/.bsim.lock`，rename 之后该路径不存在，锁随 bundle 进入 `.archive/` 而原主再也删不掉——因此只把 rename 包进 `withLock` 会复现同一个"带锁归档"，必须在目标处删锁。

**症状**：writer 失败（`state.json missing`）或成功但重建只含 `state.json` 的幽灵目录；归档副本缺该决策；`restore` 报 `restore target is not empty`；两侧 gate 都 PASS。

**边界**：单进程顺序 archive、`--to` 改名、符号链接源都必须保持现状；`restore`/`purge` 是同族但未立卡（本 change 只记录，不顺手改）。

**证伪**：反向补丁把 `withLock` 换回采样，"持锁期间 archive 必须等待且不移动"的回归必须红。

## 复现

```sh
node runtime/explore/c6-2026-12-02/repro/repro-ghost.mjs 40
```

脚本用 SIGSTOP 把 `bsim archive` 停在"已判定无锁、尚未 rename"的窗口（sidecar 即标记），再起真 CLI writer。**自然速率（不放大）**：`node runtime/explore/c6-2026-12-02/repro/archive-race.mjs 30 2` → 22/30 archive 成功、8/30 可读拒绝、**1/30 自然命中幽灵**（`evidence/ghosts/round-0/`，归档副本 `revision=0`、`restore` 报 `restore target is not empty`）。即该竞态不是只有 SIGSTOP 才成立。

另有两个同源事实（同一次修复应一并覆盖）：

- **归档副本带着写者的 `.bsim.lock`**：`rename` 把锁一起搬走，退出路径只在旧路径删锁（`evidence/ghost-repro/archived-bundle/.bsim.lock`），归档态是一个"带锁的 case"，靠 stale-lock 回收兜底。
- **失败方的错误不可读**：`withLock` 在 case 被移走后抛裸 `ENOENT … open '<run>/.bsim.lock'`，`readState` 抛 `state.json missing in <run>`；两者都不指向 `<runs>/.archive`、没有下一步（对照 archive 自己的可读文案 `refusing to archive a locked case; wait for bsim to finish: <lock>`）。证据 `evidence/archive-race.json → summary.writerErrors`（67 次失败尝试只有这两种文案）。

## 本该红的检查

- **并发入口**：现有并发测试不含 archive × writer 的交错；archive 的"无锁"检查没有被"持锁写者必须让 archive 等待"的断言覆盖。
- **一致性**：没有测试断言"归档副本的 `state.json` 与 `decisions/DECISIONS.md` 必须互相包含"。

## 修复编组

- 编组: solo
- 共同契约: none: one symptom, one contract（case 的锁必须覆盖一切会移动 bundle 的操作，且锁不能放在会被移动的子树里）
- 同组: none
- 不并组: BUG-339（授权）与 BUG-351（读降级）：同属写侧入口，但契约不同；`session/enter` 写的是宿主绑定，不是 `state.json`
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/cli/concurrency.e2e.mjs :: archive waits for a live writer lock and never moves a bundle under it
- 边界: `tests/lib/case/case-archive.spec.mjs` 现有的"reclaims a dead lock"语义改为"等活锁、回收死锁"；`--to`、符号链接源、目标非空的拒绝必须保持绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="archive waits for a live writer" tests/cli/concurrency.e2e.mjs` -> `bsim: refusing to archive a locked case; wait for bsim to finish: …/.bsim.lock`，`2 !== 0`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card>`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/case-archive.mjs
+++ b/packages/bizsim-pack/src/lib/case-archive.mjs
@@ -48,10 +48,12 @@
       targetAnchor: root,
       targetLabel: 'archive destination',
     },
-    ({ source }) => withLock(source, () => {
-      // Join the writer's lock instead of sampling it: the gap between "no lock
-      // file" and the rename is exactly where a writer commits half a transition.
+    ({ source }) => {
       const state = readState(source);
+      const lockFile = path.join(source, '.bsim.lock');
+      if (pathExists(lockFile)) {
+        throw new Error(`refusing to archive a locked case; wait for bsim to finish: ${lockFile}`);
+      }
       const archiveExisted = pathExists(archiveDir);
       ensurePrivateDir(archiveDir, 0o700);
       const base = path.basename(source);
@@ -82,12 +84,8 @@
         if (error.message.includes('rollback failed')) throw error;
         throw new Error(`archive rolled back (${error.message}); the case stays at ${source}`);
       }
-      // The lock file moved with the bundle. Its owner can never clean it up at
-      // the old path, so a moved case would stay "locked" forever.
-      const carried = path.join(target, '.bsim.lock');
-      if (pathExists(carried)) removePathForce(carried);
       return { from: source, to: target, sidecar, runId: state.run_id };
-    }),
+    },
   );
 }
 
```

## 修复关联

- fix change: `openspec/changes/case-lock-authority`
- 落地: `packages/bizsim-pack/src/lib/case-archive.mjs`（`archiveCase` 的 check+rename 进入 `withLock`，并在 rename 后删除随包搬走的 `.bsim.lock`）
- 扫过的同类位置: `restoreCase` / `purgeCase` 同样不持锁，已立 `BUG-358` 由独立 change 处理（本 change 不顺手改）
