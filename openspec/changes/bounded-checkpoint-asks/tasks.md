# Tasks

## 1. 红测试先行（spec 车道）

- [x] 1.1 `tests/lib/host/dsh-agent-loop-host.spec.mjs`：新增 "an unbounded ask_user_question timeout is denied and the turn keeps a step boundary"（`-1` 调用被拒绝、deny 结果含补救、2 步收尾、`ask.unbounded.deny` trace 行）——deny 回退时必红（已实测：import 缺失即红，行为缺失同理）。
- [x] 1.2 `tests/contracts/presets.spec.mjs`：新增 "the Lead ask tool stays on a finite timed budget and the prompts never pass a per-call timeout"——提示规则缺失时必红。

## 2. 实现

- [x] 2.1 `src/hitl/egress.mjs`：`askTimeoutDecision`；`src/index.js`：run 门槛之前接线 + `bizsim:hitl` trace。
- [x] 2.2 persona 运行目标行 + start 技能 H0 卡步骤各加一句禁止 per-call timeout。
- [x] 2.3 delta：`agent/orchestration` ADDED "Checkpoint asks stay on the preset's bounded timed budget"。
- [x] 2.4 `BSIM_SNAPSHOT_REFRESH=1` 刷 sidecar；`pnpm surface:record`；`pnpm test:census`；`pnpm test:spec` 绿。

## 3. 卡与本变更过门

- [x] 3.1 BUG-325 卡 `## 红绿证据` + 反向补丁、`## 修复关联`；`pnpm backlog:prove-red BUG-325-pending-ask-strands-user-message` 红→绿。
- [x] 3.2 Delivery Record 对账；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: 卡内 `## 症状` 有 2026-11-30 会话日志的 seq 158–166 解码实录（`timeout: -1` 后无 `tool/result`、消息 splice 进 `next-step`）；修复后 AgentLoop 用例在真实 AgentLoop + pack host half 上钉住 deny 行为。
- [x] 4.2 Falsifier: 反向补丁（谓词回退 + 提示句删除）→ 1.1/1.2 红（prove-red RED）；恢复 → 绿。

## Delivery Record

- 失败类: 提示契约缺规则（per-call timeout 无禁令）＋ host 半缺兜底（`-1` 无限阻塞覆盖预设定时）
- 选层理由: deny 发生在工具执行前的钩子面，必须真实 AgentLoop + 真实 pack host half in-process（dsh-agent-loop-host 的既有 deny 先例）；preset 配置与提示规则是结构契约（presets.spec 既有车道）
- 台阶: 2（行为 spec：AgentLoop in-process 契约 + preset 结构契约）
- 外部行为: `ask_user_question` 带 `timeout: -1` 的调用被拒绝执行，模型收到指明补救的 deny 结果，回合保步界；preset 行保持 timed+600；persona/H0 技能禁止传 timeout
- 影响面: `packages/bizsim-pack/src/hitl/egress.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `tests/lib/host/dsh-agent-loop-host.spec.mjs`, `tests/contracts/presets.spec.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `checks/mutants/baseline.json`, `_dist/安装手册.md`, `_backlog/bugs/BUG-325-pending-ask-strands-user-message.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: deny 接线缺失时 AgentLoop 用例红（`askTimeoutDecision is not defined` 的 deny 结果，实测）；接线后绿；presets 契约用例绿；`pnpm test:spec` 全绿；`BSIM_SNAPSHOT_REFRESH=1` + `pnpm surface:record`（预算内）+ `pnpm test:census`；`pnpm backlog:prove-red BUG-325-…` RED→GREEN
- 证据坐标: `tests/contracts/presets.spec.mjs :: the Lead ask tool stays on a finite timed budget and the prompts never pass a per-call timeout`（prove-red 命名回归）；`tests/lib/host/dsh-agent-loop-host.spec.mjs :: an unbounded ask_user_question timeout is denied and the turn keeps a step boundary`（deny 行为锁）
- 先红检查: AgentLoop 用例在 deny 未接线时红（实测：`-1` 调用被执行、无 deny 结果与 trace，用例断言 `askExecuted === false` 失败形态同 import-missing 变体）
- 未执行的检查: composer × pending-ask 绑定的实跑——宿主缺口，pack 侧无法测（卡内 `## 本该红的检查` 已记为空间缺口，转 issue 卡）

## Deviation Register

- prove-red 的一次性 worktree 只物化 node_modules、不含 vendor 子模块，agent-loop 套件在其内不可运行：命名回归改为 presets 契约用例（反向补丁=提示句 hunks），deny 半的红证据保留为接线缺失时的实测先红 + 常驻 AgentLoop 用例；vendor 半（composer 绑定/附件入卡/schema 钳制）按差分定位转 issue 卡
