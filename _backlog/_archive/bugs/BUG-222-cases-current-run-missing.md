---
status: 已修
opened: 2026-11-23
severity: P2
fix: cases-current-run
review: agent
reviewed: 2026-11-23
reviewer: subagent:94b5f5d7-5608-4e11-a035-b0109cbd37ae
review_note: backlog:prove-red BUG-222-cases-current-run-missing RED then GREEN. Review PASS (subagent 94b5f5d7) after one record fix: the host now counts only an explicit binding (not the single-run fallback), J19 re-ran PASS on the dev GUI; J19 is a controlled observation, the contract test is the gate.
---

# BUG-222: The opened case is not marked current in the Cases home

## 症状

从 Cases 打开 `case-rich`（viewer session 绑定到 run），再回到 Cases：

```text
project
case-rich
...
已关闭
26天前
有已记录的缺口
会话已挂接
打开
```

卡片没有 `当前`/`Current` tag，也没有排到当前组首位。Cockpit 明明正在显示这个案件
（viewer 的 effective working directory = run），但 Cases 不认它。

`openspec/specs/cockpit/spec.md` 的 “The cockpit has a cases home” →
“Scenario: The current run” 写：

> **WHEN** the session is bound to one of the workspace's runs
> **THEN** that run is marked current and sorted first; the project workspace path
> alone does not mark another run current

viewer 通过 `POST /bizsim/session/enter`（`mode: view`）把 working directory 指向该
run，是“bound to one of the workspace's runs”的读形态；当前判定只认
`row.sessionId === props.sessionId`（owner）或 `row.path === currentCwd`（session
header cwd，仍是 project），两者都不匹配 viewer。

## 根因

触发：Cases 页打开一个 linked case，创建 viewer session（cwd=project，working
directory=run），再回到 Cases。
机制：`packages/bizsim-pack/src/client/surfaces/cases.mjs` 的 `Cases` 用
`currentCwd`（session header cwd）和 `row.sessionId`（run owner）计算 `boundRun`；
viewer session 的 cwd 是 project，`props.sessionId` 是 viewer id，不是 run owner，
因此 `boundRun` 仍是 project，`current` 为 false。BUG-185 把 viewer 改成 transient，
但没有更新 Cases 的 current 绑定来源（working directory / viewer→run 映射）。
owner：`packages/bizsim-pack/src/client/surfaces/cases.mjs`（current run 计算）。
boundary：显式 bind 的 owner session 仍标 current；project path 不得把无关 run 标
current；viewer 打开的 run 应标 current 并排前；legacy/closed/not-ready 卡片不变；
没有 session 时不标 current。
证伪：若 viewer 打开 case-rich 后其卡片出现 `当前`/`Current`（或排首位），本判断不成立。

## 复现

```sh
node probes/e2e/journey.mjs --url "$GUI_URL" --cdp http://127.0.0.1:9333 \
  --workspace runtime/e2e-operator/project --out runtime/e2e/journey3 --only J19
# FAIL J19 cases-current-run — current run is marked
```

`runtime/e2e/journey3/report.json` 的 J19 detail 是 card 文本，无 `当前`/`Current`。
复核 2026-11-23：代码路径确认（`boundRun` 只认 `row.sessionId === props.sessionId` 或
header cwd）；J19 报告在 `runtime/e2e/journey3/`。harness 缺口见下。

## 本该红的检查

`tests/contracts/cockpit-client.spec.mjs` 测了 Cases 的 open/group/error，没有
“viewer opened run is current”；`tests/lib/cockpit/cockpit-cases.e2e.mjs` 只测 host row，
不经过 viewer session/current 计算。J19 是本轮新加的 controlled observation。

## 修复编组

- 编组: solo
- 共同契约: the cases home's current marker follows the session's effective bound run, not only the run owner or the header cwd.
- 同组: —
- 不并组: BUG-185 (viewer transient) is fixed; this is the Cases current marker it left behind.

## 修好判据

- 永久回归: `tests/contracts/cockpit-client.spec.mjs` :: `a viewer-opened run is marked current`
  必须覆盖：owner-bound session、viewer-bound session、project path only、no session。
- 观察（controlled observation，非 gate）: `probes/e2e/journey.mjs` J19
  `cases-current-run`。**注意**：第三轮跑 J19 用的是未提交的 journey.mjs，当前树里没有
  J19（`probes/e2e/README.md` 的未提交改动已声称有）。本 fix change 把它补进 harness，
  并对 dev GUI 真跑一次；跑不成就记 “not run”，不假称。
- boundary: `current` tag 和排序；无关 run 不标 current；busy/open 状态不变；
  `groups` 分组不变。

## 红绿证据

- 先红: `tests/contracts/cockpit-client.spec.mjs` 的 `a viewer-opened run is marked current`
  与 `tests/lib/cockpit/cockpit-cases.e2e.mjs` 的 `the cases route marks the session's bound run`
  在未修树上失败：client 的 `boundRun` 只来自 header cwd，host 的响应没有 `currentRun`。
- 后绿: 两个用例 PASS；`cockpit-client.spec`、`cockpit-cases.e2e` 全绿；真实入口
  `node probes/e2e/journey.mjs --only J19` 在 dev GUI（3132，隔离 home）上
  **PASS J19 cases-current-run**，报告 `runtime/e2e/journey5/report.json`（gitignored）。
- 变异: `pnpm backlog:prove-red BUG-222-cases-current-run-missing` 在下面的反向补丁上 RED
  （`not ok 1 - a viewer-opened run is marked current`），HEAD 上 GREEN。
- 反向补丁（client 不再使用 host 的 currentRun）：

```diff
--- a/packages/bizsim-pack/src/client/surfaces/cases.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/cases.mjs
@@ -159,7 +159,7 @@
       // The current run is the session's bound run: the host resolves it from the
       // effective working directory (which a viewer session sets), so it wins over
       // the header cwd; the owner row remains the fallback.
-      var boundRun = view.currentRun || currentCwd;
+      var boundRun = currentCwd;
       for (var boundIndex = 0; boundIndex < joined.cases.length; boundIndex += 1) {
         if (props.sessionId && joined.cases[boundIndex].row.sessionId === props.sessionId) {
           boundRun = joined.cases[boundIndex].row.path;
```

## 修复关联

- owner: `packages/bizsim-pack/src/client/surfaces/cases.mjs`（`boundRun`/`current`）
- 上游: `packages/bizsim-pack/src/client/surfaces/actions.mjs`（viewer 创建/`mode: view`）
- 契约: `tests/contracts/cockpit-client.spec.mjs`、`tests/lib/cockpit/cockpit-cases.e2e.mjs`
- 证据: `runtime/e2e/journey3/report.json` J19（gitignored）
