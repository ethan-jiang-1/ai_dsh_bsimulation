# Tasks

## 1. 红测试先行（spec 车道）

- [x] 1.1 `tests/contracts/executive-language.spec.mjs`：新增 "model-produced surfaces follow the case delivery language in every persona prompt"（五 persona 枚举断言 + Lead 前案 locale 源 + reference 形状规则）——实现前必红（已实测）。

## 2. 实现

- [x] 2.1 五个 `preset.patch.yml` 语言句枚举模型产出面；Lead 加 `runs/_run-settings.json` locale 前案源。
- [x] 2.2 `COMMUNICATION.md` §1 新增 2b 形状规则；`start/SKILL.md` 第 3 步声明自第一条命令起生效。
- [x] 2.3 delta：`agent/orchestration` MODIFIED。
- [x] 2.4 `BSIM_SNAPSHOT_REFRESH=1` 刷 sidecar；`pnpm surface:record`；`pnpm test:census`；`pnpm test:spec` 绿。

## 3. 卡与本变更过门

- [x] 3.1 BUG-328 卡 `## 红绿证据` + 反向补丁、`## 修复关联`；`pnpm backlog:prove-red BUG-328-harness-actions-in-business-chat` 红→绿。
- [x] 3.2 Delivery Record 对账；`pnpm openspec:check` 绿。

## Sighting

- [x] 4.1 Real entry: 卡内 `## 症状` 抄录 2026-11-30 zh 会话 `对话` 页实况；修复后规则由冻结 sidecar 逐字钉住（replay 证明模型收到）。
- [x] 4.2 Falsifier: 反向补丁删 persona 枚举 → 契约用例红（prove-red RED）；恢复 → 绿。

## Delivery Record

- 失败类: 提示契约含糊（"面向用户的文字"未枚举模型产出面）＋ 前案无语言来源
- 选层理由: preset 行的最低证据是结构契约（testing.md "preset / skill / scaffold"）；语言枚举是 prompt 文本契约，executive-language 既有车道即其家；模型真的收到由 rung-5 冻结面（replay）承载
- 台阶: 2（preset 结构契约；rung-5 冻结面同步刷新）
- 外部行为: 五个 persona 的注入提示点名工具调用 description/步骤间叙述（Lead 另含思考与前案 locale）；COMMUNICATION 模板随 run 携带形状规则；宿主渲染行为零改动
- 影响面: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `packages/bizsim-pack/presets/analyst/preset.patch.yml`, `packages/bizsim-pack/presets/critic/preset.patch.yml`, `packages/bizsim-pack/presets/panelist/preset.patch.yml`, `packages/bizsim-pack/presets/validator/preset.patch.yml`, `packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`, `packages/bizsim-pack/presets/lead/skills/start/SKILL.md`, `snapshots/session/lead-short/system-prompt.expected.md`, `snapshots/surface/assembled.json`, `tests/contracts/executive-language.spec.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-328-harness-actions-in-business-chat.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: 实现前 `not ok 1 - model-produced surfaces follow the case delivery language in every persona prompt`（已实测）；实现后 executive-language 4/4、`pnpm test:spec` 全绿；`BSIM_SNAPSHOT_REFRESH=1` replay 重写 sidecar；`pnpm surface:record`（预算内）；`pnpm test:census`；`pnpm backlog:prove-red BUG-328-…` RED→GREEN
- 证据坐标: `tests/contracts/executive-language.spec.mjs :: model-produced surfaces follow the case delivery language in every persona prompt`；BUG-328 卡 `## 红绿证据`
- 先红检查: 实现前 `not ok 1`（`lead language rule must name tool-call descriptions`）
- 未执行的检查: live zh 会话的工具描述实跑——模型合规属 live 行为面，确定性证据只锁"模型收到该规则"；附件文件名形态与 transcript 默认档转 vendor-gap issue（无法在 pack 侧修）

## Deviation Register

- none: 范围与卡一致；(b) 半按差分定位转 issue 卡，卡内 `## 根因` 已记录拆分
