---
status: 已修
opened: 2026-12-03
severity: P2
fix: locale-invariant-gate-and-placeholder-rules
review: agent
reviewed: 2026-12-02
reviewer: subagent:d78f1fb4-00f0-443b-af7d-8d43323835f7
review_note: independent review PASS on 01a1e4b2; backlog:prove-red BUG-418-sources-gate-rejects-cjk-delimiters-and-backticks RED then GREEN
---

# BUG-418: sources gate splits source_ref only on ASCII punctuation, failing Chinese 、/，/； and backtick-wrapped SRC-* that basis gate accepts

> 严重度暂以 `P2` 占位，待人工分诊定级。来源：探索第二轮 C7（`runtime/explore/c7-r2-2026-12-02/`）。

## 症状

同一份含合法 `SRC-1`、`SRC-2` 的案件，仅变换 `B-1.source_ref` 分隔符或反引号：
- `SRC-1, SRC-2` → `basis` PASS、`sources` **PASS (0)**
- `SRC-1、SRC-2`（中文顿号）→ `basis` PASS、`sources` **FAIL (1)**（`is not a SRC-* id`）
- `SRC-1，SRC-2`（全角逗号）→ `basis` PASS、`sources` **FAIL (1)**
- `SRC-1；SRC-2`（全角分号）→ `basis` PASS、`sources` **FAIL (1)**
- `` `SRC-1` ``（反引号，`basis.mjs:131` 明确剥离反引号）→ `basis` PASS、`sources` **FAIL (1)**

预期行为出处：`openspec/specs/artifacts/basis/spec.md`（Basis rows resolve source ids）；默认语言 `zh` 下中文顿号/全角标点与 `basis` 门禁允许的反引号不应翻转门禁结论。

## 根因

- **trigger**：`basis/BASIS.md` 或 `basis/basis.json` 的 `source_ref` 使用中文顿号/全角逗号/全角分号（`SRC-1、SRC-2`、`SRC-1，SRC-2`、`SRC-1；SRC-2`）或反引号包裹（`` `SRC-1` ``）。
- **mechanism**：`packages/bizsim-pack/src/lib/gates/sources.mjs::tokens` 仅按 ASCII `/[,;\s]+/` 分隔且不剥离反引号，而同契约的 `gates/basis.mjs` 已剥离反引号。
- **symptom**：`basis` 门禁 PASS 的合法 `source_ref` 被 `sources` 门禁误报 `is not a SRC-* id`。
- **boundary**：非法 token（如 `nope`）或未在 `basis/sources.json` 注册的 `SRC-9` 必须继续 FAIL。

## 复现

```sh
node --test --test-name-pattern="sources gate resolves SRC refs across CJK delimiters and backticks identically to basis gate" tests/lib/gates/bilingual-gates.spec.mjs
```

## 本该红的检查

- `sources` 门禁缺少中文分隔符（`、` `，` `；`）与反引号包裹 `SRC-*` 的蜕变测试。

## 修复编组

- 编组: cluster
- 共同契约: 门禁的语言、标点与占位符判定必须双语等价且严格区分占位符与正常业务正文（Family F4）
- 同组: BUG-341, BUG-342, BUG-417, BUG-418, BUG-419, BUG-420, BUG-424
- 不并组: BUG-343/BUG-421/BUG-422（数值计算与 scenario 模型契约）；BUG-415/BUG-416/BUG-423（brief/pack/structure 渲染与多候选结构契约）

## 修好判据

- 永久回归: tests/lib/gates/bilingual-gates.spec.mjs :: sources gate resolves SRC refs across CJK delimiters and backticks identically to basis gate

## 红绿证据

- 先红: `node --test --test-name-pattern="sources gate resolves SRC refs across CJK delimiters and backticks identically to basis gate" tests/lib/gates/bilingual-gates.spec.mjs` -> FAIL (`B-001 source_ref "SRC-1、SRC-2" is not a SRC-* id`)
- 后绿: 同一命令 -> pass (1/1); 11 套门禁套件 173/173 pass
- 变异: `pnpm backlog:prove-red BUG-418-sources-gate-rejects-cjk-delimiters-and-backticks`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/sources.mjs
+++ b/packages/bizsim-pack/src/lib/gates/sources.mjs
@@ -13,8 +13,7 @@ const COVERAGE_ROUTES = /^(human_now|hard_stop|research_batch|revisit:)/i;
 
 function tokens(value) {
   return String(value ?? '')
-    .replace(/`/g, '')
-    .split(/[,;、，；\s]+/)
+    .split(/[,;\s]+/)
     .map((token) => token.trim())
     .filter(Boolean);
 }
```

## 修复关联

- 修复 change：`locale-invariant-gate-and-placeholder-rules`
- 落地系统路径：`packages/bizsim-pack/src/lib/gates/sources.mjs`
- 回归测试：`tests/lib/gates/bilingual-gates.spec.mjs`
- 删掉了哪份事实副本或调用者义务：`sources.mjs::tokens` 统一剥离反引号并支持中文顿号/全角标点分隔，与 `basis.mjs` 保持一致。
