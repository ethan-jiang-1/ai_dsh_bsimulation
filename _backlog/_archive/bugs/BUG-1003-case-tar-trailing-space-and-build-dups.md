---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-case-archive-tar
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-1003-case-tar-trailing-space-and-build-dups: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-1003: case-tar readString().trimEnd() strips trailing spaces from filenames and buildTar allows duplicates

## 症状

1. 使用 `buildTar` 写入带尾部空格的文件名 `'notes/file '` 再经 `readTar` 读回时，键名被静默篡改为 `'notes/file'`。
2. 当归档同时包含 `'notes/file '` 与 `'notes/file'` 时，`readTar` 将两者折叠并报 `duplicate tar entry: notes/file`。
3. `buildTar` 本身不做重复路径或大小写折叠碰撞检查，能成功产出 `readTar` 立即拒绝的损坏归档（如两条 `'notes/a.md'`）。

## 根因

Trigger → mechanism → symptom：
- `readString`（`packages/bizsim-pack/src/lib/case-tar.ts`）在按首个 `\0` 截断 USTAR 字符串字段后又调用了 `.trimEnd()`，把文件名合法的尾部空白字符一并裁掉。
- `buildTar`（`packages/bizsim-pack/src/lib/case-tar.ts`）仅调用 `safeArchivePath(entry.path)`，未像 `readTar` 一样维护 `seen` / `foldArchiveCase` 集合以拒绝重复条目，导致生产者与消费者契约不对称。

Owner：`packages/bizsim-pack/src/lib/case-tar.ts`（`readString`、`buildTar`）。

Boundary：
- USTAR 头部的 `\0` 填充字节仍必须被去除。
- 现有 NFC/NFD、全 Unicode 大小写折叠（含 `ß`/`ss`、`ς`/`σ`）以及 `BUG-934` 无点 `ı` 保留行为必须不受影响。

## 复现

使用 `buildTar` 与 `readTar`（`laneC-repro2.ts` C-7a/C-7a2 与 `laneC-repro.ts` C-7b）：

```ts
buildTar([{ path: 'notes/file ', data: 'hello' }]) // -> readTar
buildTar([{ path: 'notes/file ', data: '1' }, { path: 'notes/file', data: '2' }]) // -> readTar
buildTar([{ path: 'notes/a.md', data: '1' }, { path: 'notes/a.md', data: '2' }]) // -> readTar
```

观察输出：

```text
C-7a REAL OBSERVED (trailing space): { written: 'notes/file ', readKeys: [ 'notes/file' ] }
C-7a2 REAL OBSERVED (notes/file  + notes/file): { readTarError: 'duplicate tar entry: notes/file' }
C-7b OBSERVED (buildTar duplicate): {
  buildTarSucceeded: true,
  readTarError: 'duplicate tar entry: notes/a.md'
}
```

预期输出：
- `'notes/file '` 往返后保持 `'notes/file '`。
- `buildTar` 在检测到重复或大小写折叠碰撞路径时立即抛出错误，不产出 `readTar` 拒绝的归档。

## 本该红的检查

**缺失检查面：断言/模糊往返**。`tests/lib/case/case-tar.spec.ts` 与 `tests/lib/run/round2-containment-residuals.spec.ts` 测试了 Unicode 折叠与 `readTar` 去重，未测试尾部空白字符往返及 `buildTar` 自身的重复路径拒绝。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/case/case-tar.spec.ts` :: `tar round-trip preserves trailing spaces and buildTar rejects duplicate entries`
- boundary：无点 `ı` 与 `i` 仍各自保留；ASCII/NFC/NFD/Unicode 大小写碰撞仍被拒绝。

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/case/case-tar.spec.ts -t "tar round-trip preserves trailing spaces and buildTar rejects duplicate entries"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/case/case-tar.spec.ts -t "tar round-trip preserves trailing spaces and buildTar rejects duplicate entries"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-1003-case-tar-trailing-space-and-build-dups` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/case-tar.ts a/packages/bizsim-pack/src/lib/case-tar.ts
index da10a7d1..dc15cb5f 100644
--- b/packages/bizsim-pack/src/lib/case-tar.ts
+++ a/packages/bizsim-pack/src/lib/case-tar.ts
@@ -144,13 +144,9 @@ function foldArchiveCase(rel: string): string {
 /** Build a deterministic USTAR archive buffer. `entries` is [{path, data}] in final order. */
 export function buildTar(entries: readonly TarEntryInput[]): Buffer {
   const chunks: Buffer[] = []
-  const seenLower = new Set<string>()
   let total = 0
   for (const entry of entries) {
     if (!safeArchivePath(entry.path)) throw new Error(`unsafe archive path: ${entry.path}`)
-    const folded = foldArchiveCase(entry.path)
-    if (seenLower.has(folded)) throw new Error(`duplicate tar entry: ${entry.path}`)
-    seenLower.add(folded)
     const data = Buffer.isBuffer(entry.data) ? entry.data : Buffer.from(entry.data)
     if (data.length > MAX_FILE_BYTES) throw new Error(`file is too large to export: ${entry.path}`)
     total += data.length
@@ -179,7 +175,7 @@ export function writeTar(outFile: string, entries: readonly TarEntryInput[]): st
 
 function readString(buffer: Buffer, offset: number, length: number): string {
   const end = buffer.indexOf(0, offset)
-  return buffer.toString('utf8', offset, end >= 0 && end < offset + length ? end : offset + length)
+  return buffer.toString('utf8', offset, end >= 0 && end < offset + length ? end : offset + length).trimEnd()
 }
 
 function readOctal(buffer: Buffer, offset: number, length: number): number {
```

## 修复关联

- `packages/bizsim-pack/src/lib/case-tar.ts`（`readString`、`buildTar`、`readTar`、`foldArchiveCase`）
- `tests/lib/case/case-tar.spec.ts`
- `tests/lib/run/round2-containment-residuals.spec.ts`
- 相关历史卡：`BUG-934`
