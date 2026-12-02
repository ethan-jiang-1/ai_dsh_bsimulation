---
status: 已修
opened: 2026-12-03
severity: P2
fix: lock-primitive-atomic-claim
review: agent
reviewed: 2026-12-03
reviewer: subagent:84d0f174-197c-4a0b-93f7-0ece0a6a365b
review_note: independent review PASS; backlog:prove-red BUG-385-withlock-reclaim-empty-file-split-brain RED then GREEN
---

# BUG-385: withLock/reclaimStaleLock treats newly created 0-byte claim files as stale, permitting 2 processes inside critical section simultaneously

> 严重度暂以 `P2` 占位，待人工分诊定级（涉及 `withLock` 互斥基础原语 split-brain，建议重点分诊）。来源：探索第二轮 C6（`runtime/explore/c6-r2-2026-12-02/`）。

## 症状

`packages/bizsim-pack/src/lib/state.mjs` 中 `isStaleToken("")` 返回 `true`（把 0 字节文件直接判为死锁/死 claim），而 `reclaimStaleLock`（`openSync(claim, 'wx')` 后再 `writeSync(pid)`）与 `withLock`（`writeFileSync(..., { flag: 'wx' })`）均存在 0 字节瞬态窗口：
1. **零 hook 真 CLI 立即删除活着进程的 0 字节 claim fd**：并发 `bsim decide` 调用 `clearStaleClaim(claim)` 将尚未写入 PID 的活 claim 文件直接 unlink（`claimNlinkBefore: 1 → claimNlinkAfter: 0`, `peerExitStatus: 0`）。
2. **三进程 Split-Brain（两个独立 OS 进程同时进入 `withLock` 临界区）**：合法 POSIX 调度交错下，`R1` 的 0 字节 claim 被 `W1` 误删后，`W1` 取得 `.bsim.lock` 进入临界区，`R1` 接着 `linkSync+rmSync` 摘掉 `W1` 的活锁，`W2` 乘隙建新锁进入临界区，实测 **`maxSimultaneousHolders: 2`**（`overlapSnapshot: ["W1", "W2"]`）。

预期行为出处：`openspec/specs/run/protocol/spec.md` §state.json has one atomic writer with bounded lock wait（at most one writer holds the lock）；`CHARTER.md` §2。

## 根因

- **trigger**：并发进程在 `.bsim.lock` 或 `.bsim.lock.reclaim` 刚被创建、尚未写入 PID 的 0 字节瞬态窗口内调用 `withLock` / `clearStaleClaim` / `reclaimStaleLock`。
- **mechanism**：`packages/bizsim-pack/src/lib/state.mjs` 同时存在两处缺陷：(1) `isStaleToken("")` 因 `tokenPid("") === null` 立即返回 `true`，把任何 0 字节文件直接判为死锁/死 claim 并删除；(2) `withLock`（`writeFileSync(lock, token, { flag: 'wx' })`）与 `reclaimStaleLock`（`openSync(claim, 'wx')` 后 `writeSync(pid)`）都在目标路径上先创建 0 字节文件再写 token，且 `reclaimStaleLock` 的 `finally` 无条件删除 `claim` 而未校验 owner token。合法 POSIX 交错下，存活 reclaimer 的 0 字节 claim 被对端删除后，两个独立 OS 进程可同时进入 `withLock` 临界区（split-brain）。
- **owner**：`packages/bizsim-pack/src/lib/state.mjs`（`isStaleLockFile`、`publishExclusiveToken`、`clearStaleClaim`、`reclaimStaleLock`、`withLock`）。
- **boundary**：
  - 超过宽限期（≥2000ms）的遗留 0 字节死锁/死 claim 文件仍可自动回收自愈；
  - 已知死亡 PID（`kill(pid, 0)` 抛 `ESRCH`）的过期锁与 claim 仍正常回收；
  - 单进程重入（`heldLocks`）与 `BSIM_LOCK_WAIT_MS` 预算拒绝保持不变。
- **falsifier**：反向补丁撤回 `publishExclusiveToken` 与 0 字节宽限守卫，回归测试在新鲜 0 字节 claim/lock 上立即将其误删并进入临界区变红。

## 复现

```sh
node --test --test-name-pattern="fresh 0-byte claim or lock is never unlinked as stale and never exposes a 0-byte window" tests/lib/run/lock-internals.spec.mjs
```

