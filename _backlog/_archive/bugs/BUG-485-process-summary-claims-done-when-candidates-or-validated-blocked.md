---
status: 已修
opened: 2026-12-04
severity: P2
fix: fix-cockpit-settings-whatif-and-surfaces
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5
review_note: Archived with Batch B cluster fix-cockpit-settings-whatif-and-surfaces; independent review by subagent:e20a4bd5 PASS; backlog:prove-red RED->GREEN verified.
---

# BUG-485: cockpit/process summaryOf reports Done while candidates or validated phase is current, blocked, or superseded

## 症状

当案件停在 `phase: 'validated', status: 'blocked'`（同理 `candidates` 处于 `'current'`/`'superseded'` 或 `validated` 处于 `'current'`/`'blocked'`/`'superseded'`）时，`buildProcessDetail` 对该阻塞阶段返回的 `summary.key` 竟为 `'validatedDone'`（过程页向用户展示“已完成验证”同时状态标签却为“已阻塞”）。

## 根因

`summaryOf`（`packages/bizsim-pack/src/cockpit/process.mjs`）对 `'candidates'` 仅分支处理 `'n/a' | 'skipped' | 'blocked' | 'pending'`，对 `'validated'` 仅分支处理 `'n/a' | 'skipped' | 'pending'`，默认 fallthrough 到 `{ key: 'candidatesDone' }` / `{ key: 'validatedDone' }`，遗漏 `'current'` / `'blocked'` / `'superseded'` 等非完成态。

- Boundary：`state === 'done'` 时保持返回 `candidatesDone` / `validatedDone`；`current` / `blocked` / `superseded` 不得宣称 Done。
- Falsification：若 `phase = 'validated', status = 'blocked'` 时 `phases.find(p => p.id === 'validated').summary.key` 不等于 `'validatedDone'`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs";
import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { buildProcessDetail } from "./packages/bizsim-pack/src/cockpit/process.mjs";

const tmp = fs.mkdtempSync("/tmp/proc-done-");
const runDir = path.join(tmp, "ws/runs/case-p");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir, bpPath: bp, runType: "decision_review", question: "Q?" });
const st = JSON.parse(fs.readFileSync(path.join(runDir, "state.json"), "utf8"));
st.phase = "validated"; st.status = "blocked";
const proc = buildProcessDetail(runDir, st);
console.log(proc.phases.filter((p) => p.id === "candidates" || p.id === "validated").map((p) => ({ id: p.id, state: p.state, summary: p.summary })));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{ id: 'validated', state: 'blocked', summary: { key: 'validatedDone' } }`。

## 本该红的检查

`tests/` 仅测试了已完成或 `intake` 阶段的过程摘要，未覆盖 `candidates`/`validated` 处于 `current`/`blocked`/`superseded` 时的 `summaryOf`。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-481-pace-command-clobbers-evidence-and-output-before-hydration
- 同组: BUG-481-pace-command-clobbers-evidence-and-output-before-hydration, BUG-482-whatif-calc-out-of-domain-kpi-drop-and-tiny-max-lt-min, BUG-483-group-cases-sorts-null-updatedat-above-valid-dates, BUG-484-parse-effect-rejects-rate-and-cjk-currency-suffixes, BUG-485-process-summary-claims-done-when-candidates-or-validated-blocked, BUG-515-whatif-lab-leaks-stale-overrides-across-case-switches, BUG-516-brief-and-decision-view-crash-when-projection-lacks-readiness

## 修好判据

- 永久回归: tests/lib/cockpit/cockpit-process.spec.mjs :: buildProcessDetail never labels blocked or current candidates or validated phases as done
- 边界保持绿色: completed `done`, `n/a`, `skipped`, and `blocked` candidate summaries continue mapping accurately.

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="buildProcessDetail never labels blocked or current" tests/lib/cockpit/cockpit-process.spec.mjs` -> failed (`summary.key` returned `'validatedDone'` / `'candidatesDone'`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-485-process-summary-claims-done-when-candidates-or-validated-blocked`

```diff
--- a/packages/bizsim-pack/src/cockpit/process.mjs
+++ b/packages/bizsim-pack/src/cockpit/process.mjs
@@ -393,7 +393,7 @@
           : phase.state === 'blocked'
             ? { key: 'candidatesBlocked' }
-            : phase.state === 'done'
-              ? { key: 'candidatesDone' }
-              : { key: 'candidatesPending' };
+            : phase.state === 'pending'
+              ? { key: 'candidatesPending' }
+              : { key: 'candidatesDone' };
     case 'validated':
       return phase.state === 'n/a'
@@ -401,7 +401,7 @@
         : phase.state === 'skipped'
           ? { key: 'validatedSkipped' }
-          : phase.state === 'done'
-            ? { key: 'validatedDone' }
-            : { key: 'validatedPending' };
+          : phase.state === 'pending'
+            ? { key: 'validatedPending' }
+            : { key: 'validatedDone' };
     case 'closed':
       return phase.state !== 'pending' && present('final') ? { key: 'closedDelivered' } : { key: 'closedPending' };
```

## 修复关联

- `openspec/changes/archive/2026-12-04-fix-cockpit-settings-whatif-and-surfaces/`
- `packages/bizsim-pack/src/cockpit/process.mjs` (`summaryOf`)
- `tests/lib/cockpit/cockpit-process.spec.mjs`
