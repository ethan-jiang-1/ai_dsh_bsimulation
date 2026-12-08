---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-cockpit-projection-and-route-parity
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:382a929d
review_note: Verified by 382a929d on 5c4a8cd2+8701e591; backlog:prove-red RED->GREEN passed and 164 cockpit/defensive tests pass.
---

# BUG-535: buildProcessDetail marks legally closed runs blocked when prior publish failed

## 症状

当案件在未满足发布条件时曾尝试 `bsim publish`（向 `logs/checks.md` 写入 `publish | FAIL`），随后合法通过 `advance:closed PASS` 结案为 `closed_unpublished` 且具备 `deliverables/FINAL.md` 时，`buildProcessDetail`（`detail=process`）却把 `closed` 阶段渲染为 `stage: 'blocked'` 与 `exception: { key: 'gate' }`，与 `openspec/specs/cockpit/projection/spec.md` 中“已结含 `FINAL.md` 案件应摘要为已交付、不渲染阻塞”的要求相悖。

## 根因

`PHASE_LOG_GATES.closed` 包含 `'publish'` 与 `'check:trace'`，但两者均不在 `PHASE_GATES.closed` 中，导致 `markCoveredGates`（`packages/bizsim-pack/src/cockpit/process.mjs`）在 `advance:closed PASS` 时未清除 `unresolved` 中的 `'publish'`/`'check:trace'`；随后 `stageOf` 在判断 `state.status === 'closed_unpublished'` 之前先执行 `blockedByGate` 检查，把已结案件误判为 `stage: 'blocked'`。

- Boundary：仍处于未结案阶段且门禁失败的阶段保持 `stage: 'blocked'`；`closed` 阶段在 `closed_unpublished` / `accepted_working_view` 下仅当真正有当前阻断（如 missing FINAL）而非历史已覆盖 `publish` 失败时才表现对应异常。
- Falsification：若先有 `publish | FAIL` 后有 `advance:closed PASS` 的 `closed_unpublished` 案件 `phases.find(p => p.id === 'closed')` 返回 `stage: 'done'` 且 `exception: null`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { buildProcessDetail } from "./packages/bizsim-pack/src/cockpit/process.mjs";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug535-"));
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nRev 100.\n");
const rd = path.join(tmp, "ws/runs/case-c"); initRun({ runDir: rd, bpPath: bp, runType: "quick_review", question: "Q?" });
const st = readState(rd); st.phase = "closed"; st.status = "closed_unpublished";
fs.writeFileSync(path.join(rd, "state.json"), JSON.stringify(st, null, 2));
fs.writeFileSync(path.join(rd, "deliverables/FINAL.md"), "# FINAL\n");
fs.writeFileSync(path.join(rd, "logs/checks.md"), "| time | gate | result | detail |\n|---|---|---|---|\n| 2026-12-04T00:00:00Z | publish | FAIL | not presented |\n| 2026-12-04T00:01:00Z | advance:closed | PASS | ok |\n");
console.log(JSON.stringify(buildProcessDetail(rd, st).phases.find((p) => p.id === "closed")));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`"stage":"blocked","summary":{"key":"closedDelivered"},"exception":{"key":"gate"}`。

## 本该红的检查

`tests/lib/cockpit/cockpit-process.spec.mjs` 仅测试了历史 `check:brief FAIL` 被 `advance:closed PASS` 清除，未测试 `publish | FAIL` 后再 `advance:closed PASS` 的 `closed_unpublished` 案件。

## 修复编组

- 编组: cluster (fix-cockpit-projection-and-route-parity)
- 共同契约: Cockpit 投影层（`projection.mjs`, `process.mjs`, `routes.mjs`）必须与真实运行状态、写入器权限及一致性格言严格对齐，消除假空闲、假阻塞与错位异常绑定。
- 同组: BUG-533-projection-hides-candidate-selection-after-build-alternatives, BUG-534-cases-route-drops-current-run-for-live-owner, BUG-535-process-marks-closed-unpublished-blocked-after-publish-fail, BUG-536-process-attaches-pevc-fail-to-completed-reviewed-phase, BUG-537-process-counts-non-object-verdict-json-as-seat

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail marks closed_unpublished done after prior publish fail and advance closed pass
- Boundary: unresolved gate failure in pre-closed phases still renders stage blocked

## 红绿证据

- 先红: `node --test --test-name-pattern="buildProcessDetail marks closed_unpublished done after prior publish fail and advance closed pass" tests/lib/cockpit/cockpit-process.spec.mjs` -> AssertionError (`E3=1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-535`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -65,7 +65,6 @@ function markCoveredGates(unresolved, row, state) {
     const target = row.gate.slice('advance:'.length);
     const covered = phaseGates(state?.run_type ?? 'decision_review', target, state?.run_schema_version ?? 0);
     for (const name of covered) unresolved.delete(`check:${name}`);
-    if (target === 'closed') unresolved.delete('publish');
     unresolved.delete(row.gate);
     return;
   }
```

## 修复关联

- Change: `openspec/changes/archive/2026-12-05-fix-cockpit-projection-and-route-parity`
- Implementation: `packages/bizsim-pack/src/cockpit/process.mjs` (`markCoveredGates`)
- Regression: `tests/lib/cockpit/cockpit-process.spec.mjs`
