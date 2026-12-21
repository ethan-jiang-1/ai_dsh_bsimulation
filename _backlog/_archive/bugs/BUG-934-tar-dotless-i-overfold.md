---
status: 已修
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
review: agent
reviewed: 2026-12-21
reviewer: subagent:r3-reviewer-parser
review_note: backlog:prove-red BUG-934-tar-dotless-i-overfold RED then GREEN
---

# BUG-934: tar full case-fold over-collides dotless ı with i (valid archive rejected)

## 症状

Round-2 BUG-865 — tar import rejects entries that collide under host case folding (and must still accept names the host keeps apart).

An archive containing `i.md` and `ı.md`: the host keeps both names (APFS), but `readTar` throws `case-insensitive duplicate tar entry: ı.md`. Observed host names (both coexist) ["i.md","ı.md"] / readTar THREW.

## 根因

`foldArchiveCase` (case-tar.ts:132-134) is `rel.normalize('NFC').toLowerCase().toUpperCase().toLowerCase()`. `toUpperCase('ı')` is `I`, so `ı.md` folds to `i.md`. BUG-865's fix made the guard over-broad for this host.

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-07-tar-dotless-i-overfold.ts`

## 本该红的检查

No positive test that two names the host keeps apart stay importable; the round-2 test only asserts colliding pairs.

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-containment-residuals.spec.ts :: names the host keeps apart are not treated as a tar collision
- 必须保持：The BUG-865 ß/ss and ς/σ collision cases stay rejected.

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "names the host keeps apart are not treated as a tar collision" tests/lib/run/round2-containment-residuals.spec.ts` -> case-insensitive duplicate tar entry: ı.md
- 后绿: 同一命令 -> pass（修复后）
- 变异: `pnpm backlog:prove-red BUG-934` -> RED then GREEN（反向补丁见下）

````diff
diff --git b/packages/bizsim-pack/src/lib/case-tar.ts a/packages/bizsim-pack/src/lib/case-tar.ts
index dc15cb5f..30c3fee2 100644
--- b/packages/bizsim-pack/src/lib/case-tar.ts
+++ a/packages/bizsim-pack/src/lib/case-tar.ts
@@ -127,18 +127,10 @@ export function safeArchivePath(rel: unknown): boolean {
 /**
  * Fold a path the way a case-insensitive host compares it. Plain `toLowerCase`
  * leaves ß/ss, ς/σ and ẞ/ss distinct, so round-trip through upper case to catch
- * full Unicode case folding (the host folds those names onto one inode). Dotless
- * `ı` (U+0131) is an exception: the host keeps it distinct from `i`, but the
- * upper-case round trip would map it to `I` -> `i`, so fold around it.
+ * full Unicode case folding (the host folds those names onto one inode).
  */
 function foldArchiveCase(rel: string): string {
-  const normalized = rel.normalize('NFC')
-  if (!normalized.includes('\u0131')) return normalized.toLowerCase().toUpperCase().toLowerCase().normalize('NFC')
-  return normalized
-    .split('\u0131')
-    .map(part => part.toLowerCase().toUpperCase().toLowerCase())
-    .join('\u0131')
-    .normalize('NFC')
+  return rel.normalize('NFC').toLowerCase().toUpperCase().toLowerCase().normalize('NFC')
 }
 
 /** Build a deterministic USTAR archive buffer. `entries` is [{path, data}] in final order. */
````

## 修复关联

- `packages/bizsim-pack/src/lib/case-tar.ts` (`foldArchiveCase`)
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

