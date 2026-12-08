---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-state-lock-canonical-reentry
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Independent PASS by e20a4bd5 on 779bbca8: canonicalPath(runDir) in withLock prevents symlink/alias reentry deadlock; 39/39 + verify:fast + backlog:prove-red RED->GREEN
---

# BUG-511: lib/state withLock tracks path.resolve(runDir) instead of canonicalPath, self-deadlocking re-entry via symlink

## 症状

在同一进程内通过指向相同案件的两个路径（如真实路径与符号链接别名，例如 macOS 下 `/tmp/...` 与 `/private/tmp/...` 或工作区符号链接路径）重入 `withLock(dir, ...)` 时，外层锁会直接阻塞内层重入并触发自死锁超时报错：`run is locked by another bsim process: .../.bsim.lock`。

## 根因

`withLock`（`packages/bizsim-pack/src/lib/state.mjs`）使用未经符号链接解引用的 `path.resolve(runDir)` 作为 `heldLocks` Set 的重入键（而非 `canonicalPath(runDir)` / `fs.realpathSync`），导致同一案件在别名路径下重入时被误判成其他进程持锁。

- Boundary：不同物理案件或不同进程竞争同一 `.bsim.lock` 时仍必须正常互斥等待并超时失败；仅同一进程指向同一物理目录的重入放行。
- Falsification：若同一进程内先对 `realDir` 再对其符号链接 `linkDir` 嵌套调用 `withLock`，能正常重入无报错，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { withLock } from "./packages/bizsim-pack/src/lib/state.mjs";
const tmp = fs.mkdtempSync("/tmp/lock-sym-");
const r = path.join(tmp, "ws/runs/case-l");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: r, bpPath: bp, runType: "quick_review", question: "Q?" });
const linkR = path.join(tmp, "ws/runs/link-case");
fs.symlinkSync(r, linkR);
process.env.BSIM_LOCK_WAIT_MS = "100";
try {
  withLock(r, () => { withLock(linkR, () => {}); });
  console.log("reentry ok");
} catch (e) {
  console.log("deadlocked:", e.message);
} finally {
  delete process.env.BSIM_LOCK_WAIT_MS;
  fs.rmSync(tmp, { recursive: true, force: true });
}
'
```

实测输出：`deadlocked: run is locked by another bsim process: .../link-case/.bsim.lock`。

## 本该红的检查

`tests/` 仅测试了同字符串路径的重入，未测试别名/符号链接路径重入。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: solo
- 不并组: BUG-517 (case import state/run-set check)

## 修好判据

- 永久回归: tests/lib/run/lock-internals.spec.mjs :: withLock re-enters through a symlink alias without self-deadlock
- 边界保持绿色: distinct physical directories and cross-process contention still honor `.bsim.lock`.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="withLock re-enters through a symlink alias" tests/lib/run/lock-internals.spec.mjs` -> failed (`run is locked by another bsim process`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-511-state-with-lock-symlink-reentry-self-deadlocks`

```diff
--- a/packages/bizsim-pack/src/lib/state.mjs
+++ b/packages/bizsim-pack/src/lib/state.mjs
@@ -4,5 +4,5 @@ import crypto from 'node:crypto';
 import { deriveCompass } from './navigation.mjs';
 import { packIdentity } from './pack-id.mjs';
-import { archivedReplacementHint, canonicalPath } from './paths.mjs';
+import { archivedReplacementHint } from './paths.mjs';
 import { writeAtomic, writeTransaction } from './write.mjs';
 import { caseFiles } from './read.mjs';
@@ -403,5 +403,5 @@ export function lockWaitMs() {
  */
 export function withLock(runDir, fn) {
-  const dir = canonicalPath(runDir);
+  const dir = path.resolve(runDir);
   if (heldLocks.has(dir)) return fn();
   const lock = path.join(dir, '.bsim.lock');
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-state-lock-canonical-reentry/`
- `packages/bizsim-pack/src/lib/state.mjs` (`withLock`)
- `packages/bizsim-pack/src/lib/paths.mjs` (`canonicalPath`)
- `tests/lib/run/lock-internals.spec.mjs`
