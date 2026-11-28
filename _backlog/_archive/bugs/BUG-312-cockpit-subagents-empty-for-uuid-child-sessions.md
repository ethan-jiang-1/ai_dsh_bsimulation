---
status: 已修
opened: 2026-11-28
severity: P1
fix: bare-uuid-subagent-session-discovery
review: agent
reviewed: 2026-11-28
reviewer: subagent:7d4bdc54-b6b7-4052-8952-275d3d1843ae
review_note: backlog:prove-red BUG-312-cockpit-subagents-empty-for-uuid-child-sessions RED then GREEN (tests/lib/evidence/session-log.spec.mjs :: listChildSubagents and process projection discover bare-UUID DSH subagent sessions)
---

# BUG-312: listChildSubagents 仅接受 session- 前缀导致 Cockpit Process 漏检全部真实 DSH 子代理会话

## 症状

在 2026-11-28 实跑的 `case-overseas-expansion` 案例中，Lead 会话 `<lead-session-id>` 共真实派发并运行了 **9 个子代理会话**（位于 `runtime/harness-home/sessions/--Users-bowhead-Documents-deepseek-harness-default-workspace--/` 下），目录名均为 DSH 原生 UUID（无 `session-` 前缀）：
- `1dfe8a0e-c79c-4e65-94b6-527b7a532a90`（`analyst` | Finance lens analysis）
- `438c800d-c225-44fb-81b5-8287c6e99415`（`analyst` | Delivery capacity and compliance lens）
- `bce31f8d-7397-45a9-88e7-cbf4ca49ec85`（`analyst` | Market and channel lens）
- `d68c1cf7-e38c-4203-be37-89ffd5e03e87`（`critic` | Red team the analysis）
- `c5246529-5c77-43a9-b009-c927e5ba8ccf`（`panelist` | Panel: independent risk lens）
- `5e1ead3c-437e-4ee6-9824-c78c4a47cdfe`（`panelist` | Panel: CFO lens）
- `0df8f5a8-5970-4463-a8a4-479b6e23ff91`（`panelist` | Panel: sales channel lens）
- `f6761ec0-570c-4be5-98c5-23994a1847f9`（`validator` | PEV-A validation iter-1）
- `77d549fe-2627-47ed-8c0f-bac0a694d251`（`validator` | PEV-A validation iter-2）

`bsim check --gate trace` 与 `logs/session-summary.json` 均能正确识别这 9 个子代理（`PASS trace (child sessions: 9)`，`childSessions` 长度 9）。
但以下接口对同一案例返回**完全为空**：
1. 实测 `GET http://127.0.0.1:3132/bizsim/projection?run=~/Documents/deepseek-harness/default-workspace/runs/case-overseas-expansion&detail=process` 返回 `"subagents": []`。
2. 直接在 `DSH_HOME=runtime/harness-home` 下调用 `listChildSubagents("<lead-session-id>", { sessionsDir: "runtime/harness-home/sessions" })` 返回 `[]`。

## 根因

触发条件：真实 DSH 运行时通过 `@deepseek-ai/dsh-tool-subagent` 生成子代理会话，其会话 ID 与会话日志目录名采用**裸 UUID**（如 `77d549fe-2627-47ed-8c0f-bac0a694d251`），不带 `session-` 前缀；而根会话才使用 `session-<uuid>`。

机制：
1. `packages/bizsim-pack/src/lib/session-log.mjs` 中的 `SESSION_ID` 正则硬编码为 `/^session-[A-Za-z0-9-]+$/`，`validSessionId` 依赖该正则；进而 `scanSessionCandidates`、`listChildSubagents`、`findSessionDir`、`hasSessionLog` 全部将裸 UUID 子代理目录当作无效会话名静默跳过。
2. `packages/bizsim-pack/src/cockpit/process.mjs` 的 `readSubagents` 依赖 `listChildSubagents` 与 `hasSessionLog`（而非 `trace.mjs` 的 `childSessionsForRun`），导致 Cockpit Process 视图永远显示 0 个子代理。
3. 相比之下，`packages/bizsim-pack/src/lib/trace.mjs` 中的 `findWorkspaceSessions` 和 `childSessionsForRun` 直接枚举目录并检查 `session.v4.jsonl(.zstd)` 及事件头中的 `origin === 'subagent'` 与 `parentSession`，不要求 `session-` 前缀，从而与 `session-log.mjs` 产生事实源分裂。
4. 同类隐患存在于 `packages/bizsim-pack/src/lib/gates/pev.mjs`（`checkValidatorEvidence`）：其校验 `validated_by` 字段时只接受 `'validator'` 或 `/^session-/`，若未来记录真实 validator 子代理的裸 UUID 会话 ID，会被该门禁误拒。

