---
status: 修就绪
opened: 2026-12-25
severity: P1
source: gate
fix: round8-state-gates-truth
family: state-precondition-omitted
---

# BUG-1178: BUG-1089 residual: checkAssessment / checkPev take their legacy branch when state.run_schema_version is deleted

## 症状

删掉 `state.run_schema_version`（`RUN_RECORD.md` 仍声明 12）：`runSchemaVersion()` 返回 12，但这两个
gate 读 `stateSchemaVersion(state)`（0）走 legacy 分支——claim 为 `TBD` 的 assessment 行通过
`checkAssessment`，stale `source_basis_digest` 的 PEV-A `VALIDATE.md` 通过 `checkPev`。
BUG-1089 修过的 `sources/authorize/review/brief/frame` 现在会失败。

```text
checkAssessment with TBD, v12: false [ 'D-001 claim is a placeholder' ]
checkAssessment with TBD, run_schema_version deleted: true []
checkPev with stale digest, v12: false
checkPev with stale digest, run_schema_version deleted: true []
```

## 根因

`gates/assessment.ts` 与 `gates/pev.ts` 仍调 `stateSchemaVersion(state)`（`gates/final.ts` 同），
而不是 `effectiveStateSchemaVersion(runDir, state)`。BUG-1089 的回归只断言
`readVersionedGateState` + `checkFrame`，没覆盖这些 gate。

owner: `packages/bizsim-pack/src/lib/gates/assessment.ts`、`.../gates/pev.ts`（以及 final.ts）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
export TMPDIR="$PWD/runtime/bughunt/state-gates-cli/tmp"
pnpm exec tsx runtime/bughunt/state-gates-cli/f2-schema-version-residual.ts
```

## 本该红的检查

BUG-1089 回归只覆盖 checkFrame / readVersionedGateState。

## 修复编组

- 编组: cluster
- 共同契约: State, decision ledger and gate truth: append boundaries are line-safe, gates read the effective schema and header-named columns, only confirmed decisions count, the spec panel field name is accepted, --json failures stay structured, and optional state fields are validated.
- 同组: BUG-1177, BUG-1178, BUG-1179, BUG-1180, BUG-1181, BUG-1182, BUG-1183, BUG-1184
- 类别: state-precondition-omitted
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/gates/round8-state-gates-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— 删 state.run_schema_version 后 assessment/pev 必须仍按 v12 校验。
- 保持绿色: 显式 v12 的校验不变。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/lib/gates/assessment.ts`
- `packages/bizsim-pack/src/lib/gates/pev.ts`
- 来源：Round 8 state-gates-cli hunter（BUG-1089 的 residual owner）。
