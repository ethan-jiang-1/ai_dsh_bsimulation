---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-ooxml-and-folder-ingest-fidelity
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:09af8835-3ed0-468c-a39c-6caf1cf85586
review_note: backlog:prove-red BUG-446-folder-ingest-counts-ignored-assets-in-limit RED then GREEN; archived in 2026-12-04-fix-ooxml-and-folder-ingest-fidelity
---

# BUG-446: Folder ingest counts non-document assets toward maxFiles 30 limit before classification

## 症状

当用户导入一个仅包含 15 份可读商业计划文档（远低于 30 份上限）和 20 张非文档资源（如 `.png`/`.jpg` 截图）的项目资料文件夹时，`ingestToInbox` 拒绝整个目录并报错 `file_limit_exceeded: folder contains more than 30 files`，导致附带配图/素材的正常资料夹无法导入。

违反契约：
- `openspec/specs/run/lifecycle/spec.md`（目录导入限额应对实际纳入转换的文档生效，对非支持附件仅作跳过提示而不应在有效文档未超限时阻断导入）

## 根因

- **Trigger**：导入文件夹中「受支持文档数 <= 30」，但加上图片等会被跳过的非文档文件后总文件数 `> 30`。
- **Mechanism**：`packages/bizsim-pack/src/lib/ingest.mjs` 中 `scanDirectoryEntries` 在分类扩展名之前就执行 `if (discovered.length >= limits.maxFiles) throw ingestError('file_limit_exceeded', ...)`，把后续会被 `processDirectory` 跳过的非文档文件也计入了 30 文件限额。
- **Owner**：`packages/bizsim-pack/src/lib/ingest.mjs`（`scanDirectoryEntries`、`processDirectory`）。
- **Boundary**：受支持文档实际超过 `maxFiles`（30）或总扫描条目超过目录防爆上限（`maxEntriesVisited`）仍须拒绝。
- **Falsifier**：创建含 15 个 `.md` 与 20 个 `.png` 的目录调用 `ingestToInbox`，应成功导入 15 份文档并记录 20 个 skipped 提示。

## 复现

创建临时目录写入 `doc-0..14.md` 与 `img-0..19.png`，调用 `ingestToInbox({ workspace, sourcePath })`：
实测抛出 `file_limit_exceeded: folder contains more than 30 files; narrow the folder to the core business materials`。

## 本该红的检查

<!-- P0/P1：这次漏掉了哪条检查面（空间/执行/类型/入口/断言/可见性），为什么它没红；
     没有就写 `none: this is a new face`。 -->

## 修复编组

- 编组: cluster
- 共同契约: `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`
- 同组: BUG-440

## 修好判据

- 永久回归: tests/lib/run/ingest.spec.mjs :: ingestToInbox does not count unsupported asset files toward maxFiles limit
- 边界保持绿色: 可摄取文档数超过 `maxFiles` 时仍触发 `file_limit_exceeded`，跳过的非文档资产仍写入 `manifest.files`。

## 红绿证据

- 先红: `node --test --test-name-pattern="ingestToInbox does not count unsupported asset files toward maxFiles limit" tests/lib/run/ingest.spec.mjs` -> `file_limit_exceeded`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-446-folder-ingest-counts-ignored-assets-in-limit`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/ingest.mjs
+++ b/packages/bizsim-pack/src/lib/ingest.mjs
@@ -303,9 +303,6 @@
       if (!entry.isFile()) continue;
       const cls = classifyExtension(path.extname(entry.name));
-      if (cls.kind === 'supported' || cls.kind === 'excel') {
-        if (actionableCount >= limits.maxFiles) {
-          throw ingestError('file_limit_exceeded', `folder contains more than ${limits.maxFiles} files; narrow the folder to the core business materials`);
-        }
-        actionableCount += 1;
+      if (discovered.length >= limits.maxFiles) {
+        throw ingestError('file_limit_exceeded', `folder contains more than ${limits.maxFiles} files; narrow the folder to the core business materials`);
       }
       discovered.push({ abs, rel, cls });
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-ooxml-and-folder-ingest-fidelity/proposal.md`
- `packages/bizsim-pack/src/lib/ingest.mjs`
- `tests/lib/run/ingest.spec.mjs`
