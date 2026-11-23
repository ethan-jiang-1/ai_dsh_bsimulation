---
status: 已修
opened: 2026-11-23
severity: P1
fix: cases-runs-eacces-refusal
review: agent
reviewed: 2026-11-24
reviewer: subagent:a91c5b17-8c3c-42e7-8282-9effc2962ae5
review_note: backlog:prove-red BUG-230 RED then GREEN; subagent review PASS
---

# BUG-230: cockpit cases 吞掉 runs/ 权限错误并与 bsim list 判定分裂

## 症状

当工作区的 `runs/` 目录存在但不可读（例如 `chmod 000`，触发 `EACCES`）时：
- `bsim list --workspace <ws>` 直接失败并报 `EACCES: permission denied`；
- Cockpit 的 `readCases([ws])`（`/bizsim/cases` 底层读取）却返回 `[{ path: ws, isWorkspace: false, runs: [] }]`（无 `error` 字段），将权限拒绝错误静默折叠为“不是工作区且 0 个案例”。

违反契约（`openspec/specs/cockpit/spec.md` & `docs/design/85-artifact-grammar.md` / 错误归因原则）：
- 不可读错误禁止被折叠为“缺失/空”；且 `routes.mjs` 明确约定“an unreadable `runs/` is a payload refusal: answer 400 rather than listing runs”（仅单案例损坏才降级为行级 `error`）。

## 根因

- **trigger**：工作区 `<ws>/runs` 存在但不可列目录（`EACCES` 等非 `ENOENT` 文件系统错误），调用 `readCases([ws])` 或 `POST /bizsim/cases`。
- **mechanism**：`packages/bizsim-pack/src/cockpit/cases.mjs` 中 `readWorkspace` 先调用 `runSetDir(dir)`（仅做 `lstatSync`，能放过权限为 `0o000` 的普通目录），随后在调用 `readRunSetEntries(runsDir)` 时使用了无差别裸 `catch { return { path: dir, isWorkspace: false, runs: [] }; }`，把 `EACCES` 等全部异常吞成非工作区空列表。
- **owner**：`packages/bizsim-pack/src/cockpit/cases.mjs`（`readWorkspace`）。
- **boundary**：`<ws>/runs` 不存在时（`readRunSetEntries` 正常返回 `[]`）仍返回 `{ path: dir, isWorkspace: false, runs: [] }`；单个 run 内部文件损坏仍按行级 `row.error` 降级而不拖垮整个工作区。
- **falsifier**：移除 `readWorkspace` 对 `readRunSetEntries(runsDir)` 的无差别 `catch`（或显式透传非缺失异常给 `casesRoute` 返回 400 / 行级报错），`chmod 000 <ws>/runs` 下 `readCases` 不再返回 `isWorkspace: false` 且与 `bsim list` 一致拒绝。

## 复现

```sh
mkdir -p /tmp/eacces-ws/runs
chmod 000 /tmp/eacces-ws/runs
# CLI: bsim list --workspace /tmp/eacces-ws -> throws EACCES
# Cockpit: readCases(['/tmp/eacces-ws']) -> [{"path":"/tmp/eacces-ws","isWorkspace":false,"runs":[]}]
```

## 本该红的检查

1. **静态 Linter 面（`checks/gates/document-only.mjs`）**：`no-silent-error-collapse` 仅匹配 `return null/false/undefined/[]/{}`，对返回非空对象字面量 `{ path: dir, isWorkspace: false, runs: [] }` 的 `catch` 块完全未告警。
2. **跨消费者差分与混沌矩阵面（`tests/cli/cross-consumer-dirty-home.e2e.mjs`、`tests/lib/gates/adversarial-matrix.spec.mjs`）**：矩阵只施加了 symlink 与损坏 JSON，未包含 `chmod 000`（`EACCES`）权限夹具，因此未测出 `bsim list` 与 `readCases` 的行为分歧。

## 修复编组

- 编组: solo
- 不并组: `runSetDir` 与 `bsim list` 均未吞错，仅 `cockpit/cases.mjs#readWorkspace` 存在该无差别 `catch`。

## 修好判据

- 永久回归: `tests/cli/cross-consumer-dirty-home.e2e.mjs` :: `unreadable runs directory EACCES fails closed across bsim list, readCases, and /bizsim/cases`
- boundary: `runs/` 缺失的新空目录、`runs/` 为 symlink、`runs/` 为文件、以及单案例 `state.json` 损坏的行级降级均保持原有语义不变。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="unreadable runs directory \(EACCES\) fails closed across bsim list, readCases, and /bizsim/cases" tests/cli/cross-consumer-dirty-home.e2e.mjs` -> fail (`Missing expected exception`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-230-cases-swallows-eacces-on-runs`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/cockpit/cases.mjs a/packages/bizsim-pack/src/cockpit/cases.mjs
index 8a5657bc..1e28aa3c 100644
--- b/packages/bizsim-pack/src/cockpit/cases.mjs
+++ a/packages/bizsim-pack/src/cockpit/cases.mjs
@@ -93,7 +93,12 @@ function readWorkspace(pathValue) {
   // The run set is a real directory inside the workspace; `runSetDir` refuses a
   // symlink or non-directory, and `readCases` lets that refusal reach the route.
   const runsDir = runSetDir(dir);
-  const entries = readRunSetEntries(runsDir);
+  let entries = [];
+  try {
+    entries = readRunSetEntries(runsDir);
+  } catch {
+    return { path: dir, isWorkspace: false, runs: [] };
+  }
   const runs = entries
     .filter((entry) => entry.isDirectory() && !entry.name.startsWith('.') && !entry.name.startsWith('_'))
     .map((entry) => path.join(runsDir, entry.name))
```

## 修复关联

- 修复变更：`cases-runs-eacces-refusal`
- 涉及路径：`packages/bizsim-pack/src/cockpit/cases.mjs`、`packages/bizsim-pack/src/cockpit/routes.mjs`、`tests/cli/cross-consumer-dirty-home.e2e.mjs`
