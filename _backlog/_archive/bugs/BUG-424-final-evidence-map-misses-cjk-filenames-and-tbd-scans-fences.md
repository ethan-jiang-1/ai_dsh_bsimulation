---
status: 已修
opened: 2026-12-03
severity: P2
fix: locale-invariant-gate-and-placeholder-rules
review: agent
reviewed: 2026-12-02
reviewer: subagent:d78f1fb4-00f0-443b-af7d-8d43323835f7
review_note: independent review PASS on 01a1e4b2; backlog:prove-red BUG-424-final-evidence-map-misses-cjk-filenames-and-tbd-scans-fences RED then GREEN
---

# BUG-424: FINAL.md Evidence map skips nonexistent CJK filenames (work/不存在.md PASSES) and TBD check falsely scans fenced code blocks

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。

## 症状

1. **CJK 文件名绕过 `FINAL.md ## Evidence map` 存在性校验（红转绿，语言轴翻转）**：
   - 同一份 v11 `deliverables/FINAL.md`，在 `## Evidence map` 引用不存在文件：
     - `SRC-1, work/missing.md` → `bsim check --gate final` **FAIL (1)**（`which does not exist in the case`）。
     - `SRC-1, work/不存在.md` → `bsim check --gate final` **PASS (0)**（`gates/final.mjs:78` `EVIDENCE_FILE` 正则仅匹配 ASCII `[A-Za-z0-9_./-]`，而 `panel.mjs` 允许 CJK 文件名如 `财务.json`）。
2. **`FINAL` 的 `TBD/TODO` 检测无视 fenced 代码块**：
   - `gates/final.mjs:188` 对原始 `text` 做 `/\b(TBD|TODO)\b/i.test(text)` 而未走 `unfencedText(parseDocument(text))`，在 fenced 代码块中出现示例词即导致 `FAIL (1)`（`FINAL contains TBD/TODO`）。

预期行为出处：`openspec/specs/artifacts/decision-brief/spec.md`（every named evidence file SHALL exist inside the case）；`CHARTER.md` §12 & `openspec/specs/run/gates/spec.md`（fenced 内容不得误触发门禁）。

## 根因

