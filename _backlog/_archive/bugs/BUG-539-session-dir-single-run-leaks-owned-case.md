---
status: 已修
opened: 2026-12-05
severity: P1
fix: fix-host-session-isolation-and-home-priority
family: none
review: agent
reviewed: 2026-12-05
reviewer: subagent:7f989fa8-5807-46ed-986d-005d1394a27d
review_note: backlog:prove-red RED->GREEN passed; subagent review PASS (commit 59c36998)
---

# BUG-539: resolveRunForSession single-run fallback leaks owned case ANSWERS and egress across sessions

## 症状

当项目工作区 `runs/` 下仅存在 1 个案件（`case-owned`）且其 `state.json.session_id` 已明确归属会话 `session-owner-1` 时，若用户在同工作区新建另一个未绑定案件的会话 `session-foreign-2`，`sessionDirectoryOf(ctx, agent)` 仍把 `session-foreign-2` 解析绑定到 `case-owned`，导致 `user-questions/request` 把旧案件的 `human/ANSWERS.json` 跨会话泄露注入给新会话，或错用旧案件的 egress 规则。

## 根因

`resolveRunForSession`（`packages/bizsim-pack/src/host/workspace.mjs`）在检查完 owner 匹配失败后（`state.session_id !== sessionId`），仍无条件落入 `if (runs.length === 1) return { run: runs[0], source: 'single' }`；而 `sessionDirectoryOf`（`packages/bizsim-pack/src/index.js`）以默认 `allowSingle = true` 调用它，未排除已有明确 `session_id` 他人归属的案件。

- Boundary：单案件工作区中尚未绑定任何 `session_id`（`session_id === null`）的案件仍可为新发起的 H0 会话提供解析；归属当前会话自身的案件正常匹配 `owner`。
- Falsification：若 `case-owned` 的 `state.session_id` 已属于 `session-owner-1` 时，另一会话 `session-foreign-2` 的 `sessionDirectoryOf` 返回 `null` 而不泄露旧案件 `human/ANSWERS.json`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { sessionDirectoryOf } from "./packages/bizsim-pack/src/index.js";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug539-"));
const ws = path.join(tmp, "ws"); const rd = path.join(ws, "runs/case-owned");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: rd, bpPath: bp, runType: "quick_review", question: "Q?" });
const st = readState(rd); st.session_id = "session-owner-1";
fs.writeFileSync(path.join(rd, "state.json"), JSON.stringify(st, null, 2));
const foreignDir = sessionDirectoryOf({ get: () => ({ get: () => ws }) }, { session: { id: "session-foreign-2", header: { id: "session-foreign-2", cwd: ws } } });
console.log(JSON.stringify({ foreignDir, leakedSameCase: fs.realpathSync(foreignDir) === fs.realpathSync(rd) }));
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{"foreignDir":".../ws/runs/case-owned","leakedSameCase":true}`。

## 本该红的检查

`tests/lib/host/host-workspace.spec.mjs` 仅用 `allowSingle: false` 验证了已绑定案件对新会话的隔离，未测试默认 `allowSingle = true`（`sessionDirectoryOf` 实际调用路径）下单案件已归属他人时的 `single` 兜底越权问题。

## 修复编组

- 编组: cluster (host-session-isolation-and-home-priority)
- 同簇: BUG-539, BUG-541

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/host/host-workspace.spec.mjs :: single-run fallback refuses owned case for foreign session while keeping unowned fallback
- Boundary: single-run fallback still resolves unowned runs and owning sessions when allowSingle is true

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="single-run fallback refuses owned case for foreign session while keeping unowned fallback" tests/lib/host/host-workspace.spec.mjs` -> AssertionError: returned `.../case-owned` instead of `undefined`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-539-session-dir-single-run-leaks-owned-case`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/host/workspace.mjs
+++ b/packages/bizsim-pack/src/host/workspace.mjs
@@ -88,18 +88,7 @@ export function resolveRunForSession(session, { workingDirectory = null, bound =
   if (!allowSingle) {
     return { error: 'no run bound to this session', runs };
   }
-  if (runs.length === 1) {
-    let owner = null;
-    try {
-      owner = sessionOwnerOf(runs[0]);
-    } catch {
-      return { error: 'single run state is unreadable; bind explicitly after inspection', runs };
-    }
-    if (owner && owner !== sessionId) {
-      return { error: 'single run is bound to another session; bind one with /bizsim/session/enter', runs };
-    }
-    return { run: runs[0], source: 'single' };
-  }
+  if (runs.length === 1) return { run: runs[0], source: 'single' };
   if (runs.length > 1) {
     return { error: 'multiple runs in this workspace; bind one with /bizsim/session/enter', runs };
   }
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-host-session-isolation-and-home-priority/proposal.md`
- `packages/bizsim-pack/src/host/workspace.mjs` (`resolveRunForSession`)
- `packages/bizsim-pack/src/host/session-link.mjs` (`installSessionLink`)
- `tests/lib/host/host-workspace.spec.mjs`
- `tests/lib/host/host-session-link.spec.mjs`
