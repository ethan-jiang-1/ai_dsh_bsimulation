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

# BUG-534: POST /bizsim/cases returns currentRun null for live sessions owning a case

## 症状

当一个活动（live）会话在项目工作区上通过 `state.session_id` 拥有某案件但尚未将 `workingDirectory` 切换到该案件目录时，`/bizsim/projection?session=<id>` 能正确定位并返回该案件，但 `POST /bizsim/cases` 返回 `{ currentRun: null }`，且因 `currentRun` 键存在使客户端 `Cases` 界面跳过 `row.sessionId` 兜底而无法标记当前运行中案件（与休眠会话分支行为不一致）。

## 根因

`casesRoute`（`packages/bizsim-pack/src/cockpit/routes.mjs`）在 `agent` 存活分支仅判断 `resolved?.source === 'binding'`，丢弃了 `resolved?.source === 'owner'`，而同一函数紧邻的休眠会话分支判断的是 `resolved?.source === 'binding' || resolved?.source === 'owner'`（仅排除 `single` 兜底）。

- Boundary：`source === 'single'`（无明确绑定且无 `session_id` 所有权的孤立单案件工作区）在两个分支仍不得返回 `currentRun`。
- Falsification：若存活会话且 `resolveRunForSession` 返回 `source: 'owner'` 时 `POST /bizsim/cases` 的 `currentRun` 为该案件路径，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { Readable } from "node:stream";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { registerCockpitRoutes } from "./packages/bizsim-pack/src/cockpit/routes.mjs";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug534-"));
const ws = path.join(tmp, "ws"); const rd = path.join(ws, "runs/case-live-owner");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: rd, bpPath: bp, runType: "quick_review", question: "Q?" });
const st = readState(rd); st.session_id = "session-live-1"; fs.writeFileSync(path.join(rd, "state.json"), JSON.stringify(st, null, 2));
const routes = {};
registerCockpitRoutes({
  get: (k) => k === "agents" ? { get: (id) => id === "session-live-1" ? { session: { id, header: { id, cwd: ws } } } : null } : (k === "workingDirectory" ? { get: () => ws } : null),
  webServer: { register: ({ path: p, handler }) => { routes[p] = handler; return () => {}; } },
  effect: () => {},
});
let body;
const req = Object.assign(Readable.from([JSON.stringify({ paths: [ws], session: "session-live-1" })]), { method: "POST", url: "/bizsim/cases", headers: { "content-type": "application/json" } });
const res = { statusCode: 200, writeHead(c) { this.statusCode = c; }, end(b) { body = JSON.parse(b); } };
const handler = routes["/bizsim/cases"];
await handler(req, res);
console.log(JSON.stringify({ currentRun: body.currentRun, casesCount: body.cases?.length }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{"currentRun":null,"casesCount":1}`。

## 本该红的检查

`tests/lib/cockpit/cockpit-cases.e2e.mjs` 仅测试了休眠会话 `owner` 与存活会话 `binding` 的 `currentRun`，未测试存活会话仅凭 `state.session_id` (`source === 'owner'`) 拥有案件时 `POST /bizsim/cases` 的返回。

## 修复编组

- 编组: cluster (fix-cockpit-projection-and-route-parity)
- 共同契约: Cockpit 投影层（`projection.mjs`, `process.mjs`, `routes.mjs`）必须与真实运行状态、写入器权限及一致性格言严格对齐，消除假空闲、假阻塞与错位异常绑定。
- 同组: BUG-533-projection-hides-candidate-selection-after-build-alternatives, BUG-534-cases-route-drops-current-run-for-live-owner, BUG-535-process-marks-closed-unpublished-blocked-after-publish-fail, BUG-536-process-attaches-pevc-fail-to-completed-reviewed-phase, BUG-537-process-counts-non-object-verdict-json-as-seat

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/cockpit/cockpit-cases.e2e.mjs :: cases route returns currentRun for live session owning case without workingDirectory binding
- Boundary: unowned single-run workspace without binding still returns currentRun null for live sessions

## 红绿证据

- 先红: `node --test --test-name-pattern="cases route returns currentRun for live session owning case without workingDirectory binding" tests/lib/cockpit/cockpit-cases.e2e.mjs` -> AssertionError (`E2=1`)
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-534`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/cockpit/routes.mjs
+++ b/packages/bizsim-pack/src/cockpit/routes.mjs
@@ -247,7 +247,7 @@ async function casesRoute(ctx, req, res) {
         const resolved = resolveRunForSession(agent.session, { workingDirectory: service });
         // Only an explicit binding counts: the resolver's single-run fallback is a
         // projection convenience, and the project path alone must not mark a run.
-        if ((resolved?.source === 'binding' || resolved?.source === 'owner') && typeof resolved.run === 'string' && resolved.run !== '') {
+        if (resolved?.source === 'binding' && typeof resolved.run === 'string' && resolved.run !== '') {
           currentRun = resolved.run;
         }
       } else {
```

## 修复关联

- Change: `openspec/changes/archive/2026-12-05-fix-cockpit-projection-and-route-parity`
- Implementation: `packages/bizsim-pack/src/cockpit/routes.mjs` (`casesRoute`)
- Regression: `tests/lib/cockpit/cockpit-cases.e2e.mjs`
