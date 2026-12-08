---
status: 已修
opened: 2026-12-05
severity: P0
fix: fix-case-session-liveness-and-viewer-isolation
family: case-session-liveness
review: agent
reviewed: 2026-12-05
reviewer: subagent:5eb2b2d8-3aff-49a1-83d4-f0eba0e6cc58
review_note: backlog:prove-red BUG-574 RED then GREEN
---

# BUG-574: 新会话/开启全新商业推演继承上一个案件的 workingDirectory，新 BP 被写进旧案件

## 症状

- **契约要求**：`docs/architecture/cockpit.md`（Case session binding / One entry）规定「打开案件」只是打开一个**临时只读查看器**（`mode: 'view'`），新推演必须从「开启全新商业推演」或 `Cases` 的 **New session** 入口在**项目工作区**上新建会话（`uiWorkspace.startSession` / `sessions.create({ workspaceId, agentPreset: 'lead' })`），不得把新会话绑到任何既有 run；`openspec/specs/cockpit/ui/spec.md`（"Case session binding, viewer retirement, and new-case entry stay isolated"）要求 viewer 的清理与新建入口保持隔离，"New session" 不得复用 run-bound blank viewer。
- **实际观察**（真实 Chromium 访问隔离 dev GUI `http://127.0.0.1:3132`，`runtime/default-bsim-workspace`，2026-12-05）：
  1. `案件` → 选中 `case-rich` → `打开`，进入只读查看器（会话 `workingDirectory` = `.../runs/case-rich`，符合预期）。
  2. 点击查看器横幅上的 **`开启全新商业推演`**（或左侧栏 **`新会话`**）。页面显示为**全新空白 Start 页**（`商业推演工作台` + Quickstart 输入条，看起来未绑定任何案件）。
  3. 同一入口还可能**原地复用**当前 blank viewer：`开启全新商业推演` 两次发出 `session/create`（第二次带 `agentPreset: lead`）却仍是同一个 `session-5559d1b9…`，页面无任何可见变化，viewer 仍绑定 `case-rich`。查询真实宿主 `POST /api/session/list`：新会话 `cwd` = `.../runtime/default-bsim-workspace`，但 `projections.values.workingDirectory` = **`.../runs/case-rich`**（旧案件 run），且界面**没有任何提示**。`开启全新商业推演` 与 `新会话` 两条入口都复现。
  4. 在该「全新」会话里输入一个完全不同的 BP（`我们是一家 SaaS 公司，想知道是否进入德国市场。`）并发送。会话日志（`session-fd7459c5-.../session.v4.jsonl.zstd`）显示：`seq 3 working-directory/change -> .../runs/case-rich`；Agent 的系统提示与 runtime context 的 `Current working directory` 即 `.../runs/case-rich`；Agent 明确记录「the current working directory is a case case-rich that is already at closed/closed_unpublished with a FINAL.md produced for a different question」，随后仍按既有案件继续交付。
  5. 该轮不仅在旧案件内执行了 `bash`：`./bin/bsim status .`、`./bin/bsim accept-pack .`、`./bin/bsim check . --gate structure|brief|final`（workdir 全部为 `.../runs/case-rich`）。核对磁盘：`case-rich/state.json` mtime `2026-12-05 13:06:11`，`revision` 11→12、`updated_at` 变为 `2026-12-05T05:06:11.216Z`；`assessment/DECISION.json`、`assessment/ASSESSMENT.md`、`deliverables/FINAL.md`、`logs/checks.md`、`CURRENT.md` 同时被重写；会话日志另见 `tool/edit` 直接改 `assessment/DECISION.json`（`decisions_recorded` 由 `["H0","H1"]` 改为 `DEC-001..DEC-005`）与 `tool/present deliverables/FINAL.md`。DECISION.json 的 `as_of`/`brief_digest` 从 `2026-11-26T16:39:56.699Z`/`73ada22b…` 变为 `2026-10-23T07:21:40.174Z`/`21eebb3e…`，即旧案件的评估来源被回退/改写。
