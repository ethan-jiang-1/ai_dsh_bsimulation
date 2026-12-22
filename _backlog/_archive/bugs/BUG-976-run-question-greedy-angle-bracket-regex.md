---
status: 已修
opened: 2026-12-23
severity: P1
source: contract
fix: round6-gates-protocol-and-cli-truth
family: round6-document-grammar
review: agent
reviewed: 2026-12-22
reviewer: subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
review_note: pnpm backlog:prove-red BUG-976-run-question-greedy-angle-bracket-regex: RED->GREEN; approved by subagent:6833f269-72ba-4398-94c0-8b8a27ac917b
---

# BUG-976: `run-question.ts` greedy `<.*>` regex falsely marks confirmed H0 questions as `(H0 pending)`

## 症状

已通过 H0 确认的真实决策问题（例如 `"<Alpha> vs <Beta>"`）被 `readQuestion(runDir)` 错误判定为 `"(H0 pending)"`，导致 `runGate(runDir, 'frame')` 误报 `RUN.md decision question is missing or pending H0 confirmation`。

## 根因

`packages/bizsim-pack/src/lib/run-question.ts` 中的 `/^(?:TBD in H0\.?|<.*>)$/i` 使用了贪婪匹配 `<.*>`，会跨越首个 `>` 一直匹配到行尾的 `>`，从而把任何以 `<...>` 开头且以 `<...>` 结尾的真实问题整体吞噬为占位符（与 `packages/bizsim-pack/src/lib/document.ts` 中 `BARE_PLACEHOLDER` 使用的 `<[^>]*>` 不一致）。

Boundary：真正的单个尖括号占位符（如 `"<question>"`、`"<> "`）以及 `TBD in H0`、`TBD`、`待定` 仍必须返回 `"(H0 pending)"`。

## 复现

使用已确认 H0 的 `quick_review` case 初始化问题为 `"<Alpha> vs <Beta>"`：

- `readQuestion(dir)` → 观察：`"(H0 pending)"`（预期：`"<Alpha> vs <Beta>"`）
- `runGate(dir, 'frame')` → 观察：`ok=false, errors=["RUN.md decision question is missing or pending H0 confirmation"]`（预期：`ok=true`）

## 本该红的检查

`BUG-952` 测试仅覆盖了裸占位符 `TBD`/`待定`/`TODO`/`placeholder` 和普通英文问句，未覆盖含多组尖括号的确认问题。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/lib/gates/round4-field-semantics.spec.ts` :: `readQuestion preserves confirmed questions containing multiple angle-bracket tokens`

## 红绿证据

fix commit: `b5975d68` (base `01bafe08`, change `round6-gates-protocol-and-cli-truth`)

- 先红: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "readQuestion preserves confirmed questions containing multiple angle-bracket tokens"` -> fail before `b5975d68` (verified by prove-red reverse patch)
- 后绿: `pnpm exec vitest run tests/lib/gates/round4-field-semantics.spec.ts -t "readQuestion preserves confirmed questions containing multiple angle-bracket tokens"` -> pass at `b5975d68`
- 变异: `pnpm backlog:prove-red BUG-976-run-question-greedy-angle-bracket-regex` (reverse patch embedded below)

```diff
diff --git b/packages/bizsim-pack/src/lib/run-question.ts a/packages/bizsim-pack/src/lib/run-question.ts
index 39954b82..0e11ab71 100644
--- b/packages/bizsim-pack/src/lib/run-question.ts
+++ a/packages/bizsim-pack/src/lib/run-question.ts
@@ -28,7 +28,7 @@ export function readQuestion(
   const body = sectionBody(files.read(file), 'Decision question')
   if (!body) return '(H0 pending)'
   const text = body.replace(/\s+/g, ' ').trim()
-  if (!text || /^(?:TBD in H0\.?|<[^>]*>)$/i.test(text) || isPlaceholderText(text)) return '(H0 pending)'
+  if (!text || /^(?:TBD in H0\.?|<.*>)$/i.test(text) || isPlaceholderText(text)) return '(H0 pending)'
   return text
 }
 
```

## 修复关联

- `packages/bizsim-pack/src/lib/run-question.ts` (`readQuestion`)
- `packages/bizsim-pack/src/lib/document.ts` (`BARE_PLACEHOLDER`)
