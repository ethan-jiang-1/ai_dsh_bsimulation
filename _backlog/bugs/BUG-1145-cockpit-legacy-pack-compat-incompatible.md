---
status: 修就绪
opened: 2026-12-25
severity: P1
source: contract
fix: round8-cockpit-truth
family: state-precondition-omitted
---

# BUG-1145: Legacy run without run_schema_version projects pack_compat incompatible and disables actions

## 症状

`validateState` 接受、gates 当作 legacy 的 run（`state.json` 与 `RUN_RECORD.md` 都没有 `run_schema_version`）
投影出 `legacy: true` 但 `pack_compat.status: 'incompatible'`，多出一个 `pack_compat` blocker，
`deriveCaseSituation` 返回 `fault: 'pack_drift', canAct: false`。期望：受支持的无版本 legacy run 不算
“与当前 pack 不兼容”，不应有 incompatible blocker。

```text
legacy: true
pack_compat: {"status":"incompatible","recordedVersion":"0.7.3","installedVersion":"0.7.3",...}
blockers: [{"kind":"pack_compat","code":"incompatible",...}]
situation: {"fault":"pack_drift","canAct":false}
```

## 根因

`packages/bizsim-pack/src/cockpit/projection-enrichment.ts` 的 `collectPackCompat` 用
`stateSchemaVersion(state)`；缺版本时它返回 0，`isSupportedSchemaVersion(0)` 为 false，于是
`incompatible` 分支先于 `unpinned -> legacy` 分支命中。gates 侧已由 BUG-1089 改用
`effectiveStateSchemaVersion` / `readVersionedGateState`，projection 的这条路径没改。
边界：显式不支持版本（如 1）与 v12 run 的映射不变；有 record 行但无 state 字段的 run 仍被 gates 拒。

owner: `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`（`collectPackCompat`）。

## 复现

```sh
cd "$(git rev-parse --show-toplevel)"
pnpm exec tsx runtime/bughunt/cockpit-client/01-legacy-pack-compat.ts
# actual: legacy: true ; pack_compat: {"status":"incompatible"...} ; situation fault pack_drift canAct false
```

## 本该红的检查

BUG-1089 只修 gates；cockpit 的 `collectPackCompat` 没被覆盖（round1 只断言 `buildProjection(legacy).legacy === true`）。

## 修复编组

- 编组: cluster
- 共同契约: Cockpit projection truth: read errors and malformed fields stay visible, legacy schema/method resolve via the domain owners, the process summary uses all verdicts, symlink errors stay portable, and tiny valid bounds stay inside their range.
- 同组: BUG-1145, BUG-1146, BUG-1147, BUG-1148, BUG-1149, BUG-1150, BUG-1151, BUG-1152, BUG-1199
- 类别: state-precondition-omitted
- 第几轮: 3
- 升格: input-space-matrix
- 升格资产: tests/lib/cockpit/round8-cockpit-truth.spec.ts

## 修好判据

- 永久回归: 待修复时补 —— 无版本 legacy run 的 `pack_compat.status` 不得为 incompatible。
- 保持绿色: 显式不支持版本仍 incompatible；v12 run 正常。

## 红绿证据

未落修（调查中）。

## 修复关联

- `packages/bizsim-pack/src/cockpit/projection-enrichment.ts`（`collectPackCompat`）
- 来源：Round 8 cockpit-client hunter（BUG-1089 的 residual owner）。
