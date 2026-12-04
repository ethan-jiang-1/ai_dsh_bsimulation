---
status: 调查中
opened: 2026-12-04
severity: P2
fix: none
family: none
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
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
