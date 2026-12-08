---
status: 已修
opened: 2026-12-05
severity: P0
fix: fix-run-protocol-and-gate-enforcement
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:580c1447-ce9e-4cde-a1c7-5d504f7cf053
review_note: backlog:prove-red RED->GREEN passed; subagent review PASS (commit beb244a4)
---

# BUG-528: bsim advance bypasses phase gates and HITL checkpoints when state.run_schema_version is omitted

## 症状

当一个 v11 案件的 `state.json` 缺少 `run_schema_version` 字段时，尽管 `RUN_RECORD.md` 仍声明 `run_schema_version: 11`（且 `bsim check --gate record` 正确失败），`bsim advance` 却把案件降级当作 `0`（legacy）版本处理：跳过 `frame` 门禁直接推进到 `framed`（无 `GOAL.md`）、跳过 `sources` 与 `basis_authorize` HITL 直接推进到 `simulated`、甚至在 `quick_review` 无 `review_route` 时直接推进到 `candidates`。

## 根因

`check.mjs`（`runSchemaVersion`）在 `state.run_schema_version` 缺失时会从 `RUN_RECORD.md` 回读 `declaredRecordVersion(runDir)` 防止降级绕过；但 `scripts/bsim/commands/lifecycle.mjs` 中的 `advance` 直接把 `state.run_schema_version ?? 0` 传给 `phaseGates` 与 `reviewRouteProblem`，且 `compat.mjs`（`assertAgentPack`）对非整数版本按 legacy 放行，使删除单个 JSON 字段即可全局绕过现代门禁与 HITL 审批。

- Boundary：真正的历史 legacy 案件（`RUN_RECORD.md` 与 `state.json` 均无高版本声明）仍按兼容矩阵运行。
- Falsification：若 `RUN_RECORD.md` 声明 v11 而 `state.json` 缺失 `run_schema_version` 时 `bsim advance` 按 record 门禁拒绝推进，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path"; import { execFileSync } from "node:child_process";
const root = "/tmp/bug528-repro"; fs.rmSync(root, { recursive: true, force: true }); fs.mkdirSync(root, { recursive: true });
const bp = path.join(root, "bp.md"); fs.writeFileSync(bp, "# BP\nRevenue 100 EUR.\n");
const cli = path.resolve("packages/bizsim-pack/scripts/bsim/cli.mjs");
const run = (args) => execFileSync("node", [cli, ...args], { encoding: "utf8" });
run(["init", "--workspace", root, "--slug", "demo", "--bp", bp, "--type", "decision_review", "--language", "en", "--question", "Launch?"]);
const runDir = path.join(root, "runs/case-demo");
run(["decide", runDir, "--type", "frame_run", "--option", "confirm"]);
const statePath = path.join(runDir, "state.json");
const st = JSON.parse(fs.readFileSync(statePath, "utf8"));
delete st.run_schema_version;
fs.writeFileSync(statePath, JSON.stringify(st, null, 2));
const out = JSON.parse(run(["advance", runDir, "--to", "framed"]));
console.log("advanced phase without GOAL.md:", out.phase);
fs.rmSync(root, { recursive: true, force: true });
'
```

实测输出：`advanced phase without GOAL.md: framed`。

## 本该红的检查

`tests/lib/case/compat.e2e.mjs` 仅在 `bsim check --gate record` 中测试了 `state.json` 丢失 `run_schema_version` 时的降级防御，未测试 `bsim advance` 入口本身（`state.run_schema_version ?? 0`）的降级绕过。

## 修复编组

- 编组: cluster (fix-run-protocol-and-gate-enforcement)
- 共同契约: `bsim` 运行协议与门禁执行层（`lifecycle.mjs`, `agent-pack.mjs`, `check.mjs`, `gates/pev.mjs`, `gates/final.mjs`, `ledger.mjs`, `decisions.mjs`）必须按声明契约严格失败闭合，消除门禁绕过与状态死锁。
- 同组: BUG-528-advance-schema-downgrade-bypass, BUG-522-pev-tamper-shell-bypass-ln-and-node-flags, BUG-530-ledger-cell-backslash-pipe-corrupts-g11, BUG-532-final-gate-skips-missing-or-malformed-brief-digest, BUG-542-candidate-pevc-retry-deadlock-and-preselect-plan-order

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/case/compat.e2e.mjs :: advance fails record gate instead of downgrading to legacy when state omits run_schema_version
- Boundary: true unversioned legacy runs with neither state nor RUN_RECORD version continue advancing under legacy gates

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="advance fails record gate instead of downgrading to legacy when state omits run_schema_version" tests/lib/case/compat.e2e.mjs` -> AssertionError: exited 0 instead of refusing missing run_schema_version
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-528-advance-schema-downgrade-bypass`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
+++ b/packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs
@@ -12,7 +12,7 @@ import { describeManualDrift } from '../../../src/lib/manual.mjs';
 import { publishRun } from '../../../src/lib/publish.mjs';
 import { PHASES, isTransitionAllowed, mutateState, readState, withLock, writeCurrent } from '../../../src/lib/state.mjs';
 import { resolveDeliveryLanguage, runSettingsPath } from '../../../src/lib/run-settings.mjs';
-import { phaseGates, runGates, runSchemaVersion } from '../../../src/lib/check.mjs';
+import { phaseGates, runGates } from '../../../src/lib/check.mjs';
 import { packRoot } from '../../../src/lib/paths.mjs';
 import {
   assertCaseSlug,
@@ -219,11 +219,7 @@ export const advance = {
       }
       writeCurrent(runDir, fresh);
     });
-    const effectiveVersion = runSchemaVersion(runDir) ?? 0;
-    const baseGates = phaseGates(state.run_type, target, effectiveVersion);
-    const gates = effectiveVersion >= 1 && !Number.isInteger(state.run_schema_version) && !baseGates.includes('record')
-      ? ['record', ...baseGates]
-      : baseGates;
+    const gates = phaseGates(state.run_type, target, state.run_schema_version ?? 0);
     if (gates.length > 0) {
       const result = runGates(runDir, gates);
       if (!result.ok) {
@@ -238,7 +234,7 @@ export const advance = {
     const routeProblem = reviewRouteProblem({
       target,
       runType: state.run_type,
-      runSchemaVersion: effectiveVersion,
+      runSchemaVersion: state.run_schema_version ?? 0,
       phase: state.phase,
       route: latestDecision(runDir, 'review_route', ['reviewed']),
     });
--- a/packages/bizsim-pack/src/lib/check.mjs
+++ b/packages/bizsim-pack/src/lib/check.mjs
@@ -69,7 +69,7 @@ function gateApplies(gate, version) {
 }
 
 /** The run's contract version; 0 for a legacy run, null when state is absent. */
-export function runSchemaVersion(runDir) {
+function runSchemaVersion(runDir) {
   const res = readJsonObject(runDir, 'state.json');
   if (!res.ok) return null;
   if (Number.isInteger(res.value.run_schema_version)) return res.value.run_schema_version;
--- a/packages/bizsim-pack/src/lib/gates/agent-pack.mjs
+++ b/packages/bizsim-pack/src/lib/gates/agent-pack.mjs
@@ -1,16 +1,11 @@
 import { describeSchemaRange, isSupportedSchema } from '../compat.mjs';
 import { compareAgentPack, describeAgentPack } from '../pack-id.mjs';
-import { declaredRecordVersion } from './record.mjs';
 import { readState } from '../state.mjs';
 
 function schemaError(version) {
   return `case schema v${version} is outside this pack's supported range ${describeSchemaRange()}; install a pack that supports it or migrate the case`;
 }
 
