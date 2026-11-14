# Tasks

## 1. The grammar

- [x] 1.1 Write `docs/design/85-artifact-grammar.md`: rules `G1`–`G20` over the
      document model, sections, tables, key lines, path identity, and writes,
      each with its incident and the layer that executes it.
- [x] 1.2 Map the 14 structure/format requirements to a rule or to case law, and
      state the review question that keeps the map honest.
- [x] 1.3 Write the delta: one added requirement for the grammar contract, and
      the fenced-text requirement modified to cover tables and key lines.
- [x] 1.4 Point the design index at the new page if the index enumerates design
      docs.

## 2. Sighting

- [x] 2.1 Real entry: `pnpm openspec:check` with the delta merged; the printed
      validation covers `run-gates` and the new requirement is in the spec.
- [x] 2.2 Falsifier: delete `G9` and the table scenario; a review can name the
      rule the fenced-table mutant needs. Restore.

## 3. Verification

- [x] 3.1 `pnpm openspec:check`
- [x] 3.2 `pnpm test`
- [x] 3.3 `pnpm verify:fast`

## Delivery Record

- 外部行为: the artifact grammar is stated once, with rule ids `G1`–`G20`; the
  fenced-text requirement now covers sections, tables, and key lines in every
  gate; every one of the 14 structure/format requirements is mapped to a rule or
  labelled as case law with a reason.
- 影响面: `openspec/specs/run-gates/spec.md` (delta, merged at archive),
  `docs/design/85-artifact-grammar.md`, `docs/00-index.md`.
- 验收面: L0
- 证据等级: accepted-contract consistency
- 实际跑了什么: `pnpm openspec:check` with the delta (validates the added and
  modified requirements); `pnpm test` (1207 pass, 0 fail); `pnpm verify:fast`
  (15 gates PASS).
- 证据坐标: `docs/design/85-artifact-grammar.md` §2–§7 (rules) and §9 (the
  14-requirement map); the merged requirement in `openspec/specs/run-gates/spec.md`;
  the red that motivates it is the 2026-11-14 kill-rate audit (M2 fenced table and
  M3 header case survive today).
- 先红检查: no executable falsifier in this change — it is the norm, not the
  parser; the audit's two surviving mutants are the red, and `grammar-corpus`
  turns each rule into a failing document.
- 未执行的检查: none for this change's face. The pack gates were not run —
  `verify:fast` skips them and this change touches no pack file.

## Deviation Register

- none: the norm only; the parser lands in `document-ast`, the samples in
  `grammar-corpus`.
