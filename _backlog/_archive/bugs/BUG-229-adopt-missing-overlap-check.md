---
status: 已修
opened: 2026-11-23
severity: P1
fix: adopt-overlap-containment
review: agent
reviewed: 2026-11-23
reviewer: subagent:d9fb90ca-4a8a-4cb1-b3ad-433a78773548
review_note: backlog:prove-red BUG-229 RED then GREEN; subagent review PASS
---

# BUG-229: bsim adopt 缺失源目标重叠检查导致自包含无限递归拷贝

## 症状

当源案例目录 `<src>` 内部存在目标工作区子目录 `<src>/subws` 时，执行 `bsim adopt <src> --workspace <src/subws> --slug self --move` 不会在操作前拒绝源与目标重叠，而是先创建 `<src>/subws/runs/` 并陷入 `.adopt-xxx/subws/runs/.adopt-xxx/...` 无限递归复制，直至内核报 `ENAMETOOLONG` 异常退出。

违反契约（`openspec/specs/deployment/spec.md` & `openspec/specs/run-protocol/spec.md`）：
- `A failed adopt SHALL copy a case through a staging directory and verify the copy before the target becomes visible, and SHALL leave no case-* directory when the copy or verification fails.`
- 案例移动骨架 `withCaseMove` 的重叠保护（兄弟命令 `migrate-case` 已开启 `checkOverlap: true`）要求在任何目录创建与复制发生前拒绝源/目标互相包含。

## 根因

- **trigger**：`bsim adopt <source> --workspace <ws> --slug <s>` 的目标 `<ws>/runs/case-<s>` 位于 `<source>` 目录树内部（例如 `<source>/subws`）。
- **mechanism**：`packages/bizsim-pack/scripts/bsim/commands/adopt.mjs` 调用 `withCaseMove(...)` 时遗漏 `checkOverlap: true`；同时入口的 `assertWorkspace` 仅检查 `<ws>/state.json` 是否直接存在，未检查 `<ws>` 是否处于 `<source>` 内部，导致 `copyCaseInto` 把正在写入的 `<ws>/runs/.adopt-*` 暂存目录也当作 `<source>` 内容递归复制进自身。此外 `adopt` 虽提供 `--move` 删除源目录，也未在命令对象上声明 `destructive: true`。
- **owner**：`packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`（`withCaseMove` 配置）。
- **boundary**：源目录与目标工作区互相独立（无父子包含关系）的正常 `bsim adopt` 与 `bsim adopt --move` 保持不变；目标已存在、symlink 源/目标父链及受保护根目录仍按既有规则拒绝。
- **falsifier**：在 `adopt.mjs` 传入 `withCaseMove` 的选项中补上 `checkOverlap: true`，再次执行相同命令会在 `ensureRunsDir` 与 `copyCaseInto` 之前立即拒绝（`the target is inside the source`），且 `<src>/subws/runs` 不会被创建。

## 复现

```sh
# src-case 为已 init 的有效案例目录，且内部有空目录 src-case/subws
bsim adopt src-case --workspace src-case/subws --slug self --move
# 观察输出: exit 2, stderr: bsim: ENAMETOOLONG: name too long, lstat '.../subws/runs/.adopt-.../subws/runs/.adopt-.../...'
# 期望输出: exit 2, stderr 明确提示目标在源目录内（the target is inside the source），且不创建 subws/runs
```

## 本该红的检查

1. **兄弟对称矩阵面（`tests/cli/adversarial-matrix.e2e.mjs`）**：`adopt` 在 `HOSTILE_VECTORS` 与兄弟差分矩阵中只测试了 symlink 父目录、symlink 源与受保护根，未将“源/目标互相包含（`checkOverlap`）”作为 `withCaseMove` 家族（`adopt` vs `migrate-case`）的对称测试向量。
2. **静态属性检查（`checks/gates/document-only.mjs`）**：`DESTRUCTIVE_COMMANDS` 未包含带 `--move` 删除能力的 `adopt`（虽未涉及 env 回退，但也未强制 `destructive: true`）。

## 修复编组

- 编组: solo
- 不并组: `withCaseMove` 内核与 `migrate-case` 均已正确实现 `checkOverlap: true`，仅 `adopt.mjs` 调用侧漏传该开关。

## 修好判据

- 永久回归: `tests/cli/adopt.e2e.mjs` :: `adopt refuses when target workspace is inside source case`
- boundary: `tests/cli/adopt.e2e.mjs` 与 `tests/cli/adversarial-matrix.e2e.mjs` 全绿，正常 `adopt` / `adopt --move` 行为不变，失败时不残留 `subws/runs`。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="adopt refuses when target workspace is inside source case" tests/cli/adopt.e2e.mjs` -> fail (`ENAMETOOLONG`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-229-adopt-missing-overlap-check`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs a/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs
index f9149462..63d1e574 100644
--- b/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs
+++ a/packages/bizsim-pack/scripts/bsim/commands/adopt.mjs
@@ -46,7 +46,6 @@ export const adopt = {
         target: rawTarget,
         targetAnchor: path.dirname(rawWorkspace),
         targetLabel: 'adopt target',
-        checkOverlap: true,
         checkCaseTarget: true,
         checkRunSetChild: true,
         allowExistingEmptyDir: false,
```

## 修复关联

- 修复变更：`adopt-overlap-containment`
- 涉及路径：`packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`、`packages/bizsim-pack/src/lib/case-ops.mjs`、`tests/cli/adopt.e2e.mjs`
