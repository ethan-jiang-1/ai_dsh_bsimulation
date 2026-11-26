---
status: 调查中
opened: 2026-11-27
severity: P2
fix: none
---

# BUG-297: ProcessTab 子代理对话跳转依赖 d.subagents/steps 字段但服务端从未下发成死代码

## 症状

在 `ProcessTab` 中设计了「子代理对话」区块（[process.mjs](../../packages/bizsim-pack/src/client/surfaces/process.mjs#L11-L26)），用于让用户点击跳转到只读子代理会话记录（`dsh-resource://subagentchat/session/...`）。但无论实际推演或夹具中在 `state.json` 或步骤数据里如何存在子代理信息，该区块在真实 `ProcessTab` 中永远不会渲染。

## 根因

- **Trigger → Mechanism → Symptom**: 客户端 `packages/bizsim-pack/src/client/surfaces/process.mjs` 中的 `collectSubagents(d)` 从 `/bizsim/projection?...&detail=process` 返回的 `d` 上读取 `d.subagents` 数组以及 `d.steps[].subagentSessionId`。但排查服务端 `packages/bizsim-pack/src/cockpit/process.mjs` 的 `buildProcessDetail(runDir, state)` 可确认，返回体里只有 `{ schema, phases, gates, verdicts, pev, hitl, checks, scope, truncated, errors }`，**既没有 `subagents` 字段也没有 `steps` 字段（阶段字段叫 `phases`）**。全局搜索整个代码库也仅有 `surfaces/process.mjs` 引用了这两个字段，导致整条交互链是服务端未接通的死路径。
- **Adjacent boundaries**: 需核清协议/状态字段实际由哪一步记录子代理会话 ID（若尚未有持久化来源，需定义在 `state.json`/ledger 还是先去掉死路径，不得伪造不存在的 sessionId 致 `subagentchat://` 报错）。
- **Falsifiable observation**: 让真实带子代理跑完一案或夹具写入约定的子代理记录字段，观察 `/bizsim/projection?detail=process` JSON 是否包含非空子代理条目且页面出现并能点击打开 `dsh-resource://subagentchat/session/...`。

## 复现

1. 对任意含子代理信息的 `state.json` 案件发起 `GET /bizsim/projection?run=<run>&detail=process`。
2. 观察响应 JSON 无 `subagents` 且无 `steps`；真机界面中 [runtime/e2e/audit-r2/wave2a/report.json] `B3` 测得 `subBtns: []`。

## 本该红的检查

- 前期测试仅在单元测试里给 `processDocument` 直接喂入手动构造的 mock 对象 `{ subagents: [...] }`，从未将真实服务端 `buildProcessDetail(runDir, state)` 的输出端到端串联进 `processDocument` 校验契约一致性。

## 修复编组

- 编组: solo
- 不并组: 属于服务端 `buildProcessDetail` 与客户端 `ProcessTab` 子代理数据契约对齐。

## 修好判据

- 确定并打通服务端 `buildProcessDetail` 对子代理 session 的真实采集（或明确退役未落地的死契约），通过一条端到端测试从真实 `buildProcessDetail` 输出直喂 `processDocument` 验证渲染与资源地址正确。
- 永久回归: `tests/contracts/cockpit-documents.spec.mjs` :: `buildProcessDetail and ProcessTab share the exact subagents contract shape`

## 红绿证据

- 待修复阶段补齐。

## 修复关联

- `packages/bizsim-pack/src/cockpit/process.mjs`（`buildProcessDetail`）
- `packages/bizsim-pack/src/client/surfaces/process.mjs`（`collectSubagents`、`ProcessTab`、`subagentChatAddress`）
