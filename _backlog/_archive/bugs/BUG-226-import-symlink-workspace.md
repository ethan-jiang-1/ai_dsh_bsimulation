---
status: 已修
opened: 2026-11-23
severity: P2
fix: fix-import-symlink-workspace
review: agent
reviewed: 2026-11-23
reviewer: subagent:0dabc2b0-4ae0-48aa-a69d-80ddbe24288a
review_note: backlog:prove-red BUG-226-import-symlink-workspace RED then GREEN; 33/33 export/compat PASS; 21/21 verify PASS; subagent:0dabc2b0-4ae0-48aa-a69d-80ddbe24288a APPROVE
---

# BUG-226: bsim import follows a symlinked workspace parent and writes the case outside the named run set

## 症状

`bsim import <archive.tar> <link-ws>/runs/case-imported`, where `<link-ws>` is a symlink to `<outside>`, exits 0 and writes the imported case into `<outside>/runs/case-imported` instead of refusing the symlinked workspace parent before creating anything (`openspec/specs/run-protocol/spec.md`: "Case lifecycle moves, identity transfers, and external outputs use shared operation skeletons").

## 根因

触发：传递给 `importCase(archiveFile, targetDir)` 的 `<targetDir>` 位于 `<workspace>/runs/<case>`，且 `<workspace>` 本身是 symlink。
机制：`packages/bizsim-pack/src/lib/case-export.mjs` 中的 `importCase` 传给 `withCaseMove` 的 `targetAnchor` 为 `path.dirname(path.dirname(candidate))`（即 `<workspace>` 本身），`assertRealPath(anchor, target)` 从 `canonicalPath(anchor)` 开始向下检查，因而跳过了 `<workspace>` 自身的 symlink 身份；而同族 `migrate-case`/`adopt`/`restore` 均将锚点设到 `<workspace>` 的父目录。
owner：`packages/bizsim-pack/src/lib/case-export.mjs`（`importCase` `targetAnchor`）。
boundary：正常 `<workspace>/runs/<case>` 导入、直接目标 `<dir>/<case>`（含 `/tmp` 等非 `runs` 父级多级缺省创建）以及 `case-export.spec.mjs` 全部保持不变；已占用/非空/D-owned 目标仍拒绝。
证伪：将 `runs` 父级的 `targetAnchor` 设为 `path.dirname(path.dirname(path.dirname(candidate)))` 后，`import refuses a symlinked workspace parent directory` 立即转绿且 `<outside>/runs` 保持为空。

## 复现

```sh
ln -s /tmp/outside /tmp/link-ws
bsim import case.tar /tmp/link-ws/runs/case-imported
```

永久回归测试：`tests/cli/export.e2e.mjs` :: `import refuses a symlinked workspace parent directory`。

## 本该红的检查

`tests/cli/export.e2e.mjs` 中的 `import does not write through a symlinked parent` 仅构造了两段路径 `<link>/case-imported`（而非真实 CLI 的三段 `<link-ws>/runs/case-imported`），未能覆盖 `<workspace>` 本身为 symlink 的情况；后续被 Change 3/3 兄弟差分矩阵捕获。

## 修复编组

- 编组: solo
- 不并组: `withCaseMove` 已具备完整 `assertRealPath` 能力，仅 `importCase` 的 `targetAnchor` 深度少一层（与 `BUG-217`/`case-operation-skeletons` 不同，不涉及其他未修调用方）。

## 修好判据

- 永久回归: `tests/cli/export.e2e.mjs` :: `import refuses a symlinked workspace parent directory`
- boundary: `tests/cli/export.e2e.mjs`、`tests/lib/case/case-export.spec.mjs` 与 `tests/lib/case/compat.e2e.mjs` 全部 PASS。

## 红绿证据

- 先红: `node --test --test-name-pattern="import refuses a symlinked workspace parent directory" tests/cli/export.e2e.mjs` -> FAIL (`AssertionError: a symlinked workspace parent must not import`, `actual: 0`)
- 后绿: 同一命令 -> PASS（`tests/cli/export.e2e.mjs` 13/13、`tests/lib/case/case-export.spec.mjs` 10/10、`tests/lib/case/compat.e2e.mjs` 10/10）
- 变异: `pnpm backlog:prove-red BUG-226-import-symlink-workspace`（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/case-export.mjs a/packages/bizsim-pack/src/lib/case-export.mjs
index d3f9c787..0958e6d9 100644
--- b/packages/bizsim-pack/src/lib/case-export.mjs
+++ a/packages/bizsim-pack/src/lib/case-export.mjs
@@ -84,9 +84,7 @@ export function importCase(archiveFile, targetDir) {
   return withCaseMove(
     {
       target: candidate,
-      targetAnchor: path.basename(path.dirname(candidate)) === 'runs'
-        ? path.dirname(path.dirname(path.dirname(candidate)))
-        : path.dirname(path.dirname(candidate)),
+      targetAnchor: path.dirname(path.dirname(candidate)),
       targetLabel: 'import target',
       checkCaseTarget: true,
       allowExistingEmptyDir: true,
```

## 修复关联

- fix change: `fix-import-symlink-workspace`
- 路径：`packages/bizsim-pack/src/lib/case-export.mjs`、`tests/cli/export.e2e.mjs`
- 同类复扫：`adopt.mjs`、`migrate.mjs`、`case-archive.mjs#restoreCase` 均已将 `targetAnchor` 设为 `<workspace>` 的父目录，仅 `importCase` 锚点少一层。