边界条件：
- 路径穿越与非法字符拦截必须继续 fail-closed（禁止 `.`、`..`、`/`、空格、符号链接及任意非 `session-<id>` 且非标准 UUID 的目录名）。
- 仅在 `session-log.mjs`（`isSessionId`）及 `pev.mjs`（`checkValidatorEvidence`）中统一接受合法的裸 UUID 或 `session-<id>` 格式，不能把 `logs/` 或普通隐藏目录当成会话目录。

证伪（Falsifier）：在 `session-log.mjs` 中还原仅允许 `/^session-[A-Za-z0-9-]+$/` 的判断，新增永久回归测试必须立即变红。

## 复现

1. 在临时目录 `<root>/<group>/77d549fe-2627-47ed-8c0f-bac0a694d251/session.v4.jsonl` 写入合法 DSH v4 子代理首行与描述符：
   - `{"type":"session","version":4,"id":"77d549fe-2627-47ed-8c0f-bac0a694d251","cwd":"/tmp/ws","origin":"subagent","parentSession":"session-lead-1","delegationDepth":1,"agentPreset":"validator"}`
   - `{"type":"subagent/descriptor","seq":1,"data":{"label":"PEV-A validation iter-2","mode":"continuable"}}`
2. 调用 `listChildSubagents('session-lead-1', { sessionsDir: root })`（来自 `packages/bizsim-pack/src/lib/session-log.mjs`）。
3. 观察返回 `[]`（预期应返回 1 条 `sessionId: "77d549fe-2627-47ed-8c0f-bac0a694d251"`）；或直接用 `runtime/harness-home` 查询 `case-overseas-expansion` 的 `detail=process`。

## 本该红的检查

空间与真实数据面：既有 `listChildSubagents` 与 `cockpit-process` 测试均手造了 `session-child-1` 形式的假 ID，未对齐真实 DSH 子代理在 `sessions/<group>/<uuid>/` 落盘的命名格式。

## 修复编组

- 编组: solo
- 共同契约: DSH 会话 ID（根会话 `session-<id>` 与子代理裸 UUID）的统一识别与路径安全边界（`session-log.mjs` 及同类 `pev.mjs` 校验点）

## 修好判据

- 永久回归: `tests/lib/evidence/session-log.spec.mjs` :: `listChildSubagents and process projection discover bare-UUID DSH subagent sessions`
- 必须保持绿色的边界：`session-<id>` 格式继续正常解析；含 `..`、`/`、`.`、符号链接或无 `session.v4.jsonl(.zstd)` 的目录仍被安全拒绝/跳过；`checkValidatorEvidence` 兼容真实 `validator` 裸 UUID 子会话 ID 且仍拒绝非 validator 子会话 ID。

## 红绿证据

- 先红: `node --test --test-name-pattern="listChildSubagents and process projection discover bare-UUID DSH subagent sessions" tests/lib/evidence/session-log.spec.mjs` -> `AssertionError: null !== '.../77d549fe-2627-47ed-8c0f-bac0a694d251'`（`pev-contract.e2e.mjs` 同先红：`validated_by 77d549fe-... must be validator or a validator child session id`）
- 后绿: 同一命令 -> pass（58/58 pass across `session-log.spec.mjs`, `cockpit-process.spec.mjs`, `pev-contract.e2e.mjs`, `module-surface.spec.mjs`, `case-boundaries.e2e.mjs`）
- 变异: `pnpm backlog:prove-red BUG-312-cockpit-subagents-empty-for-uuid-child-sessions`

