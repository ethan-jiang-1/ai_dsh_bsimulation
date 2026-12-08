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

# BUG-541: session-log configuredHome prioritizes BSIM_HOME over DSH_HOME breaking installSessionLink

## 症状

当环境中同时设置 `DSH_HOME`（真实运行宿主 home）与残留的 `BSIM_HOME` 时，宿主侧 `installSessionLink`（以及 `bsim trace`、`checkTrace`、`checkPev`、`readSubagents`）会错误地去 `$BSIM_HOME/sessions` 查找会话日志并报 `session log not found`，导致 `state.json.session_id` 保持为 `null`、子代理视图与发布对账全部失效。

## 根因

`configuredHome`（`packages/bizsim-pack/src/lib/session-log.mjs`）写为 `(process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim()`，把 `BSIM_HOME` 排在 `DSH_HOME` 之前，与仓库内其他宿主优先级契约（`paths.mjs`、`new-case.mjs`、`default-workspace.mjs` 均以 `DSH_HOME` 优先于环境 `BSIM_HOME`）相反。

- Boundary：仅设置 `BSIM_HOME` 而未设置 `DSH_HOME` 时仍回退读取 `BSIM_HOME`；在已启动 DSH 宿主中 `DSH_HOME` 必须优先。
- Falsification：若同时设置 `DSH_HOME=<active>` 与 `BSIM_HOME=<stale>` 时 `installSessionLink` 仍能在 `$DSH_HOME/sessions` 查到日志并成功写入 `session_id`，则此卡不成立。

## 复现

```sh
node --input-type=module -e '
import fs from "node:fs"; import os from "node:os"; import path from "node:path";
import { initRun } from "./packages/bizsim-pack/src/lib/init.mjs";
import { readState } from "./packages/bizsim-pack/src/lib/state.mjs";
import { installSessionLink } from "./packages/bizsim-pack/src/host/session-link.mjs";
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "bug541-"));
const dshHome = path.join(tmp, "dsh-home"); const staleHome = path.join(tmp, "stale-bsim");
const ws = path.join(tmp, "ws"); const rd = path.join(ws, "runs/case-link");
const bp = path.join(tmp, "bp.md"); fs.writeFileSync(bp, "# BP\nQ\n");
initRun({ runDir: rd, bpPath: bp, runType: "quick_review", question: "Q?" });
fs.mkdirSync(path.join(dshHome, "sessions/g/session-link-4"), { recursive: true });
fs.mkdirSync(staleHome, { recursive: true });
fs.writeFileSync(path.join(dshHome, "sessions/g/session-link-4/session.v4.jsonl"), JSON.stringify({ type: "session/start", data: { id: "session-link-4", cwd: ws } }) + "\n");
process.env.DSH_HOME = dshHome; process.env.BSIM_HOME = staleHome;
let evFn = null; const logs = [];
installSessionLink({ on: (_e, fn) => { evFn = fn; return () => {}; }, logger: { warn: (m) => logs.push(m) }, get: () => null });
evFn({ header: { id: "session-link-4", cwd: ws, agentPreset: "lead" } }, { type: "working-directory/change", data: { cwd: rd } });
console.log(JSON.stringify({ sessionId: readState(rd).session_id, logs }));
delete process.env.DSH_HOME; delete process.env.BSIM_HOME;
fs.rmSync(tmp, { recursive: true, force: true });
'
```

实测输出：`{"sessionId":null,"logs":["bizsim: session link pending (session log not found under .../stale-bsim/sessions for session-link-4...)"]}`。

## 本该红的检查

`tests/lib/evidence/session-log.spec.mjs` 仅测试了单一 `BSIM_HOME`（`DSH_HOME=''`）或单一 `DSH_HOME`，未测试两者同时存在且指向不同目录时 `session-log.mjs`、`gates/pev.mjs`、`trajectory-diagnose.mjs` 的宿主优先级。

## 修复编组

