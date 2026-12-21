---
status: 修就绪
opened: 2026-12-21
severity: P2
source: contract
fix: 2026-12-21-round3-untrusted-parser-bounds
family: round3-untrusted-parser-bounds
---

# BUG-937: DOCX mc:AlternateContent joins every mc:Choice (duplicated text)

## 症状

openspec/specs/run/lifecycle/spec.md:102 — DOCX/PPTX/PDF convert "cleanly without XML comments, raw XML leakage, deleted text, duplicated fallback frames, or hidden slides".

A valid `mc:AlternateContent` with two `mc:Choice` branches emits both branches' text (`ChoiceA\n\nChoiceB\n`). OOXML says a consumer processes the first Choice whose namespaces it understands and falls back only when none is understood. Observed duplicated text.

## 根因

`unwrapAlternateContent` (ingest-ooxml.ts:145-147) concatenates `choices.join('')` and recurses, so every Choice is included. Round-1 tests only cover one Choice + Fallback (correctly not duplicated).

## 复现

`node --import tsx runtime/round3-hunt/parser-bounds/poc-10-docx-multi-choice-dup.ts`

## 本该红的检查

No test with two mc:Choice branches.

## 修复编组

- 编组: cluster
- 共同契约: 每个 untrusted 文档/会话解码器都 bounded、对输入类线性、对 well-formed 输入无损，预算失败 fail closed。
- 同组: BUG-928-pdf-overlap-bfrange-quadratic
- 不并组: Round 3 其他 3 个 cluster（不同 owner 与契约）
- 落地顺序: 1/1

## 修好判据

- 永久回归: tests/lib/run/round2-parser-budgets.e2e.ts :: DOCX AlternateContent emits only the first understood Choice
- 必须保持：The existing one-Choice + Fallback behaviour stays.

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/ingest-ooxml.ts`
- 本轮来源：Round 3 Round 1（contract 定向探索）；PoC 与日志在 `runtime/round3-hunt/`（gitignored）。