```diff
diff --git a/packages/bizsim-pack/src/lib/gates/pev.mjs b/packages/bizsim-pack/src/lib/gates/pev.mjs
index 7f93f411..af0493b5 100644
--- a/packages/bizsim-pack/src/lib/gates/pev.mjs
+++ a/packages/bizsim-pack/src/lib/gates/pev.mjs
@@ -3,7 +3,6 @@ import { planDigest } from '../digest.mjs';
 import { comparisonSet } from '../decisions.mjs';
 import { caseFiles } from '../read.mjs';
 import { childSessionsForRun } from '../trace.mjs';
-import { isSessionId } from '../session-log.mjs';
 import { headerValue, sectionBody, sectionTable } from '../md.mjs';
 import { readState } from '../state.mjs';
 import { iterationNumber } from '../decisions.mjs';
@@ -199,7 +198,7 @@ function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes })
   const validatedBy = headerValue(validate, 'validated_by');
   if (!validatedBy) {
     errors.push(`${rel}: VALIDATE.md missing validated_by`);
-  } else if (validatedBy !== 'validator' && !isSessionId(validatedBy)) {
+  } else if (validatedBy !== 'validator' && !/^session-/.test(validatedBy)) {
     errors.push(`${rel}: VALIDATE.md validated_by ${validatedBy} must be validator or a validator child session id`);
   }
   if (!process.env.DSH_HOME) {
@@ -211,7 +210,7 @@ function checkValidatorEvidence(validate, { state, runDir, rel, errors, notes })
     const validators = children.filter((child) => child.agentPreset === 'validator');
     if (validators.some((child) => child.unavailable)) errors.push(`${rel}: validator child session unavailable`);
     if (validators.length === 0) errors.push(`${rel}: no validator child session for this run`);
-    else if (validatedBy && isSessionId(validatedBy) && !validators.some((child) => child.id === validatedBy)) {
+    else if (validatedBy && /^session-/.test(validatedBy) && !validators.some((child) => child.id === validatedBy)) {
       errors.push(`${rel}: validated_by ${validatedBy} is not a validator child`);
     }
   }
diff --git a/packages/bizsim-pack/src/lib/session-log.mjs b/packages/bizsim-pack/src/lib/session-log.mjs
index 1670220a..f7d65127 100644
--- a/packages/bizsim-pack/src/lib/session-log.mjs
+++ b/packages/bizsim-pack/src/lib/session-log.mjs
@@ -11,7 +11,6 @@ export const LOG_CANDIDATES = SUPPORTED_GENERATIONS.flatMap((generation) => [
   `session.${generation}.jsonl`,
 ]);
 const SESSION_ID = /^session-[A-Za-z0-9-]+$/;
-const UUID_SESSION_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
 const LOG_NAME = /^session\.(v\d+)\.jsonl(?:\.zstd)?$/;
 
 /** A file name that is a DSH session log (the case tree must never carry one). */
@@ -19,9 +18,8 @@ export function isSessionLogName(name) {
   return LOG_NAME.test(String(name));
 }
 
-/** True for a DSH root (`session-*`) or child subagent (bare UUID) session id. */
-export function isSessionId(sessionId) {
-  return typeof sessionId === 'string' && (SESSION_ID.test(sessionId) || UUID_SESSION_ID.test(sessionId));
+function validSessionId(sessionId) {
+  return typeof sessionId === 'string' && SESSION_ID.test(sessionId);
 }
 
 export function sessionsRoot() {
@@ -31,7 +29,7 @@ export function sessionsRoot() {
 }
 
 export function findSessionDir(sessionId, root = sessionsRoot()) {
-  if (!isSessionId(sessionId) || !fs.existsSync(root)) return null;
+  if (!validSessionId(sessionId) || !fs.existsSync(root)) return null;
   for (const group of fs.readdirSync(root)) {
     const dir = path.join(root, group, sessionId);
     if (!fs.existsSync(dir) || !insidePath(root, dir)) continue;
@@ -445,9 +443,9 @@ function realChildDirs(dir) {
 function scanSessionCandidates(root) {
   const out = [];
   for (const level1 of realChildDirs(root)) {
-    if (isSessionId(level1.name)) out.push(level1);
+    if (validSessionId(level1.name)) out.push(level1);
     for (const level2 of realChildDirs(level1.dir)) {
-      if (isSessionId(level2.name)) out.push(level2);
+      if (validSessionId(level2.name)) out.push(level2);
     }
   }
   return out;
```

## 修复关联

- 修复变更：`bare-uuid-subagent-session-discovery`
- 核心路径：`packages/bizsim-pack/src/lib/session-log.mjs`、`packages/bizsim-pack/src/lib/gates/pev.mjs`、`tests/contracts/module-surface.spec.mjs`、`tests/lib/evidence/session-log.spec.mjs`、`tests/lib/gates/pev-contract.e2e.mjs`。
- 同类扫描：`trace.mjs`（`findWorkspaceSessions`/`childSessionsForRun`）已不限制 `session-` 前缀；`attachSession` 仅服务根 Lead 会话（`session-<id>`），保持不变。
- 实跑证据：`runtime/harness-home/sessions/<group>/` 下 9 个裸 UUID 子会话目录。