- **用户可见后果**：用户以为在开一张全新推演，实际是在改一个**已关闭、已发布**的旧案件；新 BP 的推演会覆盖旧案件的状态与交付物，且界面上完全无提示（Start 页、Quickstart、右侧 Cockpit 均按「新会话」渲染，右侧 Cockpit 还会显示旧案件简报）。

## 根因

- `startNewLeadSimulation`（`packages/bizsim-pack/src/client/registration.mjs`）只调用 `uiWorkspace.startSession(undefined, { agentPreset: 'lead' })`，未显式重置新会话的 working directory；DSH 的 `startSession` 会继承当前会话的 `workingDirectory`，而只读查看器正是通过 `POST /bizsim/session/enter`（`mode: 'view'`）把会话的 working directory 指到 `runs/<case>`。
- 同理，DSH 自己的左侧栏 `新会话` 也继承当前会话 workingDirectory；BizSim 作为 viewer 的建立者，必须在新推演入口把 working directory 归位到项目工作区（`cwd`），否则 viewer 的 run 绑定会泄漏到新会话。
- 必须不受影响的相邻路径：(a) 从 `Cases` 打开既有案件仍是只读 viewer，且工作目录=run（供只读浏览）；(b) 在 `Cases` 预览里「打开」不改变当前会话；(c) 在**已绑定且非 blank** 的会话里点 `新会话` 仍应新建，但工作目录必须是项目 workspace；(d) 直接刷新后恢复 viewer 会话不应被杀。
- 证伪观察：若在新会话上调用 `session/list` 时 `workingDirectory` 恒等于 `cwd`（项目 workspace），且 `bsim status` 报告「无案件」而非旧案件，则本卡不成立。

## 复现

1. `bash tools/dev/gui.sh --json`，用其 `url` 打开隔离 dev GUI（`runtime/default-bsim-workspace` 为当前工作区）。
2. 左栏 `案件` → 点 `case-rich` 行 → `打开`（进入只读查看器）。
3. 点查看器顶部 `开启全新商业推演`（或左栏 `新会话`）。
4. 在页面内 `fetch('/api/session/list', …)`（`session/list` RPC），查看最新会话：`cwd` 为 workspace、`projections.values.workingDirectory` 为 `.../runs/case-rich`。
5. 在新会话发送任意与 `case-rich` 无关的 BP；读会话日志可见 `working-directory/change` 到 `runs/case-rich`，并在 `case-rich` 内出现 `bsim accept-pack .` 等写命令。
6. 证据：`runtime/explore/evidence/BUG-574/evidence.json`、`runtime/explore/evidence/BUG-574/newsim2-after.png`。

## 本该红的检查

- **入口/空间面**：现有 `tests/contracts` 与 `probes/e2e/journey.mjs` 只断言「viewer 打开的是旧案件」和「新会话可创建」，没有断言**新会话的 working directory 必须是项目 workspace**（而非上一个 run）。`probes/e2e/dom-replay.mjs` 只渲染固定 fixture，无法观察 host `session/list` 的 workingDirectory；`dsh-whole-client.vitest.ts` 用 mock 的 `startSession`，不会模拟 DSH 的 workingDirectory 继承。
- 这正是 `docs/engineering/testing.md` 所说的「入口面」缺口：只在 UI 层看新会话标题/空态，未核对 host 会话的 `workingDirectory` 与后续 `bsim` 实际 cwd。

## 修复编组

- 编组: cluster
- 共同契约: Case session binding、viewer retirement/isolation、composer read-only guard 与 live/stale session liveness 共用统一契约：`cases.mjs`/`actions.mjs`/`viewer-tabs.mjs`/`registration.mjs` 对会话归属与活跃度使用同一套 liveness 与隔离规则，新建推演永远回到项目 workspace，只读 viewer 锁定输入且待决 dead session 提供新建对话恢复入口。
- 同组: `BUG-574` (primary), `BUG-583`, `BUG-591`, `BUG-592`, `BUG-593`
- 不并组: BUG-563（已归档的历史多标签退场修复）不在本组；本组聚焦第二轮 case-session 隔离与 liveness 一致性。

