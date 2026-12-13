---
status: 已修
opened: 2026-12-13
severity: P0
fix: host-typed-tools-and-calc-hardening
family: host-typed-tool-and-calc-boundary
review: agent
reviewed: 2026-12-13
reviewer: subagent:4ecbdb3a-4f42-43ed-8d49-16316b5d35db
review_note: backlog:prove-red BUG-723-bizsim-calc-bypasses-pack-lock-and-closed-guards RED then GREEN
---

# BUG-723: bizsim_calc({ write: true }) bypasses assertAgentPack, withLock, and terminal-state guards (and CLI bsim calc also mutates closed cases)

## 症状

1. 当一个案件记录了不匹配的 `agent_pack`（或超出支持范围的 schema），CLI `bsim calc <runDir>` 会按规范失败退出（exit 2：`agent pack mismatch...`），但宿主 Typed Tool `bizsim_calc({ write: true })` 直接忽略 pack 校验并改写 `scenarios/timeseries.json` / `scenarios/model.json`（`isError: false`）。
2. 当一个案件已进入不可变终态或终结控制态（`phase === 'closed'`，或 `status` 为 `accepted_working_view` / `closed_unpublished` / `superseded` / `blocked`）时，无论是 `bizsim_calc({ write: true })` 还是 CLI `bsim calc <runDir>` 都会在未加锁 (`withLock`) 且未拒止终态的情况下直接覆盖重写 `scenarios/` 产物。

这违反：
- `openspec/specs/run/gates/spec.md` §"The pack gate fails a mismatched agent pack" 与 `openspec/specs/run/lifecycle/spec.md`（未 `accept-pack` 的 pack 不匹配及超出 schema 范围应拒绝写入）；
- `openspec/specs/run/protocol/spec.md` 与 `CHARTER.md` §2（写盘必须受运行锁串行保护，已关闭/已采纳/被替代案件不得静默改写）；
- `openspec/specs/platform/host-boundary/spec.md`（`write: true` 须满足与 CLI 一致的受控写回边界）。

## 根因

`trigger → mechanism → symptom`：
1. Trigger：针对 pack 版本/摘要漂移的旧案件、不支持 schema 版本的案件、并发写案件或已进入终态/阻塞态的案件，执行 `bizsim_calc({ write: true })` 或 `bsim calc`。
2. Mechanism：`packages/bizsim-pack/src/host/bizsim-service.ts` 中的 `runCaseCalc` 直接读取 `state.json` 后分派 `getNodeSimulationMethod(method).runCalc(runDir, { write })`，完全跳过了 `assertAgentPack(runDir)`、写入锁 `withLock(runDir, ...)` 以及终态/阻塞态拒止校验；与此同时，`packages/bizsim-pack/scripts/bsim/commands/calc.ts` 虽然调用了 `assertAgentPack(runDir)`，但同样未对写操作套用 `withLock` 且未拒绝 `closed`/`accepted_working_view`/`closed_unpublished`/`superseded`/`blocked` 状态，且底层的 `runWhatIfCalc` / `runCashflowCalc` 自身不持锁直接 `writeAtomic`。
3. Boundary：只读预览 `bizsim_calc({ write: false })` 与单一公式试算 `formula_ref` 不应在无锁竞争或只读查看场景下破坏既有只读性（`what-if` / `multi-period-cashflow` 只读预览和 `accept-pack` 后处于可编辑阶段 `framed|basis|simulated|reviewed|candidates|validated` 的案件写回须保持正常）；遵守 `R-019`（`withLock` 串行化写入、绝不由 hook 越权写 `state.json`）和 `R-028`（严禁静默绕过 `accept-pack`）。
4. Falsifier：若在 `calc`（`bsim calc` 与 `runCaseCalc({ write: true })`）统一执行 `assertAgentPack(runDir)`、拒绝终态/控制态写回并用 `withLock(runDir, ...)` 包裹写分支，则 pack 不匹配或 `closed`/`accepted_working_view`/`superseded` 案件的 `write: true` 调用均应显式报错且零文件改写。

## 复现

