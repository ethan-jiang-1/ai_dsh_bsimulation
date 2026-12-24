---
status: 调查中
opened: 2026-12-25
severity: P1
source: contract
fix: none
family: none
---

# BUG-1146: buildProjection silently folds non-array basis.items/sources.sources/research.urls into empty with errors []

## 症状

`basis/basis.json = {"items":"CORRUPT_STRING"}`（或 `basis/sources.json = {"sources":"CORRUPT_STRING"}`、
`research/plan.json = {"urls":"CORRUPT_STRING","status":"approved"}`）时，`buildProjection` 返回
`errors: []`、`readErrors: []`、`reliability.evidence.state: 'unknown'`、`provenance.sources: []`、
`research.urlCount: 0`——畸形 artifact 与健康空 artifact 不可区分。

```text
basis/basis.json errors: [] readErrors: [] evidence: unknown sources: [] research: {"status":"absent","urlCount":0}
basis/sources.json errors: [] readErrors: [] evidence: unknown sources: [] research: {"status":"absent","urlCount":0}
research/plan.json errors: [] readErrors: [] evidence: unknown sources: [] research: {"status":"approved","urlCount":0}
```

## 根因

- `cockpit/projection.ts` `sourceIds`：`Array.isArray(res.value.sources) ? res.value.sources : []` 无 error；
- `projection.ts` `basisStats` 调 `basisCounts(res.value.items)`，非数组返回 null 且不 note；
- `cockpit/projection-enrichment.ts` `collectResearchState`：`Array.isArray(res.value.urls) ? … : []`。
边界：合法空数组仍健康；`{bad` 这类 JSON 解析失败已被正确 note。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/cockpit-client/02-projection-malformed-shapes.ts
```

## 本该红的检查

Round 7 只断言 `buildStudioDetail` 的非数组 `basis.items`/`sources.sources` 与 `readCases` 的坏 JSON；
没有 `buildProjection` 对 object-field shape 的断言。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: 待修复时补 —— 上述三种非数组形状必须在 projection 的 errors/readErrors 里可见。
- 保持绿色: 合法空数组仍健康。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection.ts`
- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`
- 来源：Round 8 cockpit-client hunter（BUG-1108/1110/1111 的 residual owner）。