-function effectiveSchemaVersion(runDir, state) {
-  return Number.isInteger(state.run_schema_version) ? state.run_schema_version : declaredRecordVersion(runDir);
-}
-
 /**
  * The pack gate: pass on the same identity, an explicitly accepted identity,
  * or a legacy unpinned case. A schema outside the supported range fails before
@@ -23,9 +18,8 @@ export function checkAgentPack(runDir) {
   } catch (error) {
     return { ok: false, errors: [`state: ${error.message}`] };
   }
-  const version = effectiveSchemaVersion(runDir, state);
-  if (!isSupportedSchema(version)) {
-    return { ok: false, errors: [schemaError(version)] };
+  if (!isSupportedSchema(state.run_schema_version)) {
+    return { ok: false, errors: [schemaError(state.run_schema_version)] };
   }
   const result = compareAgentPack(state.agent_pack, undefined, state.pack_accept);
   if (result.status === 'match') return { ok: true, errors: [] };
@@ -42,9 +36,8 @@ export function checkAgentPack(runDir) {
 /** Refuse a state write when the case and the running pack disagree. */
 export function assertAgentPack(runDir) {
   const state = readState(runDir);
-  const version = effectiveSchemaVersion(runDir, state);
-  if (!isSupportedSchema(version)) {
-    throw new Error(schemaError(version));
+  if (!isSupportedSchema(state.run_schema_version)) {
+    throw new Error(schemaError(state.run_schema_version));
   }
   const result = compareAgentPack(state.agent_pack, undefined, state.pack_accept);
   if (result.status === 'mismatch') throw new Error(describeAgentPack(result) ?? 'agent pack mismatch');
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-run-protocol-and-gate-enforcement/proposal.md`
- `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` (`advance`)
- `packages/bizsim-pack/src/lib/check.mjs` (`runSchemaVersion`)
- `packages/bizsim-pack/src/lib/gates/agent-pack.mjs` (`checkAgentPack`, `assertAgentPack`)
- `tests/lib/case/compat.e2e.mjs`