使用打包产物 `packages/bizsim-pack/lib/index.js` + `packages/bizsim-pack/scripts/bsim/cli.mjs`：
1. 用 `bsim init --method multi-period-cashflow` 创建案件，写入 `basis/basis.json` 和 `scenarios/timeseries.json`，绑定 `agent` 到 `runDir`；
2. 将 `state.json` 置为 `agent_pack: { name: 'dsh-bizsim-pack', version: '0.0.1', digest: '0000...0000' }`、`phase: 'closed'`、`status: 'accepted_working_view'`，先后运行 `bsim calc` 与 `bizsim_calc({ write: true })`；
3. 再将 `agent_pack` 恢复为当前 pack（保持 `phase: 'closed'`, `status: 'accepted_working_view'`），重设未计算的 `scenarios/timeseries.json` 并运行 `bsim calc`。

实测观测输出（2026-12-13 验证通过）：
```text
[PROBE 3a/3b - pack mismatch + closed] {
  cliStatus: 2,
  cliErr: "bsim: agent pack mismatch: case dsh-bizsim-pack@0.0.1 (000000000000), current dsh-bizsim-pack@0.6.3 (...); run bsim accept-pack <case> to continue under this pack, or install the case's pack",
  toolWriteIsError: false,
  toolMutatedPackMismatchedClosedCase: true
}
[PROBE 3c - CLI bsim calc on CLOSED case] { cliStatus: 0, mutatedClosedCase: true }
```

## 本该红的检查

`tests/lib/host/host-typed-tools.spec.ts` 与 `tests/lib/method/multi-period-cashflow.spec.ts` 仅在活动阶段（非 `closed`）且 `agent_pack` 匹配当前包时测试 `bizsim_calc({ write: true })` 与 `bsim calc`，未覆盖 pack 漂移、终态不可变与 `withLock` 竞争回归。

## 修复编组

- 编组: cluster
- 共同契约: see BUG-721
- 同组: BUG-721
- 不并组: BUG-724/725/727/728/729/730/731 (belong to multi-period-cashflow-contract-hardening)

## 修好判据

- 永久回归: tests/lib/host/host-typed-tools.spec.ts :: bizsim_calc write mode and bsim calc fail closed on pack mismatch and terminal closed/superseded cases under lock
- 边界要求：`bizsim_calc({ write: false })` 与 `formula_ref` 只读预览不需强写锁或阻塞正常只读查看（除非按明确契约限制）；活动阶段且 pack 一致的 `bsim calc` 与 `bizsim_calc({ write: true })` 正常通过。

## 红绿证据

- 先红: `pnpm exec vitest run --config vitest.config.ts --project node -t "bizsim_calc write mode and bsim calc fail closed on pack mismatch and terminal closed/superseded cases under lock" tests/lib/host/host-typed-tools.spec.ts` -> failed: `AssertionError: write=true must reject mismatched agent_pack: expected false to equal true`
- 后绿: 同一命令 -> pass (plus 7-file host/method/surface specs 61/61 pass)
- 变异: `pnpm backlog:prove-red BUG-723-bizsim-calc-bypasses-pack-lock-and-closed-guards`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/methods/run-calc.ts
+++ b/packages/bizsim-pack/src/lib/methods/run-calc.ts
@@ -35,13 +35,7 @@ export function runCaseCalculation(
     const { method } = simulationMethodOf(state)
     return getNodeSimulationMethod(method).runCalc(runDir, { write: false })
   }
-  return withLock(runDir, () => {
-    assertAgentPack(runDir)
-    const state = readState(runDir)
-    if (state.phase === 'closed' || CALC_WRITE_BLOCKED_STATUSES.has(state.status)) {
-      throw new Error(`cannot write scenario calculation: case is ${state.phase} (${state.status})`)
-    }
-    const { method } = simulationMethodOf(state)
-    return getNodeSimulationMethod(method).runCalc(runDir, { write: true })
-  })
+  const state = readState(runDir)
+  const { method } = simulationMethodOf(state)
+  return getNodeSimulationMethod(method).runCalc(runDir, { write: true })
 }
```

## 修复关联

- `packages/bizsim-pack/src/lib/methods/run-calc.ts`

- `packages/bizsim-pack/src/host/bizsim-service.ts`
- `packages/bizsim-pack/scripts/bsim/commands/calc.ts`
- `packages/bizsim-pack/src/lib/methods/what-if.ts`
- `packages/bizsim-pack/src/lib/methods/multi-period-cashflow.ts`
- `tests/lib/host/host-typed-tools.spec.ts`
- `openspec/specs/run/gates/spec.md`
- `openspec/specs/platform/host-boundary/spec.md`
