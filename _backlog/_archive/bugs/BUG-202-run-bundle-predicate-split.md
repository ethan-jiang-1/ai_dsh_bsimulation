---
status: 已修
opened: 2026-11-22
severity: P2
fix: run-bundle-predicate
review: agent
reviewed: 2026-11-22
reviewer: subagent:8953b4eb-d11d-4f77-a159-dead4de77986
review_note: backlog:prove-red BUG-202-run-bundle-predicate-split RED then GREEN; REVIEW PASS (subagent 8953b4eb): one isRenderableRun owner, host/cockpit delegate, a state-only directory is refused at bind and render, the refusal rule is untouched, fixtures corrected without weakening. Findings addressed after PASS: refuseRunSet's inline two-file probe now delegates to the owner, and the host test permanently asserts the bind refusal.
---

# BUG-202: host and cockpit disagree on what a run bundle is

## 症状

同一个目录，`host/workspace.mjs` 的 `isRunDir` 与 `cockpit/projection.mjs` 的
`isRunDir` 给出不同答案：

- host: 只有 `state.json` 就算 run bundle；
- cockpit: 必须 `state.json` + `RUN_RECORD.md`（且走 containment reader）。

本轮已用最小复现确认：只有 `state.json` 的目录，`host.isRunDir` = true、
`projection.isRunDir` = false。后果：`POST /bizsim/session/enter` 把这种目录当案件挂接，
页面随后以 “not a BizSim run bundle” 失败；一个带无关 `state.json` 的项目目录会被
`resolveRunForSession` 判成 `legacy-cwd-is-run`。

## 根因

两个同名导出的 `isRunDir` 表达了两个不同概念，却没有各自的名字：

- **run state 存在**（`state.json` 在根）——run-protocol 的“拒绝写进 run bundle”规则用的就是它
  （spec 原文 “a directory carrying `state.json` at its root”），用于**拒绝**把 run 当 workspace；
- **可渲染的 run bundle**（`state.json` + `RUN_RECORD.md`，且走 containment reader）——projection
  要渲染 brief/process 必须有 RUN_RECORD，因此它要求两个文件。

host 的 `isRunDir` 用了前者却叫后者：`resolveRunForSession`/`enterSession` 把“只有 state.json”
的目录当可绑定的 run，页面随后以 “not a BizSim run bundle” 失败；`runsIn` 也用它。
修法是拆概念而不是压平：在 `lib/read.mjs` 定一个 owner（`isRenderableRun`，两文件 +
containment），host 与 cockpit 都用它判断“能否绑定/渲染”；拒绝规则的 `state.json` 判定
（`lib/workspace`/`paths`）保持不动，继续服务 spec 的 workspace 拒绝。

boundary：完整 run 在所有入口仍是 run；只有 state.json 的目录不再被 bind；`bsim init` 对
run bundle 的拒绝不变；合法案件的 list/read 不变。

## 复现

1. `mkdir -p runs/case-half && echo '{}' > runs/case-half/state.json`；
2. `host.isRunDir` → true，`projection.isRunDir` → false；
3. `POST /bizsim/session/enter`（bound=case-half）→ 挂接成功，随后 projection 失败；
4. 期望：两个入口给出同一答案（半套目录不是 run bundle）。

## 本该红的检查

`tests/lib/host/host-workspace.spec.mjs` 只用完整 fixture；没有“两个谓词同答案”的断言。
`cockpit` 的 `isRunDir` 测试也没覆盖“只有 state.json”的反例。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-199/200/201（读 containment；本卡是谓词一致性）

## 修好判据

- 永久回归: `tests/lib/host/host-workspace.spec.mjs` :: `the host and the cockpit agree on what a run bundle is`
- boundary: 完整 run 在所有入口仍是 run；只有 state.json 的目录不再被 bind；`bsim init` 的
  run-bundle 拒绝不变；合法案件的 list/read 不变；`lib/read.mjs` 是 `isRenderableRun` 的唯一 owner。

## 红绿证据

- 先红: `52c7746e` 的 `node --test --test-name-pattern="the host and the cockpit agree on what a run bundle is" tests/lib/host/host-workspace.spec.mjs`：
  `a state-only directory is not a renderable run bundle`——host 答 true、cockpit 答 false。
- 后绿: 同一用例 PASS；host 11/11、cockpit 三个 suite 90/90；`pnpm verify` 21 gates PASS；
  `pnpm test` 全 lane 仅两条 release-record（重切 `021f6c2a` 后全绿）。
- 变异: `pnpm backlog:prove-red BUG-202-run-bundle-predicate-split` 在下面的反向补丁上 RED
  （`not ok 1 - the host and the cockpit agree on what a run bundle is`），HEAD 上 GREEN。
- 反向补丁（host 的本地 `isRunDir` 恢复）：

```diff
diff --git a/packages/bizsim-pack/src/host/workspace.mjs b/packages/bizsim-pack/src/host/workspace.mjs
--- a/packages/bizsim-pack/src/host/workspace.mjs
+++ b/packages/bizsim-pack/src/host/workspace.mjs
@@ -4,8 +4,14 @@
 import { caseFiles, isRenderableRun } from '../lib/read.mjs';
 import { runSetDir } from '../lib/workspace.mjs';
 
-/** The renderable-run predicate shared with the cockpit (`lib/read.mjs`). */
-export const isRunDir = isRenderableRun;
+/** A directory is a run bundle when it carries the machine state. */
+export function isRunDir(dir) {
+  try {
+    return fs.existsSync(path.join(dir, 'state.json'));
+  } catch {
+    return false;
+  }
+}
 
 /** Every run directly under `<workspace>/runs/`, dot and `_*` entries excluded. */
 function runsIn(workspace) {
 
```

## 修复关联

- 谓词 owner: `packages/bizsim-pack/src/lib/read.mjs`（`isRenderableRun`：两个文件 + containment）
- 两处入口: `packages/bizsim-pack/src/host/workspace.mjs`（binding/runsIn）、
  `packages/bizsim-pack/src/cockpit/projection.mjs`（`isRunDir` 委托）
- 保持不动: `packages/bizsim-pack/src/lib/workspace.mjs` / `lib/paths.mjs` 的 `state.json` 拒绝规则
  （spec 的 run-bundle 定义）
- 回归: `tests/lib/host/host-workspace.spec.mjs`
- change: `run-bundle-predicate`
