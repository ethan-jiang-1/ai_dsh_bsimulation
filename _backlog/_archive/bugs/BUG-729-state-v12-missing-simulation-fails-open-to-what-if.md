---
status: 已修
opened: 2026-12-13
severity: P1
fix: multi-period-cashflow-contract-hardening
family: multi-period-cashflow-contract-hardening
review: agent
reviewed: 2026-12-13
reviewer: subagent:5aaae149-0335-4cf3-b85c-6abdeb5fa60c
review_note: backlog:prove-red BUG-729-state-v12-missing-simulation-fails-open-to-what-if RED then GREEN
---

# BUG-729: validateState fails open when v12 state.json omits simulation, silently downgrading multi-period-cashflow cases to what-if

## 症状

当一个 `run_schema_version: 12` 案件的 `state.json` 缺少或被误删 `simulation` 字段时：
1. `validateState` 判定该损坏的 `state.json` 合法，致使 `bsim status` 正常退出（exit `0`）；
2. `simulationMethodOf` 与宿主 `bizsim_state` 直接将其静默降级为 `{ method: 'what-if', method_version: 1 }`；
3. 若该案件原本是 `multi-period-cashflow` 案件，`bsim check --gate structure` 与 `--gate scenario` 不会报告 `state.json` 缺少 `simulation`，而是误报 `missing scenarios/model.json`、`missing ## Driver Tree table`；若是 `what-if` v12 案件丢失 `simulation`，`structure` 门禁直接全绿放过。

这违反 `openspec/specs/run/gates/spec.md` §"Simulation methods register isomorphically and declare case method in v12 state"（"New v12 cases SHALL record `simulation: { method, method_version }` while `v7..v11` runs resolve read-only to `what-if` v1"）与 `CHARTER.md` §3。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：`v12` 案件的 `state.json` 因手工编辑、不完整脚本或损坏丢失了 `simulation` 键（而保留 `run_schema_version: 12`）。
2. Mechanism：`packages/bizsim-pack/src/lib/state.ts` 中的 `validateLanguageAndSimulation` 只在 `'simulation' in state && state.simulation !== undefined` 时才调用 `assertSimulationMethod`，并未像 `run_schema_version >= 10` 强制要求 `agent_pack` 那样，对 `run_schema_version >= 12` 强制要求必须存在合法 `simulation` 字段；而 `simulationMethodOf` 又对所有 `state.simulation === undefined` 一视同仁回退为 `'what-if'`。
3. Boundary：`v7..v11` 历史遗留案件（`run_schema_version < 12` 或省略版本号）在缺失 `simulation` 时仍必须通过只读回退解析为 `'what-if' v1`，绝不触发自动改写 `state.json`（遵守 `R-028`）。
4. Falsifier：若 `validateLanguageAndSimulation` 对 `run_schema_version >= 12` 强制要求 `'simulation' in state && isRecord(state.simulation)` 并通过 `assertSimulationMethod` 校验，则缺失 `simulation` 的 v12 `state.json` 会在 `readState`/`bsim status`/`bsim check` 中显式 fail closed 报 `state:` 错误，同时 `v7..v11` 兼容性保持不变。

## 复现

使用打包 CLI `packages/bizsim-pack/scripts/bsim/cli.mjs` 与 `bizsim_state`：
1. 创建并推进一个 `multi-period-cashflow`（`run_schema_version: 12`）案件至 `simulated` 阶段；
2. 从 `state.json` 中删除 `simulation` 字段；
3. 运行 `bsim status <runDir>`、`bsim check <runDir> --gate structure`、`bsim check <runDir> --gate scenario` 与宿主工具 `bizsim_state`。

实测观测输出（2026-12-13 验证）：
```text
[PROBE 9 - v12 missing simulation] {
  bsimStatusExit: 0,
  bsimStatusHasSimulationKey: false,
  bizsimStateMethod: 'what-if'
}
[PROBE 9 - v12 simulated multi-period-cashflow missing simulation] {
  structureStatus: 1,
  structureOut: 'FAIL structure\n' +
    '  - missing scenarios/model.json\n' + ...
  scenarioStatus: 1,
  scenarioOut: [
    'FAIL scenario',
    '  - missing ## Driver Tree table',
    '  - missing ## Derived Metrics table'
  ]
}
```
期望输出：`state.json` 校验立即以 v12 缺失 `simulation` 为由失败，不降级成 `what-if` 并吐出误导性缺失 `model.json` 诊断。

## 本该红的检查

既有 state v12 测试只测了 `v7..v11` 缺失 `simulation` 的只读兼容性与写错对象/未知方法名时的报错，未测 `run_schema_version >= 12` 缺失 `simulation` 键的负例。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-724
- 同组: BUG-724
- 不并组: BUG-721/722/723/726 (already fixed in Change 1: host-typed-tools-and-calc-hardening)

## 修好判据

- 永久回归: tests/lib/method/multi-period-cashflow.spec.ts :: validateState rejects v12 state.json missing simulation while keeping v7..v11 fallback read-only
- 边界要求：`v7..v11`（含无 `simulation` 键的历史快照）在 `readState`、`bsim calc` 与 `bsim check` 中保持兼容，不写 `state.json`。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts -t "validateState rejects v12 state.json missing simulation while keeping v7..v11 fallback read-only" tests/lib/method/multi-period-cashflow.spec.ts` -> failed: `Missing expected exception (/simulation/)`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-729-state-v12-missing-simulation-fails-open-to-what-if`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/state.ts
+++ b/packages/bizsim-pack/src/lib/state.ts
@@ -263,10 +263,6 @@
   if ('language' in state && (typeof state.language !== 'string' || !(LANGUAGES as readonly string[]).includes(state.language))) {
     throw new Error(`invalid language: ${asText(state.language)}; expected ${LANGUAGES.join('|')}`)
   }
-  const requiresSimulation = typeof state.run_schema_version === 'number' && state.run_schema_version >= 12
-  if (requiresSimulation && (state.simulation === undefined || state.simulation === null)) {
-    throw new Error(`simulation is required for run_schema_version ${asText(state.run_schema_version)}`)
-  }
   if ('simulation' in state && state.simulation !== undefined) {
     assertSimulationMethod(state.simulation)
   }
```

## 修复关联

- `packages/bizsim-pack/src/lib/state.ts`
- `packages/bizsim-pack/src/lib/gates/scenario.ts`
- `tests/lib/method/multi-period-cashflow.spec.ts`
- `openspec/specs/run/gates/spec.md`
- `openspec/rejected/run.md`
