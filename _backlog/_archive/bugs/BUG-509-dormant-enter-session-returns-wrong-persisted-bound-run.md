---
status: 已修
opened: 2026-12-04
severity: P1
fix: fix-host-session-directory-and-receipts
family: none
review: agent
reviewed: 2026-12-04
reviewer: subagent:e20a4bd5-77f3-46e7-a1d7-a31e67d32016
review_note: backlog:prove-red BUG-509 RED then GREEN; host-workspace 21/21 pass
---

# BUG-509: host/workspace enterSession on dormant sessions returns wrong persistedBound run instead of requested owner run

## 症状

宿主重启后，当某休眠持久化会话 `sessionId` 的日志最后一次 `working-directory/change` 指向 `case-b`，而 `case-a/state.json` 的 `session_id` 登记为该 `sessionId` 时，调用 `enterSession(ctx, { sessionId, run: caseA, mode: 'bind' })` 返回的竟是 `{ run: '.../runs/case-b', retired: [] }`（返回与请求目标 `case-a` 不符的另一个案件路径）。

## 根因

`enterSession`（`packages/bizsim-pack/src/host/workspace.mjs`）休眠会话分支用 `alreadyBound = canonicalOrNull(persistedBound) === targetCanon || (mode === 'bind' && check.owner === sessionId)` 判断已绑定，只要后者 `check.owner === sessionId` 命中就放行，但结尾却写 `return { run: persistedBound ?? run, retired }`，未优先返回经确认与 `run` 相符的结果且未拦截 `persistedBound !== targetCanon` 的冲突。

- Boundary：当 `persistedBound === run`（或 `persistedBound === null` 且 `check.owner === sessionId`）的正常休眠重连不受影响；存在另一案件目录 `persistedBound !== run` 时应返回错误或明确指向实际请求的目标。
- Falsification：若 `enterSession(ctx, { sessionId, run: runA, mode: 'bind' })` 在 `persistedBound === runB` 时不再返回 `run: runB`（拒绝或返回错误），则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { enterSession } from "./packages/bizsim-pack/src/host/workspace.mjs";
const tmp = fs.mkdtempSync("/tmp/dorm-bind-");
const ws = path.join(tmp, "ws");
const runA = path.join(ws, "runs/case-a");
const runB = path.join(ws, "runs/case-b");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: runA, bpPath: bp, runType: "quick_review", question: "A?" });
initRun({ runDir: runB, bpPath: bp, runType: "quick_review", question: "B?" });
const stA = JSON.parse(fs.readFileSync(path.join(runA, "state.json"), "utf8"));
stA.session_id = "session-dorm-1";
fs.writeFileSync(path.join(runA, "state.json"), JSON.stringify(stA));
console.log(await enterSession({
  get: (k) => k === "sessionQuery" ? {
    observeSession: async () => ({
      header: { id: "session-dorm-1", cwd: ws },
      events: [{ type: "working-directory/change", data: { cwd: runB } }],
    }),
  } : null,
}, { sessionId: "session-dorm-1", run: runA, mode: "bind" }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{ run: '.../runs/case-b', retired: [] }`。

## 本该红的检查

`tests/` 中休眠重连测试只构造了 `persistedBound === run` 或无冲突 `working-directory/change` 的单一案件夹具。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: cluster
- 共同契约: see BUG-477-session-directory-returns-workspace-bypassing-egress-and-hitl
- 同组: BUG-477-session-directory-returns-workspace-bypassing-egress-and-hitl, BUG-509-dormant-enter-session-returns-wrong-persisted-bound-run, BUG-490-receipts-abort-remaining-files-on-invalid-seq-or-entry

## 修好判据

- 永久回归: tests/lib/host/host-workspace.spec.mjs :: dormant enterSession refuses mismatched persistedBound run instead of returning wrong case
- 边界保持绿色: `persistedBound === run` 或 `persistedBound === null && check.owner === sessionId` 的休眠会话重连仍正常返回请求案件。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern="dormant enterSession refuses mismatched persistedBound run" tests/lib/host/host-workspace.spec.mjs` -> `AssertionError: undefined !== string`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-509-dormant-enter-session-returns-wrong-persisted-bound-run`（反向补丁见下）

```diff
--- b/packages/bizsim-pack/src/host/workspace.mjs
+++ a/packages/bizsim-pack/src/host/workspace.mjs
@@ -361,10 +361,8 @@ export async function enterSession(ctx, { sessionId, run, mode = 'bind', candida
       const check = validateEnterTarget(workspace, run, mode, sessionId);
       if (check.error) return { error: check.error };
       const persistedBound = findPersistedBinding(observed, workspace);
-      const persistedCanon = canonicalOrNull(persistedBound);
       const targetCanon = canonicalOrNull(run);
-      const alreadyBound = persistedCanon === targetCanon
-        || (persistedCanon === null && mode === 'bind' && check.owner === sessionId);
+      const alreadyBound = canonicalOrNull(persistedBound) === targetCanon || (mode === 'bind' && check.owner === sessionId);
       if (!alreadyBound) return { error: `session ${sessionId} has no live agent` };
       let retired = [];
       if (mode === 'view') {
```

## 修复关联

- fix change: `openspec/changes/archive/2026-12-04-fix-host-session-directory-and-receipts/proposal.md`
- `packages/bizsim-pack/src/host/workspace.mjs`
- `tests/lib/host/host-workspace.spec.mjs`
- 扫过同类位置：`resolveSessionRun` 与在线 `enterSession` 分支。
