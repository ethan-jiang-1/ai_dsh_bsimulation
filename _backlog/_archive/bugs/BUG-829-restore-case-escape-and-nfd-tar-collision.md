---
status: 已修
opened: 2026-12-20
severity: P1
source: contract
fix: 2026-12-20-untrusted-case-containment
family: untrusted-case-containment
review: agent
reviewed: 2026-12-20
reviewer: subagent:containment-reviewer
review_note: backlog:prove-red BUG-829-restore-case-escape-and-nfd-tar-collision RED then GREEN; independent review subagent:containment-reviewer APPROVED
---

# BUG-829: `restoreCase` 越界逃逸工作区 + `readTar` NFC/NFD 同名冲突（限定项）

## 症状

归档恢复必须受限于目标工作区 `runs/` 内；tar 条目名需防范 macOS NFC/NFD 冲突。

实际观测见 `## 复现` 的 `[CONFIRMED]` 实测输出：旧实现没有阻止/修正该边界输入。

## 根因

篡改 `state.json` 的 `run_id` 为 `../../escaped-case` 及 sidecar `original_basename` 为 `..` 后，`restoreCase` 将 Case 恢复到工作区之外；`readTar` 保留 `café.md`（NFC）与 `café.md`（NFD）两个独立键（macOS 解包时会互相覆盖）。（限定：`rotateRunIterationDirs` 因先触发 `G17` 未到达 `ENOTEMPTY`，已剔除该子断言。）

定位：[case-archive.ts](../../packages/bizsim-pack/src/lib/case-archive.ts#L118)（`restoreCase`）· [case-tar.ts](../../packages/bizsim-pack/src/lib/case-tar.ts#L180)（`readTar`）

## 复现

- 发现方式：`contract` — 先读合同/源码，再用隔离临时目录脚本对入口做边界输入实证（exit 0）。
- Round 1 候选簇：`C3` — 路径包含性、归档导入与恢复。
- 触发输入/入口：见 `## 根因` 中点名的输入与入口；实测记录如下（逐字取自本轮 `[CONFIRMED]` 输出）：

```text
`[DROPPED] R1-20 [P1] rotErr="G17: rerun /: presented file is outside the case: /" stranded=false escapedTo=".../escaped-case" escapedOutsideWs=true restoreErr="" nfdTarKeys=2`（仅计入已实证的 `escapedOutsideWs=true` 与 `nfdTarKeys=2`）。
```

## 本该红的检查

- 现有 containment / archive 负测未覆盖这个路径（内部 symlink + `..`、导入可执行位、重叠 ZIP、NFC/NFD 撞名）；因此旧实现没有被断言拦住。
- 修就绪时须先在建议泳道（`tests/cli/lifecycle.e2e.ts / tests/lib/run`）加负控红测；现有测试全部绿但未拦住本卡输入。

## 修复编组

- 编组: cluster
- 共同契约: Case and archive boundaries are enforced canonically: untrusted pathnames or archive entries may not escape their target root, plant executable or session evidence, or collide under Unicode normalization.
- 同组: BUG-821-symlink-dotdot-containment-read-escape, BUG-822-import-case-untrusted-shim-executable, BUG-829-restore-case-escape-and-nfd-tar-collision
- 不并组: BUG-823..828（bounded-untrusted-parsing）
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: case restore stays inside runs and tar reader rejects NFC/NFD collisions
- 必须保持绿色：`tests/lib/case/case-export.spec.ts`、`tests/lib/case/case-archive.spec.ts`、`tests/lib/case/case-tar.spec.ts`、`tests/lib/evidence/session-log.spec.ts`、`tests/lib/evidence/trajectory-diagnose.spec.ts`、`tests/lib/run/ingest.spec.ts`、`tests/lib/run/paths.spec.ts` 的既有合法输入。

## 红绿证据

- 先红: 修复前 restoreCase 把 state.run_id/sidecar original_basename 篡改的 Case 恢复到 workspace 外，readTar 保留两个 NFC/NFD 键；首轮该文件 9/9 失败。
- 后绿: 修复后该命名回归通过；`tests/lib/run/round1-untrusted-input-containment.e2e.ts` 9/9 通过，`tests/hitl` + `tests/lib/host` 21 files / 214 tests 通过。
- 变异: `pnpm backlog:prove-red BUG-829-restore-case-escape-and-nfd-tar-collision` RED then GREEN（下方 reverse patch 只回退本卡修复）。

````diff
diff --git a/packages/bizsim-pack/src/lib/case-archive.ts b/packages/bizsim-pack/src/lib/case-archive.ts
index 0a39ad8a..e0f1289b 100644
--- a/packages/bizsim-pack/src/lib/case-archive.ts
+++ b/packages/bizsim-pack/src/lib/case-archive.ts
@@ -134,16 +134,10 @@ export function restoreCase(archivedDir: string, { to = null }: { readonly to?:
       const sidecarFile = sidecarFor(resolvedSource)
       const sidecar = readOptionalJson(sidecarFile, 'archive sidecar')
       const original = sidecar?.original_basename ?? path.basename(resolvedSource).split('__')[0] ?? state.run_id
-      const originalText = asText(original)
-      const leaf = path.basename(originalText)
-      let candidate = to ? path.resolve(to) : null
-      if (candidate === null) {
-        if (leaf === '' || leaf === '.' || leaf === '..' || leaf !== originalText) {
-          throw new Error(`archive sidecar has an unsafe original basename: ${JSON.stringify(originalText)}; pass an explicit restore target`)
-        }
-        candidate = path.join(runsRoot, leaf)
-      }
-      const workspace = path.dirname(runsRoot)
+      const leaf = path.basename(asText(original))
+      const safeLeaf = leaf === '' || leaf === '.' || leaf === '..' ? state.run_id : leaf
+      const candidate = to ? path.resolve(to) : path.join(runsRoot, safeLeaf)
+      const workspace = path.dirname(path.dirname(candidate))
 
       return withCaseMove(
         {
diff --git a/packages/bizsim-pack/src/lib/case-tar.ts b/packages/bizsim-pack/src/lib/case-tar.ts
index 46eba11b..e275feee 100644
--- a/packages/bizsim-pack/src/lib/case-tar.ts
+++ b/packages/bizsim-pack/src/lib/case-tar.ts
@@ -225,7 +225,7 @@ export function readTar(file: string): Map<string, Buffer> {
     if (Buffer.byteLength(rel, 'utf8') > MAX_PATH_BYTES) throw new Error(`tar path is too long: ${rel}`)
     if (!safeArchivePath(rel)) throw new Error(`unsafe archive path: ${rel}`)
     if (type !== 0 && type !== 0x30) throw new Error(`unsupported tar entry type for ${rel}`)
-    const lower = rel.normalize('NFC').toLowerCase()
+    const lower = rel.toLowerCase()
     if (files.has(rel)) throw new Error(`duplicate tar entry: ${rel}`)
     if (seenLower.has(lower)) throw new Error(`case-insensitive duplicate tar entry: ${rel}`)
     seenLower.add(lower)
````

## 修复关联

- 本卡来源：`contract`（Round 1 动态猎虫，`[CONFIRMED]` 实测）。
- 建议迭代入口：[case-archive.ts](../../packages/bizsim-pack/src/lib/case-archive.ts#L118)（`restoreCase`）· [case-tar.ts](../../packages/bizsim-pack/src/lib/case-tar.ts#L180)（`readTar`）
- 永久回归落点：`tests/lib/run/round1-untrusted-input-containment.e2e.ts` :: case restore stays inside runs and tar reader rejects NFC/NFD collisions
