---
status: 修就绪
opened: 2026-12-23
severity: P1
source: contract
fix: round7-cockpit-and-client-truth
family: none
---

# BUG-1113: Client UI truth defects: askOptions drops numeric recommended 0, null verdict renders danger tag, NaNs elapsed, empty basis.json skips fallback

## 症状

Four deterministic display-truth bugs: (1) `askOptions` returns `recommended: null` when `recommended: 0` and `options[0]` has only `protocol_option` (diverges from `askWithRecorded`); (2) `processDocument` renders red `bsim-tag--danger` `"—"` when `d.pev.verdict` is `null`; (3) `elapsedLabel` renders `"tool.elapsed NaNs"` when `time` is `NaN`; (4) `studio.ts` `readBasis` fails to fall back to `BASIS.md` when `basis.json` stores `value: ""` or `unit: ""`.

## 根因

`packages/bizsim-pack/src/client/contract/format.ts` (`askOptions`), `packages/bizsim-pack/src/client/process/process.tsx` (`processDocument`), `packages/bizsim-pack/src/client/expert/tool-views.tsx` (`elapsedLabel`), and `packages/bizsim-pack/src/cockpit/studio.ts` (`readBasis`) lack `protocol_option` fallback, null-verdict neutral styling, `Number.isFinite` guard, and empty-string fallback respectively. Boundary: non-zero recommendations, real verdicts, finite timestamps, and populated `basis.json` values stay unchanged.

## 复现

1. `askOptions({ options: [{ protocol_option: "approve" }, { protocol_option: "revise" }], recommended: 0 }, true).recommended` → `null`
2. `processDocument` with `pev: { lane: "a", iteration: "iter-1", verdict: null }` → `<span class="bsim-tag bsim-tag--danger">—</span>`
3. `BizSimToolCard` with `time: NaN, callTime: 1000` → `"tool.elapsed NaNs"`
4. `studio.ts` with `basis.json: { value: "", unit: "" }` & `BASIS.md: 50000 EUR` → `{ value: "", unit: "" }`, `numericBasis: {}`

## 本该红的检查

缺少针对 `0`/`null`/`NaN`/`""` 边界值的客户端渲染与 Studio 合并测试。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/contracts/cockpit-display-truth.spec.ts（待修时落测） :: `handles recommended 0, null verdict, NaN elapsed, and empty basis fallback`

## 红绿证据

- 待调查/修复后填写（`status: 调查中`；本轮按要求仅报 bug，暂不修代码）。

## 修复关联

- `packages/bizsim-pack/src/client/contract/format.ts` (`askOptions`)
- `packages/bizsim-pack/src/client/process/process.tsx` (`processDocument`)
- `packages/bizsim-pack/src/client/expert/tool-views.tsx` (`elapsedLabel`)
- `packages/bizsim-pack/src/cockpit/studio.ts` (`readBasis`)
- 来源：Round 7 Hunter #4。
