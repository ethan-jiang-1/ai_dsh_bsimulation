# Proposal: start-new-first-screen

## Why

2026-10-31 的 L4 五项代理走查（research `2026-10-30-live-observations` §6）第 1 项未过：管理者打开
`新建推演` 时只看到字段标签（决策问题 / 案件短名 / 商业计划 / 材料敏感度 / 创建并开始），30 秒内
答不出「它评估什么、需要什么、交付什么、谁拍板」。第 3 项也缺一句「什么算合格材料」：问题或 BP
为空时提交按钮直接 `disabled`，没有任何说明；`cases.empty` 只有「还没有案件工作区」。

这不是审美问题：产品定义 P1 明确把「Start/New 首屏定位、例子、输入三层、输出承诺、非目标」列为
首屏要求，而 `client.js` 的 `new.*` / `cases.*` 字典里没有这些句子。缺口是结构性的，代理与真人
评审都会卡在同一处。

## What Changes

- 新案件表单在字段之前增加一段任务陈述：评估什么（已有业务方案里的一个具体决策）、需要什么
  （一个决策问题 + 可读商业计划）、交付什么（决策简报 + 一页纸 FINAL，带出处）、谁拍板（你，
  系统只给建议）、非目标（不做预测、不代替专业签字、不自动采纳）。
- 问题或商业计划为空时，表单在动作区上方点名还缺哪一项；提交按钮保持不可用。
- 案件空态复用同一句任务陈述，让「还没有案件工作区」的第一屏也能读到定位。
- 中英字典同步新增 6 个键；`secret` / `restricted` / `mixed` / 超限 / 读取失败的解释保持不变。
- 明确不做：不新增字段、路由、Host 请求或状态；不改表单布局结构；不改任何运行协议。

## Capabilities

### New Capabilities

- none: 复用既有 `cockpit` 能力

### Modified Capabilities

- `cockpit`: 新增两条 requirement——new-simulation 入口先陈述任务；被阻断的提交点名缺失输入

## Impact

- Owner files: `packages/bizsim-pack/src/client/client.js`（`NewCaseForm`、`NewCaseTab`、`Cases` 空态、zh/en 字典）、`tests/contracts/cockpit-client.test.mjs`、`docs/spec-trace.md`
- Compatibility: 纯客户端文案与提示；不改变 Host 路由、请求体、状态文件或已有校验顺序；既有 `secret` 阻断行为不变
- Acceptance: 渲染出的新案件表单含四问与非目标；问题或 BP 为空时点名缺项且提交不可用；两套字典键一致；`pnpm verify` / `pnpm test` / `pnpm openspec:check` 全绿

## Decomposition

- source_issue: `2026-10-31-start-new-first-screen`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 一个 cockpit 面、两条相邻 requirement，共享同一份文案键与同一组渲染测试
- not_split_because: 任务陈述与缺项提示都在 `NewCaseForm` 同一段渲染里，拆开会让两者各说各话；不涉及 Host 或状态
- landing_order: `start-new-first-screen`

## Change Focus

- primary owner: `NewCaseForm` in `packages/bizsim-pack/src/client/client.js`
- seam: ui
- bounded question: 管理者在输入之前能否用一句话说清这件事评估什么、交付什么、谁拍板？
- adjacent contracts: `cockpit` new-simulation entry preflight（敏感度/大小/存储披露）、cases home 空态
- evidence seam: `tests/contracts/cockpit-client.test.mjs` 渲染断言；`probes/e2e/cockpit-shot.mjs --view new` 的真实首屏截图
- not in scope: 新字段、新路由、Host 契约、运行协议、布局改版
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `NewCaseForm` 渲染 + zh/en 字典键
- discovery entry: `新建推演` 侧栏标签（Start/Cases 同一入口）
- earliest capture layer: 首屏渲染即陈述，不依赖 H0 对话或跑完一轮