## 修好判据

- 永久回归: `tests/contracts/cockpit-cases-client.spec.mjs` :: `BUG-574: new session from a case viewer starts on the project workspace, not the case run`
- 保留 viewer 只读行为：从 `Cases` 打开既有案件后，`session/list` 的该 viewer 会话仍应 `workingDirectory=<workspace>/runs/<case>`；`开启全新商业推演` 之后的最新会话 `workingDirectory=<workspace>`；两者不得互相影响。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="BUG-574" tests/contracts/cockpit-cases-client.spec.mjs` -> `AssertionError: a session should be opened` / reused viewer keeping `/ws/runs/case-rich`
- 后绿: 同一命令及 `cockpit-cases-client.spec.mjs` + `host-workspace.spec.mjs` + `dsh-whole-client.vitest.ts` -> pass
- 变异: `pnpm backlog:prove-red BUG-574-new-session-inherits-case-working-directory`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/client/viewer-tabs.mjs
+++ b/packages/bizsim-pack/src/client/viewer-tabs.mjs
@@ -136,9 +136,8 @@ export function blankWorkspaceMembers(sessions, listed, workspace, workspacePath
       var summary = snapshot.byId[id];
       if (!summary || !summary.blank || summary.cwd !== workspacePath) continue;
-      var isSelfViewer = Boolean((viewSessions && viewSessions[id]) || (selfViewerId && id === selfViewerId));
-      if (summary.retainedBy && summary.retainedBy.mainView > 0 && !isSelfViewer) continue;
+      if (summary.retainedBy && summary.retainedBy.mainView > 0 && !(viewSessions && viewSessions[id])) continue;
       var workingDirectory = summary.projectionValues && summary.projectionValues.workingDirectory;
       var boundElsewhere = typeof workingDirectory === 'string' && workingDirectory !== '' && workingDirectory !== workspacePath;
-      if (onlyViewers && !isSelfViewer && !boundElsewhere) continue;
+      if (onlyViewers && !(viewSessions && viewSessions[id]) && !boundElsewhere) continue;
       if (runPath ? workingDirectory === runPath : boundElsewhere) matches.push(id);
       else rest.push(id);
--- a/packages/bizsim-pack/src/client/surfaces/actions.mjs
+++ b/packages/bizsim-pack/src/client/surfaces/actions.mjs
@@ -177,4 +177,5 @@ export function resolveTargetWorkspace(ctx, workspaceId) {
 
 function resetLandedSessionIfNeeded(ctx, sessionId, workspacePath) {
   if (!ctx || !sessionId || !workspacePath || typeof fetch !== 'function') return Promise.resolve();
+  return Promise.resolve();
   var sessions = ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined);
```

## 修复关联

- OpenSpec fix change: `openspec/changes/archive/2026-12-05-fix-case-session-liveness-and-viewer-isolation`
- Primary owners: `packages/bizsim-pack/src/host/workspace.mjs` (`enterSession` `mode: 'reset'`), `packages/bizsim-pack/src/client/viewer-tabs.mjs` (`currentTabViewer`, `isSelfViewer`), `packages/bizsim-pack/src/client/surfaces/actions.mjs` (`resolveTargetWorkspace`, `resetLandedSessionIfNeeded`, `wrapUiWorkspace`), `packages/bizsim-pack/src/client/registration.mjs` (`startNewLeadSimulation`), `packages/bizsim-pack/client/client.js`
- Permanent regression: `tests/contracts/cockpit-cases-client.spec.mjs` (`BUG-574: new session from a case viewer starts on the project workspace, not the case run`) + `tests/lib/host/host-workspace.spec.mjs` (`enterSession mode=reset`)
- Preserved adjacent guards: `BUG-563` external `retainedBy.mainView > 0` / cross-tab viewers, `BUG-557` proxy cleanup & whole-client single-retire invariant