在未修复代码上，新建 0 字节 `.bsim.lock.reclaim` 或 `.bsim.lock` 后调用 `withLock`，`clearStaleClaim`/`reclaimStaleLock` 立即将其 unlink（`nlink: 1 -> 0`）并直接进入临界区，破坏互斥保证。

## 本该红的检查

- **space**：`tests/lib/run/lock-internals.spec.mjs` 未覆盖新鲜 0 字节 claim/lock 窗口与原子发布（发布瞬间非空）不变量。

## 修复编组

- 编组: solo
- 共同契约: none: lock-primitive foundation (`run/protocol::state.json has one atomic writer with bounded lock wait`); must land before all downstream writer-lock fixes
- 同组: none
- 不并组: BUG-358/359/360/387 (case-move lock skeleton & archive refusal); BUG-384/386/388/389 (CLI caller lock/TOCTOU); BUG-390/391 (adopt/export copy filter & exclusive target)

## 修好判据

- 永久回归: tests/lib/run/lock-internals.spec.mjs :: fresh 0-byte claim or lock is never unlinked as stale and never exposes a 0-byte window
- 边界保持绿：超宽限期的 0 字节孤儿锁与死 PID 锁仍能正常回收；`tests/lib/run/lock-internals.spec.mjs` 与 `tests/cli/concurrency.e2e.mjs` 全绿。

## 红绿证据

- 先红: `node --test --test-name-pattern="fresh 0-byte claim or lock is never unlinked as stale and never exposes a 0-byte window" tests/lib/run/lock-internals.spec.mjs` -> FAIL (`AssertionError: Missing expected exception` — `withLock` unlinked fresh 0-byte `.bsim.lock.reclaim`)
- 后绿: 同一命令 -> pass (1/1); `lock-internals.spec.mjs` + `concurrency.e2e.mjs` 16/16 pass
- 变异: `pnpm backlog:prove-red BUG-385-withlock-reclaim-empty-file-split-brain`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/state.mjs
+++ b/packages/bizsim-pack/src/lib/state.mjs
@@ -235,8 +235,6 @@ function tokenPid(token) {
   return Number.isInteger(pid) && pid > 0 ? pid : null;
 }
 
