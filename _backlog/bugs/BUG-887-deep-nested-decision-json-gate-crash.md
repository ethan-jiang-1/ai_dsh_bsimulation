---
status: 调查中
opened: 2026-12-21
severity: P2
source: contract
fix: none
family: none
---

# BUG-887: deeply nested DECISION.json makes brief and final gate crash with a stack overflow

## 症状

在合法 reviewed case 的 assessment/DECISION.json 里加一个 20,000 层嵌套的额外字段后：

```text
runGate('all') crashed rows: ["brief: gate crashed: Maximum call stack size exceeded",
                              "final: gate crashed: Maximum call stack size exceeded"]
```

违反 gates spec「SHALL NOT surface … a `gate crashed:` prefix」。

## 根因

`brief-core.ts` 的 `checkScalarLines` / `validatePlaceholders` 递归遍历 JSON；`withoutBriefDigest` 在 final 的 `briefDigest` 路径里同样递归。`RangeError: Maximum call stack size exceeded` 不是 GrammarError/ArtifactReadError，`checkBrief`/`checkFinal` 的 catch 不接，`evaluateGate` 落到 `gate crashed:`。hostile-artifact 矩阵没有深嵌套形状。

## 复现

`pnpm exec tsx runtime/round2-hunt/gate-totality/poc.ts`（F5 段）

## 本该红的检查

JSON fuzz/矩阵只覆盖 wrong types/null，没有深嵌套（stack overflow）形状，也没有「任何 gate 结果不含 gate crashed」的断言。

## 修复编组

- 编组: solo
- 不并组: BUG-866..869: 同 gate totality 家族；此卡是递归深度边界

## 修好判据

- 永久回归: tests/lib/gates/hostile-artifact-matrix.spec.ts :: `a deeply nested DECISION.json is contained gate data`
- 必须保持：正常 DECISION.json 的 brief/final 判定。

## 红绿证据

未修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/brief-core.ts`（`checkScalarLines` / `validatePlaceholders` / `withoutBriefDigest`）
- `packages/bizsim-pack/src/lib/gates/brief.ts` / `final.ts`（catch 分类）
- 契约：`openspec/specs/run/gates/spec.md`
