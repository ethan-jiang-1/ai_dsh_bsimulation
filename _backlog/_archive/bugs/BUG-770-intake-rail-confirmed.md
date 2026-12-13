---
status: 已修
opened: 2026-12-14
severity: P1
fix: artifact-fact-propagates-to-views
family: artifact-fact-propagation
review: agent
reviewed: 2026-12-14
reviewer: subagent:reviewer3
review_note: backlog:prove-red BUG-770-intake-rail-confirmed RED then GREEN (own case, own reverse patch)
---

# BUG-770: The process rail says a brand-new case's intake is confirmed while the frame gate fails

## 症状

一个刚 `bsim init`（phase `intake`，GOAL.md 仍是模板）的案件：

~~~text
process rail: 立项 | 进行中 | 问题、边界与成功标准已确认
decisions/DECISIONS.md: 只有表头（无 frame_run 行）
frame/GOAL.md: 仍是模板（Fill every section / <what decision this run serves…> / SM-1 空）
bsim check <case> --gate frame -> FAIL frame … "no frame_run decision at intake"
                                  … "RUN.md decision question is missing or pending H0 confirmation"
~~~

`buildProcessDetail` 返回 `summary.key = "intakeConfirmed"`、`artifacts: [{id:"frame",present:true}]`；同一页的 dock 却写「立项待确认」。契约：过程 rail 的摘要必须与阶段状态一致（`run/state` 的 H0 以 `frame_run confirm` 为准）。

## 根因

`packages/bizsim-pack/src/cockpit/process.ts` 的 `summaryOf` 对 intake 用 `present('frame') ? intakeConfirmed : intakePending`，而 `present` 只检查 `frame/GOAL.md` 是否存在（`phaseArtifacts` 的 `artifactPresent`）；`bsim init` 无条件写该模板文件。其他阶段摘要都基于 `phase.state`/已记录决定。边界：`frame_run` 已确认的 intake/framed 案件仍显示已确认；其他阶段摘要不变。

## 复现

~~~sh
node --import tsx/esm -e "
import { buildProcessDetail } from './packages/bizsim-pack/src/cockpit/process.ts'
import { readState } from './packages/bizsim-pack/src/lib/state.ts'
const d = buildProcessDetail(process.argv[1], readState(process.argv[1]))
console.log(d.phases.find(p => p.id === 'intake').summary)
" <fresh-intake-case>
# { key: 'intakeConfirmed' }
node packages/bizsim-pack/scripts/bsim/cli.mjs check <fresh-intake-case> --gate frame  # FAIL
~~~

## 本该红的检查

gate-space：process 摘要的「已确认」谓词；BUG-747 的回归只覆盖 review route 的 skipped 判定。

## 修复编组

- 编组: cluster
- 共同契约: 每个消费者/派生视图都不对输入做硬编码假设，而是从产物的权威事实派生（表头、围栏、路径、kind、错误码、容器宽度）。（family: `artifact-fact-propagation`）
- 同组: BUG-757-final-status-positional, BUG-758-structure-compass-fenced-shadow, BUG-759-pack-brief-state-omitted, BUG-760-brief-directory-final, BUG-761-final-absolute-evidence, BUG-764-migrate-panel-label, BUG-766-cases-long-token-overflow, BUG-769-unreadable-runs-empty, BUG-775-gate-diagnostics-duplicated, BUG-776-cockpit-final-projection-directory, BUG-777-cockpit-error-text, BUG-778-cli-raw-diagnostics（主卡 BUG-760-brief-directory-final）
- 不并组: BUG-763（checks.md 伪造 PASS）、BUG-759（pack 少传 state）
- 落地顺序: 2/3

## 修好判据

- 永久回归: `tests/lib/cockpit/cockpit-process.spec.ts` :: `a fresh intake case reports intakePending until frame_run confirm`
- 边界: 已确认 frame 的 intake/framed 案件仍 intakeConfirmed。

## 红绿证据

- 先红: 刚 `bsim init` 的案件 rail 报 `intakeConfirmed`，同案 `--gate frame` FAIL；`pnpm backlog:prove-red BUG-770-intake-rail-confirmed` 在一次性 worktree 里应用下列反向补丁后复现该失败，用例为 `tests/lib/cockpit/cockpit-process.spec.ts :: a fresh intake case reports intakePending until frame_run confirm`
- 后绿: 同一用例在当前树通过；`pnpm test` 303 files 全绿
- 变异: `pnpm backlog:prove-red BUG-770-intake-rail-confirmed` → RED then GREEN

```diff
diff --git b/packages/bizsim-pack/src/cockpit/process.ts a/packages/bizsim-pack/src/cockpit/process.ts
index 295ce391..2dd6cbed 100644
--- b/packages/bizsim-pack/src/cockpit/process.ts
+++ a/packages/bizsim-pack/src/cockpit/process.ts
@@ -473,4 +473,2 @@ function summaryOf(
     readonly quick: boolean
-    /** True when a `frame_run confirm` row is recorded (H0 is the authority, not file presence). */
-    readonly frameConfirmed: boolean
   },
@@ -480,6 +478,3 @@ function summaryOf(
     case 'intake':
-      // `bsim init` writes the GOAL template unconditionally, so "the frame
-      // artifact exists" is true for a brand-new case and the rail claimed the
-      // intake was confirmed while `--gate frame` failed (BUG-770).
-      return context.frameConfirmed ? { key: 'intakeConfirmed' } : { key: 'intakePending' }
+      return present('frame') ? { key: 'intakeConfirmed' } : { key: 'intakePending' }
     case 'framed':
@@ -596,10 +591,3 @@ export function buildProcessDetail(runDir: string, state: RunState, options: Bui
       stage,
-      summary: summaryOf(withGates, {
-        basis,
-        verdicts,
-        distribution,
-        pev,
-        quick: state.run_type === 'quick_review',
-        frameConfirmed: hitl.some(row => row.type === 'frame_run' && row.option === 'confirm'),
-      }),
+      summary: summaryOf(withGates, { basis, verdicts, distribution, pev, quick: state.run_type === 'quick_review' }),
       exception: exceptionOf({ ...withGates, stage }, state, pev, exhausted),
```

## 修复关联

`packages/bizsim-pack/src/cockpit/process.ts`（`summaryOf`/`phaseArtifacts`）、`tests/lib/cockpit/cockpit-process.spec.ts`。
