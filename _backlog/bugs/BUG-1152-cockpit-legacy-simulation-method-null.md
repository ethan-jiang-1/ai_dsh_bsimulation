---
status: 修就绪
opened: 2026-12-25
severity: P2
source: contract
fix: round8-cockpit-truth
family: cockpit-projection-truth
---

# BUG-1152: buildProjection.simulation is null for v7..v11 runs that resolve to what-if v1 elsewhere

## 症状

v9 state 没有 `simulation` 时，`simulationMethodOf(state)` 返回 `{method:"what-if",method_version:1}`，
`buildStudioDetail(...).method === "what-if"`，但 `buildProjection(...).simulation` 是
`{method:null, method_version:null}`。dossier provenance 行因此丢掉 legacy run 的 method。
契约：v7..v11 的 run 只读解析为 what-if v1，不改写 state。

```text
simulationMethodOf: {"method":"what-if","method_version":1}
projection.simulation: {"method":null,"method_version":null}
studio.method: what-if
```

## 根因

`packages/bizsim-pack/src/cockpit/projection-enrichment.ts` 直接读 `state.simulation?.method ?? null`，
而不是用带 legacy fallback 的 `simulationMethodOf(state)`。边界：v12 state 记录了 `simulation` 正常；
未知显式 method 被 readState 拒。

owner: `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/cockpit-client/08-legacy-simulation-method.ts
```

## 本该红的检查

projection-v9 测试只覆盖了带 `simulation` 的 state；没有 legacy state 的 simulation 断言。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit projection truth: read errors and malformed fields stay visible, legacy schema/method resolve via the domain owners, the process summary uses all verdicts, symlink errors stay portable, and tiny valid bounds stay inside their range.
- 同组: BUG-1145, BUG-1146, BUG-1147, BUG-1148, BUG-1149, BUG-1150, BUG-1151, BUG-1152, BUG-1199
- 类别: cockpit-projection-truth
- 第几轮: 4
- 升格: input-space-matrix
- 升格资产: tests/lib/cockpit/round8-cockpit-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— v9 无 simulation 的 projection.simulation 必须是 what-if v1。
- 保持绿色: v12 state 的显式 method 仍原样报告。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`
- 来源：Round 8 cockpit-client hunter。
