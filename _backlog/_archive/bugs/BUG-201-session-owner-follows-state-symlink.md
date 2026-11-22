---
status: 已修
opened: 2026-11-22
severity: P2
fix: case-read-containment-residuals
review: agent
reviewed: 2026-11-22
reviewer: subagent:a755c31b-f6ce-4f63-99cd-90ac6a1b4ebd
review_note: backlog:prove-red BUG-201-session-owner-follows-state-symlink RED then GREEN; cluster carried by BUG-199-pack-evidence-follows-symlink. REVIEW PASS (subagent a755c31b).
---

# BUG-201: session owner reads state.json through an escaping symlink

## 症状

`sessionOwnerOf(run)` 读 `state.json` 判断案件归属。当 `state.json` 是指向案件外的
symlink 时，它跟随 symlink，把外部文件的 `session_id` 当成本案件的 owner；
`resolveRunForSession` / `enterSession` 的归属判断因此可被案件外内容影响。

契约（run-gates “Every case document read is contained”）要求 G18 且不跟随。

## 根因

`packages/bizsim-pack/src/host/workspace.mjs` 的 `sessionOwnerOf` 用
`fs.readFileSync(path.join(run, 'state.json'))`，而不是 `readState` / `caseFiles`；
同文件的 `isRunDir` 也用裸 `existsSync`。`checks/gates/document-only.mjs` 的
`raw case read` 规则不覆盖 `host/workspace.mjs`。boundary：缺失/损坏 state 仍抛错；
正常 owner 不变；`isRunDir` 的语义与 cockpit 一致（见 BUG-202）。

## 复现

1. 建 `runs/case-x/state.json` 为指向案件外 JSON 的 symlink（外部 JSON 带 `session_id`）；
2. `sessionOwnerOf("runs/case-x")` 返回外部 `session_id`；
3. 期望：G18/containment 错误，不读外部内容。

## 本该红的检查

`tests/lib/host/host-workspace.spec.mjs` 的 fixture 全部是正常文件；没有一条 symlink
用例，静态规则也没覆盖 host。

## 修复编组

- 编组: cluster
- 共同契约: same as BUG-199.
- 同组: BUG-199（primary）、BUG-200
- 不并组: BUG-202

## 修好判据

- 永久回归: `tests/lib/host/host-workspace.spec.mjs` :: `an escaping state symlink is not read as the case owner`
- boundary: 缺失/损坏 state 仍抛错；正常 owner 不变；`isRunDir` 与 cockpit 一致（BUG-202 的修复）；
  `raw case read` 规则覆盖 `host/workspace.mjs`。

## 红绿证据

- 先红: `3052c664` 的 `node --test --test-name-pattern="an escaping state symlink is not read as the case owner" tests/lib/host/host-workspace.spec.mjs`：`AssertionError: a state symlink outside the case must not become the owner`（返回外部 `session-outside`）
- 后绿: 同一用例 PASS；affected 七个 suite 95/95；`pnpm test` 全 lane 仅两条 release-record
  用例外绿（重切 `c3699d82` 后全绿）。
- 变异: `pnpm backlog:prove-red BUG-201-session-owner-follows-state-symlink` 在下面的反向补丁上 RED，
  HEAD 上 GREEN。
- 反向补丁：

```diff
diff --git a/packages/bizsim-pack/src/host/workspace.mjs b/packages/bizsim-pack/src/host/workspace.mjs
index b1aee6a8..1eee4cb9 100644
--- a/packages/bizsim-pack/src/host/workspace.mjs
+++ b/packages/bizsim-pack/src/host/workspace.mjs
@@ -113,3 +113,3 @@ export function sessionOwnerOf(run) {
   try {
-    state = JSON.parse(caseFiles(run).read('state.json'));
+    state = JSON.parse(fs.readFileSync(file, 'utf8'));
   } catch (error) {
```

## 修复关联

- 读 owner: `packages/bizsim-pack/src/host/workspace.mjs`（`sessionOwnerOf`）
- 唯一 reader: `packages/bizsim-pack/src/lib/read.mjs`（`caseFiles`）
- 机械 guard: `tests/lib/host/host-workspace.spec.mjs`（host 仍用 fs 做 run-bundle 谓词，规则覆盖留给 BUG-202 的 change）
- 回归: `tests/lib/host/host-workspace.spec.mjs`
- change: `case-read-containment-residuals`（carried，primary BUG-199）
