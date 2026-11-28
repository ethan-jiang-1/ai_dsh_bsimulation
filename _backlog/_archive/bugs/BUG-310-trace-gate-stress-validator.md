---
status: 已修
opened: 2026-11-28
severity: P1
fix: trace-gate-stress-validator
review: agent
reviewed: 2026-11-28
reviewer: subagent:50bf1ce7-1bb4-4602-bd50-db090b92f95f
review_note: Re-ran pnpm backlog:prove-red BUG-310-trace-gate-stress-validator: RED (not ok 1 - trace gate requires a validator child in a stress_test run) -> GREEN (tests/lib/evidence/trace.spec.mjs :: trace gate requires a validator child in a stress_test run); openspec:check PASS
---

# BUG-310: stress_test 的 trace 门禁漏检 validator 子会话，与 pev 门禁不对称

## 症状

对 `run_type: 'stress_test'` 的推演包执行 `bsim check <run> --gate trace` 时，即便 Lead 会话下没有任何 `agentPreset: 'validator'` 子会话，`checkTrace` 仍返回 `ok: true`；而同一推演包在 `advance --to reviewed` / `closed` 执行 `pev` 门禁（`openspec/specs/run-gates/spec.md` 第 67 行要求 `stress_test` 必过 `pev`）时，`checkPev`（`packages/bizsim-pack/src/lib/gates/pev.mjs`）会因缺少 `validator` 子会话报错 `no validator child session for this run`。两道门禁对同一 `stress_test` 角色拓扑给出矛盾裁决。

## 根因

`worker-topology`（D115）将全流程子角色切换为固定 subagent 工具时，`packages/bizsim-pack/src/lib/gates/trace.mjs`（`checkTrace`）与 `openspec/specs/run-gates/spec.md`（`The trace gate reports child session evidence`）将 `required` 角色集按三档阶梯硬编码：`quick_review` → `[analyst, critic]`，`stress_test` → `[analyst, critic, panelist]`，`decision_review` → `[analyst, critic, panelist, validator]`，遗漏了 `stress_test` 同样必须运行 PEV-A 车道且 PEV-A 的 `VALIDATE.md` 必须由独立 `validator` 子会话产出的不变量（`checkValidatorEvidence`）。相邻边界：`quick_review` 无 PEV 车道，必须继续只要求 `analyst` + `critic`；`decision_review` 保持 `[analyst, critic, panelist, validator]` 不变。若将 `trace.mjs` 的 `stress_test` 分支回退为不含 `'validator'`，新增回归测试必须立即报红。

## 复现

初始化一个 `stress_test` 推演包，绑定 Lead 会话并在 `$DSH_HOME/sessions` 下仅写入 `analyst`、`critic`、`panelist` 三个子会话（不写 `validator` 子会话），运行 `bsim check <run> --gate trace`（或 `runGate(runDir, 'trace')`）：修复前返回 `ok: true`，修复后返回 `ok: false` 并指明 `full run missing validator child`。

## 本该红的检查

`tests/lib/evidence/trace.spec.mjs` 此前仅用 `quick_review` 构造了正向子会话夹具（`writeQuickReviewChildren`），未覆盖 `stress_test` 与 `pev` 门禁角色集合的跨门禁对称性断言，导致 `stress_test` 漏掉 `validator` 未被单测捕获。

## 修复编组

- 编组: solo

## 修好判据

- 永久回归: tests/lib/evidence/trace.spec.mjs :: trace gate requires a validator child in a stress_test run
- 边界保持: `quick_review` 仍仅要求 `analyst` + `critic` 子会话；`decision_review` 仍要求四类子角色齐全。

## 红绿证据

- 先红: `node --test --test-name-pattern="trace gate requires a validator child in a stress_test run" tests/lib/evidence/trace.spec.mjs` -> AssertionError: missing validator child accepted as ok: true
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-310-trace-gate-stress-validator`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/trace.mjs
+++ b/packages/bizsim-pack/src/lib/gates/trace.mjs
@@ -111,9 +111,11 @@ export function checkTrace(runDir) {
   }
   for (const child of unavailable) errors.push(`child session ${child.id} unavailable: ${child.unavailable}`);
   const presets = new Set(childSessions.map((child) => child.agentPreset).filter(Boolean));
-  const required = state?.run_type === 'decision_review' || state?.run_type === 'stress_test'
+  const required = state?.run_type === 'decision_review'
     ? ['analyst', 'critic', 'panelist', 'validator']
-    : ['analyst', 'critic'];
+    : state?.run_type === 'stress_test'
+      ? ['analyst', 'critic', 'panelist']
+      : ['analyst', 'critic'];
   for (const preset of required) {
     if (!presets.has(preset)) errors.push(`full run missing ${preset} child`);
   }
```

## 修复关联

- 修复实现与规范：`packages/bizsim-pack/src/lib/gates/trace.mjs`、`openspec/specs/run-gates/spec.md`、`tests/lib/evidence/trace.spec.mjs`
- 关联 fix change：`trace-gate-stress-validator`；已核查同目录 `packages/bizsim-pack/src/lib/gates/pev.mjs` 与 `panel.mjs` 的 `stress_test` 分支均已对称。