- 编组: cluster (host-session-isolation-and-home-priority)
- 同簇: BUG-539, BUG-541

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: tests/lib/evidence/session-log.spec.mjs :: DSH_HOME outranks ambient BSIM_HOME across session lookup, pev gate, and trajectory diagnosis
- Boundary: BSIM_HOME without DSH_HOME continues to resolve session logs and PEV evidence

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="DSH_HOME outranks ambient BSIM_HOME across session lookup, pev gate, and trajectory diagnosis" tests/lib/evidence/session-log.spec.mjs` -> AssertionError: resolved `.../bsim-stale-home/sessions` instead of `.../dsh-active-home/sessions`
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red BUG-541-session-log-bsim-home-overrides-dsh-home`（反向补丁见下）

```diff
--- a/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ b/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -274,7 +274,7 @@ function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes, l
   } else if (validatedBy !== 'validator' && !isSessionId(validatedBy)) {
     errors.push(`${rel}: VALIDATE.md validated_by ${validatedBy} must be validator or a validator child session id`);
   }
-  const configuredHome = (process.env.DSH_HOME || '').trim() || (process.env.BSIM_HOME || '').trim();
+  const configuredHome = (process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim();
   if (!configuredHome) {
     notes.push('validator child evidence unavailable: DSH_HOME unset');
   } else if (!state?.session_id) {
--- a/packages/bizsim-pack/src/lib/paths.mjs
+++ b/packages/bizsim-pack/src/lib/paths.mjs
@@ -205,7 +205,7 @@ export function portableCaseText(runDir, text) {
 
 /** The explicitly configured DSH home, or null when the caller did not set one. */
 function dshHome() {
-  const raw = (process.env.DSH_HOME || '').trim() || (process.env.BSIM_HOME || '').trim();
+  const raw = (process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim();
   return raw === '' ? null : path.resolve(raw);
 }
 
--- a/packages/bizsim-pack/src/lib/session-log.mjs
+++ b/packages/bizsim-pack/src/lib/session-log.mjs
@@ -25,7 +25,7 @@ export function isSessionId(sessionId) {
 }
 
 function configuredHome() {
-  return (process.env.DSH_HOME || '').trim() || (process.env.BSIM_HOME || '').trim();
+  return (process.env.BSIM_HOME || '').trim() || (process.env.DSH_HOME || '').trim();
 }
 
 function isProbeFsError(error) {
--- a/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs
+++ b/packages/bizsim-pack/src/lib/trajectory-diagnose.mjs
@@ -680,7 +680,7 @@ export function diagnoseRun(runDir, options = {}) {
   const resolvedRun = path.resolve(runDir);
   const state = readState(resolvedRun);
   const home = options.home
-    ?? (String(process.env.DSH_HOME ?? '').trim() || String(process.env.BSIM_HOME ?? '').trim() || null);
+    ?? (String(process.env.BSIM_HOME ?? '').trim() || String(process.env.DSH_HOME ?? '').trim() || null);
   const sessionsDir = home ? path.join(path.resolve(home), 'sessions') : null;
   const tree = state.session_id && sessionsDir
     ? loadBucketTree(state.session_id, sessionsDir)
```

## 修复关联

- `openspec/changes/archive/2026-12-05-fix-host-session-isolation-and-home-priority/proposal.md`
- `packages/bizsim-pack/src/lib/session-log.mjs` (`configuredHome`)
- `packages/bizsim-pack/src/lib/gates/pev.mjs` (`checkValidatorEvidence`)
- `packages/bizsim-pack/src/lib/paths.mjs` (`dshHome`)
- `packages/bizsim-pack/src/lib/trajectory-diagnose.mjs` (`diagnoseRun`)
- Deliberately unchanged: `packages/bizsim-pack/scripts/bsim/env.mjs` (`resolveHome`, CLI setup precedence `BSIM_HOME > DSH_HOME` tested in `tests/installation/home-resolution.spec.mjs`)
- `tests/lib/evidence/session-log.spec.mjs`
