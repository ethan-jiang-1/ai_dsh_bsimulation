---
status: 调查中
opened: 2026-11-28
severity: P1
fix: none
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
- 路径穿越与非法字符拦截必须继续 fail-closed（禁止 `.`、`..`、`/`、空格、符号链接及任意非 `[A-Za-z0-9-]+` 目录名）。
- 仅在 `scanSessionCandidates` / `listChildSubagents` / `findSessionDir` / `hasSessionLog` / `checkValidatorEvidence` 中接受合法的裸 UUID 或 `session-<id>` 格式，不能因为放宽正则而把 `logs/` 或普通隐藏目录当成会话目录。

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

- 永久回归: `tests/lib/evidence/session-log.spec.mjs`（联动 `tests/lib/cockpit/cockpit-process.spec.mjs`）:: `listChildSubagents and process projection discover bare-UUID DSH subagent sessions`
- 必须保持绿色的边界：`session-<id>` 格式继续正常解析；含 `..`、`/`、`.`、符号链接或无 `session.v4.jsonl(.zstd)` 的目录仍被安全拒绝/跳过；`checkValidatorEvidence` 兼容真实 `validator` 裸 UUID 子会话 ID 且仍拒绝非 validator 子会话 ID。

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

- 待修路径：`packages/bizsim-pack/src/lib/session-log.mjs`、`packages/bizsim-pack/src/cockpit/process.mjs`、`packages/bizsim-pack/src/lib/gates/pev.mjs`、`packages/bizsim-pack/src/lib/trace.mjs`。
- 实跑证据：`runtime/harness-home/sessions/--Users-bowhead-Documents-deepseek-harness-default-workspace--/` 下 9 个裸 UUID 子会话目录。