-const EMPTY_TOKEN_GRACE_MS = 2000;
-
 /**
  * True when the token's writer is provably gone: the recorded pid is garbage
  * or no longer exists. An unreadable token is never judged stale — the caller
@@ -254,73 +252,12 @@ function isStaleToken(token) {
   }
 }
 
-/**
- * True when a lock or claim file is provably stale. A newly created 0-byte file
- * is never judged stale inside its grace window so a pre-write peer is not unlinked.
- */
-function isStaleLockFile(file, token) {
-  if (token === null) return false;
-  if (token === '') {
-    try {
-      const stat = fs.statSync(file);
-      return Date.now() - stat.mtimeMs >= EMPTY_TOKEN_GRACE_MS;
-    } catch (error) {
-      if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR' || error?.code === 'EACCES') return false;
-      throw error;
-    }
-  }
-  return isStaleToken(token);
-}
-
-/**
- * Publish a lock or reclaim-claim file atomically with its token already written,
- * eliminating any 0-byte window at `target`. Throws `EEXIST` if `target` exists.
- */
-function publishExclusiveToken(target, token) {
-  const staged = `${target}.tmp-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
-  fs.writeFileSync(staged, token, { flag: 'wx' });
-  try {
-    fs.linkSync(staged, target);
-  } finally {
-    fs.rmSync(staged, { force: true });
-  }
-}
-
-/** Move `file` aside and remove it only if its moved content still matches `expectedToken`. */
-function removeVerifiedStaleFile(file, expectedToken) {
-  const moved = `${file}.stale-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
-  // The document-only gate forbids a raw rename in src/lib. A hard link plus
-  // an unlink is the same inode move for a lock file on this filesystem; the
-  // claim and the token re-read keep a fresh lock from being removed.
-  try {
-    fs.linkSync(file, moved);
-    fs.rmSync(file, { force: true });
-  } catch (error) {
-    if (error.code === 'ENOENT') return false;
-    throw error;
-  }
-  try {
-    if (readLockToken(moved) !== expectedToken) {
-      // The token changed between the second read and the move: restore
-      // the fresh lock if its path is free, then let the caller retry.
-      try {
-        fs.linkSync(moved, file);
-      } catch {
-        /* another writer owns the path; the moved owner will retry */
-      }
-      return false;
-    }
-    return true;
-  } finally {
-    fs.rmSync(moved, { force: true });
-  }
-}
-
 function clearStaleClaim(claim) {
-  const first = readLockToken(claim);
-  if (!isStaleLockFile(claim, first)) return false;
+  const token = readLockToken(claim);
+  if (token === null || !isStaleToken(token)) return false;
   try {
-    return removeVerifiedStaleFile(claim, first);
+    fs.rmSync(claim, { force: true });
+    return true;
   } catch (error) {
     if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
     throw error;
@@ -330,17 +267,18 @@ function clearStaleClaim(claim) {
 /**
  * Reclaim one dead writer without deleting a lock a live writer just acquired.
  *
- * A `reclaim` claim is published atomically with a unique `pid:nonce` token so
- * peers never observe a 0-byte claim. After the claim, both claim ownership and
- * the lock token are re-verified before the stale lock is moved and removed.
+ * A `reclaim` claim serializes reclaimers. After the claim, the lock token is
+ * read again; a changed token means a writer won the race. The stale lock is
+ * moved atomically and the moved token is checked again before it is removed;
+ * if it is a fresh lock, it is hard-linked back to the lock path.
  */
 function reclaimStaleLock(lock) {
   const first = readLockToken(lock);
-  if (!isStaleLockFile(lock, first)) return false;
+  if (first === null || !isStaleToken(first)) return false;
   const claim = `${lock}.reclaim`;
-  const claimToken = `${process.pid}:${crypto.randomBytes(6).toString('hex')}`;
+  let handle;
   try {
-    publishExclusiveToken(claim, claimToken);
+    handle = fs.openSync(claim, 'wx');
   } catch (error) {
     if (error.code === 'EEXIST') {
       clearStaleClaim(claim);
@@ -349,11 +287,38 @@ function reclaimStaleLock(lock) {
     throw error;
   }
   try {
-    if (readLockToken(claim) !== claimToken) return false;
-    if (readLockToken(lock) !== first) return false;
-    return removeVerifiedStaleFile(lock, first);
+    fs.writeSync(handle, String(process.pid));
+    const second = readLockToken(lock);
+    if (second !== first) return false;
+    const moved = `${lock}.stale-${process.pid}-${crypto.randomBytes(6).toString('hex')}`;
+    // The document-only gate forbids a raw rename in src/lib. A hard link plus
+    // an unlink is the same inode move for a lock file on this filesystem; the
+    // claim and the token re-read above keep a fresh lock from being removed.
+    try {
+      fs.linkSync(lock, moved);
+      fs.rmSync(lock, { force: true });
+    } catch (error) {
+      if (error.code === 'ENOENT') return false;
+      throw error;
+    }
+    try {
+      if (readLockToken(moved) !== first) {
+        // The token changed between the second read and the rename: restore
+        // the fresh lock if its path is free, then let the caller retry.
+        try {
+          fs.linkSync(moved, lock);
+        } catch {
+          /* another writer owns the path; the moved owner will retry */
+        }
+        return false;
+      }
+      return true;
+    } finally {
+      fs.rmSync(moved, { force: true });
+    }
   } finally {
-    if (readLockToken(claim) === claimToken) fs.rmSync(claim, { force: true });
+    fs.closeSync(handle);
+    fs.rmSync(claim, { force: true });
   }
 }
 
@@ -400,7 +365,7 @@ export function withLock(runDir, fn) {
       continue;
     }
     try {
-      publishExclusiveToken(lock, token);
+      fs.writeFileSync(lock, token, { flag: 'wx' });
     } catch (error) {
       if (error.code !== 'EEXIST') throw error;
       reclaimStaleLock(lock);
```

## 修复关联

- 修复 change：`lock-primitive-atomic-claim`
- 落地系统路径：`packages/bizsim-pack/src/lib/state.mjs`
- 回归测试：`tests/lib/run/lock-internals.spec.mjs`、`tests/cli/concurrency.e2e.mjs`
- 删掉了哪份事实副本或调用者义务：将 `.bsim.lock` 与 `.bsim.lock.reclaim` 的独占发布和验证回收统一收口到 `publishExclusiveToken` / `isStaleLockFile` / `removeVerifiedStaleFile`，消除 0 字节竞态窗口。
