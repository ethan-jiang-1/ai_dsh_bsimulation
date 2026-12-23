---
status: 修就绪
opened: 2026-12-23
severity: P1
source: gate
fix: round7-harness-gates-and-runners
family: none
---

# BUG-1125: terms.ts retiredHits skips any line containing term-policy in any doc, including HTML comments

## 症状

Although only `docs/glossary.md` retirement register should carry `term-policy`, adding `<!-- term-policy -->` on any line in any live Markdown doc silently disables retired-term detection on that line.

## 根因

`checks/terms.ts` (`retiredHits`) exempts every line matching `term-policy` regardless of file path or comment context. Boundary: `docs/glossary.md` retirement register rows stay exempt.

## 复现

- `retiredHits("This plugin product uses data plane.")` → 2 hits
- `retiredHits("This plugin product uses data plane. <!-- term-policy -->")` → `[]`

## 本该红的检查

`terms.test.ts` 未测试非 glossary 文档中的 `<!-- term-policy -->` 绕过。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: `tests/checks/gates/terms.test.ts` :: `the retirement register line in docs/glossary.md is the one allowed spelling`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `checks/terms.ts` (`retiredHits`)
- 来源：Round 7 Hunter #5。