- **trigger**：`deliverables/FINAL.md` 的 `## Evidence map` 引用包含 CJK 字符的案件内文件（如 `work/不存在.md`），或 `FINAL.md` 的 fenced 代码块中出现 `TBD`/`TODO` 示例字样。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/final.mjs` 中 `EVIDENCE_FILE` 仅匹配 ASCII 字符集 `[A-Za-z0-9_./-]`，跳过所有 CJK 路径；`checkFinalInner` 直接对原始 `text` 做 `/\b(TBD|TODO)\b/i` 正则匹配而非 `unfencedText(parseDocument(text))`。
- **symptom**：引用不存在的 CJK 文件名静默 PASS，而 fenced 代码块内的 `TBD`/`TODO` 被误判为正文占位符 FAIL。
- **boundary**：存在的 CJK 案件文件（如 `work/财务.json`）应 PASS，正文（unfenced）中的 `TBD`/`TODO` 仍必须 FAIL，URL 仍被剥离。

## 复现

```sh
node --test --test-name-pattern="final gate validates CJK evidence filenames and ignores TBD/TODO inside fenced code blocks" tests/lib/gates/bilingual-gates.spec.mjs
```

## 本该红的检查

- `final` 门禁缺少 CJK 文件名存在性校验与 fenced 代码块内 `TBD/TODO` 负向回归测试。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的语言、标点与占位符判定必须双语等价且严格区分占位符与正常业务正文（Family F4）
- 同组: BUG-341, BUG-342, BUG-417, BUG-418, BUG-419, BUG-420, BUG-424
- 不并组: BUG-343/BUG-421/BUG-422（数值计算与 scenario 模型契约）；BUG-415/BUG-416/BUG-423（brief/pack/structure 渲染与多候选结构契约）

## 修好判据

- 永久回归: tests/lib/gates/bilingual-gates.spec.mjs :: final gate validates CJK evidence filenames and ignores TBD/TODO inside fenced code blocks

## 红绿证据

- 先红: `node --test --test-name-pattern="final gate validates CJK evidence filenames and ignores TBD/TODO inside fenced code blocks" tests/lib/gates/bilingual-gates.spec.mjs` -> FAIL (`missing CJK evidence filename work/不存在.md must fail final gate`)
- 后绿: 同一命令 -> pass (1/1); 11 套门禁套件 173/173 pass
- 变异: `pnpm backlog:prove-red BUG-424-final-evidence-map-misses-cjk-filenames-and-tbd-scans-fences`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/final.mjs
+++ b/packages/bizsim-pack/src/lib/gates/final.mjs
@@ -75,22 +75,7 @@ function sourceIds(runDir) {
   return new Set(sources.map((source) => source?.source_id).filter(Boolean));
 }
 
-const EVIDENCE_EXT = /\.(?:md|json|jsonl|csv|txt|ya?ml|png|svg|tgz)$/i;
-const EVIDENCE_DELIMS = /[\s`|,;:!?()[\]{}<>"'、，；：。！？（）【】《》“”‘’]+/u;
-const EVIDENCE_URL = /https?:\/\/[^\s,;:()[\]{}<>"'、，；：（）【】《》“”‘’]+/gu;
-
-function extractEvidenceFiles(cell) {
-  const cleaned = String(cell ?? '').replace(EVIDENCE_URL, ' ');
-  const files = new Set();
-  for (const raw of cleaned.split(EVIDENCE_DELIMS)) {
-    const token = raw.replace(/\.+$/g, '');
-    if (!token || !EVIDENCE_EXT.test(token)) continue;
-    // Separate CJK prose directly glued before an ASCII relative path (e.g. "见basis/BASIS.md").
-    const cjkPrefixAsciiPath = /^[\u3400-\u9fff\uf900-\ufaff]+([A-Za-z0-9_.-]+\/[^\s]+)$/.exec(token);
-    files.add(cjkPrefixAsciiPath ? cjkPrefixAsciiPath[1] : token);
-  }
-  return [...files];
-}
+const EVIDENCE_FILE = /[A-Za-z0-9_./-]+\.(?:md|json|jsonl|csv|txt|ya?ml|png|svg|tgz)\b/g;
 
 /** A source-map row's basis ids, source ids, and named evidence files resolve in the case. */
 function referenceErrors(runDir, cells, columns, claim) {
@@ -104,7 +89,8 @@ function referenceErrors(runDir, cells, columns, claim) {
   for (const ref of new Set([...String(cells[columns[4]] ?? '').matchAll(/SRC-\d+/g)].map((match) => match[0]))) {
     if (!sources.has(ref)) errors.push(`FINAL source map ${claim} cites ${ref}, which is not in basis/sources.json`);
   }
-  for (const file of extractEvidenceFiles(cells[columns[4]])) {
+  const evidenceCell = String(cells[columns[4]] ?? '').replace(/https?:\/\/\S+/g, ' ');
+  for (const file of new Set(evidenceCell.match(EVIDENCE_FILE) ?? [])) {
     if (!files.exists(path.join(runDir, file))) {
       errors.push(`FINAL source map ${claim} names evidence ${file}, which does not exist in the case`);
     }
@@ -203,8 +189,7 @@ function checkFinalInner(runDir) {
   const v9 = Number.isInteger(state?.run_schema_version) && state.run_schema_version >= 9;
   const sections = v9 ? V9_FINAL_SECTIONS : FINAL_SECTIONS;
   checkFinalSections(text, sections, errors);
-  const unfenced = unfencedText(parseDocument(text));
-  if (/\b(TBD|TODO)\b/i.test(unfenced)) errors.push('FINAL contains TBD/TODO');
+  if (/\b(TBD|TODO)\b/i.test(text)) errors.push('FINAL contains TBD/TODO');
 
   if (v9) {
     // A gate returns data: a malformed FINAL is an error row, never a raw throw.
```

## 修复关联

- 修复 change：`locale-invariant-gate-and-placeholder-rules`
- 落地系统路径：`packages/bizsim-pack/src/lib/gates/final.mjs`
- 回归测试：`tests/lib/gates/bilingual-gates.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`final.mjs` 统一以 Unicode `EVIDENCE_FILE` 校验含 CJK 字符的案件内文件，并通过 `unfencedText(parseDocument(text))` 避免把 fenced 代码块内容误判为正文 `TBD/TODO`。
