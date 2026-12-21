---
status: 已修
opened: 2026-12-21
severity: P1
source: contract
fix: 2026-12-21-round2-case-truth-hardening
family: round2-case-truth-hardening
review: agent
reviewed: 2026-12-21
reviewer: subagent:r2-reviewer
review_note: independent review subagent:r2-reviewer APPROVED; backlog:prove-red BUG-865-tar-unicode-casefold-collision RED then GREEN
---

# BUG-865: tar duplicate guard uses JS lowercase, not full case-fold (ß/ss, ς/σ collide on APFS)

## 症状

`readTar` 同时接受 `notes/aß.md` 与 notes/ass.md（以及 `ς`/`σ`）；在 macOS APFS 上它们是同一个 inode。`importCase` 按内存 Map 校验两条哈希后写盘，结果目录只剩 `aß.md`，内容变成 `CONTENT-FOR-SS\n`（eszett 条目被覆盖），manifest 却仍列出两条不同哈希的条目 → 导入后静默丢文件。

## 根因

BUG-829 的碰撞守卫用 `rel.normalize('NFC').toLowerCase()`；JS 的 toLowerCase 不做完整 Unicode case-fold：`ß` 仍 `ß`（≠ `ss`），`ς` 仍 `ς`（≠ `σ`）。宿主 APFS 的大小写不敏感比较认为它们相同，写入时后者覆盖前者。需要在写盘前按宿主实际折叠（或 full case-fold）拒绝，而不是仅 NFC/lowercase。

## 复现

`node --import tsx runtime/round2-hunt/parsers-containment/poc-04-tar-unicode-casefold-collision.ts`

```text
readTar accepted both entries: true true
imported dir entries ["aß.md"]; notes/aß.md => "CONTENT-FOR-SS\n"
manifest lists notes/aß.md and notes/ass.md (different hashes)
```

## 本该红的检查

Round 1 只覆盖 café 的 NFC/NFD；没有 `ß`/`ss`、`ς`/`σ` 的 full case-fold 矩阵，也没有「导入后 manifest 列出的每个文件都存在且哈希等于 manifest」的读回断言。

## 修复编组

- 编组: cluster
- 共同契约: case truth 的读取、派生与提交必须 bounded、contained、single-owned 且 fail closed：gate 读 hostile artifact 返回 contained data，untrusted 解析器不越预算，writer 输出过自己的 reader，派生视图等于权威谓词，状态序列原子提交。
- 同组: BUG-859-casefiles-read-lexical-symlink-escape
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-containment-residuals.spec.ts :: `tar import rejects entries that collide under host case folding`
- 必须保持：NFC/NFD 冲突拒绝、合法 tar 导入哈希校验。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "tar import rejects entries that collide under host case folding" tests/lib/run/round2-containment-residuals.spec.ts` -> Missing expected exception: notes/aß.md and notes/ass.md collide under host case folding
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-865-tar-unicode-casefold-collision` -> RED then GREEN（反向补丁见下）

```diff
diff --git b/packages/bizsim-pack/src/lib/case-tar.ts a/packages/bizsim-pack/src/lib/case-tar.ts
index 30c3fee2..46eba11b 100644
--- b/packages/bizsim-pack/src/lib/case-tar.ts
+++ a/packages/bizsim-pack/src/lib/case-tar.ts
@@ -124,15 +124,6 @@ export function safeArchivePath(rel: unknown): boolean {
   return segments.every(segment => segment !== '' && segment !== '.' && segment !== '..')
 }
 
-/**
- * Fold a path the way a case-insensitive host compares it. Plain `toLowerCase`
- * leaves ß/ss, ς/σ and ẞ/ss distinct, so round-trip through upper case to catch
- * full Unicode case folding (the host folds those names onto one inode).
- */
-function foldArchiveCase(rel: string): string {
-  return rel.normalize('NFC').toLowerCase().toUpperCase().toLowerCase().normalize('NFC')
-}
-
 /** Build a deterministic USTAR archive buffer. `entries` is [{path, data}] in final order. */
 export function buildTar(entries: readonly TarEntryInput[]): Buffer {
   const chunks: Buffer[] = []
@@ -234,7 +225,7 @@ export function readTar(file: string): Map<string, Buffer> {
     if (Buffer.byteLength(rel, 'utf8') > MAX_PATH_BYTES) throw new Error(`tar path is too long: ${rel}`)
     if (!safeArchivePath(rel)) throw new Error(`unsafe archive path: ${rel}`)
     if (type !== 0 && type !== 0x30) throw new Error(`unsupported tar entry type for ${rel}`)
-    const lower = foldArchiveCase(rel)
+    const lower = rel.normalize('NFC').toLowerCase()
     if (files.has(rel)) throw new Error(`duplicate tar entry: ${rel}`)
     if (seenLower.has(lower)) throw new Error(`case-insensitive duplicate tar entry: ${rel}`)
     seenLower.add(lower)
```

## 修复关联

- `packages/bizsim-pack/src/lib/case-tar.ts`（重复/碰撞守卫）
- `packages/bizsim-pack/src/lib/case-export.ts`（`importCase` 写盘与 manifest 校验）
- 契约：`openspec/specs/run/lifecycle/spec.md` 归档导入 · BUG-829 契约
