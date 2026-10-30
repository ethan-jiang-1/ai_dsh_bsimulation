# Issue: Start/New 首屏没有任务定位 — 管理者说不出它评估什么、交付什么、谁拍板

> 立卡: 2026-10-31 | 状态: 已结 | 类型: Feature

> 来由：2026-10-31 的 L4 五项代理走查（research `2026-10-30-live-observations` §6）第 1 项未过：
> 新建推演只有字段标签，没有任务定位、输出承诺与拍板人；第 3 项也缺「什么算合格输入」。
> 这是结构性的：`client.js` 的 `new.*` / `cases.*` 文案里没有这些句子。

## 问题与期望结果

管理者打开 BizSim 时，看到的第一个界面是「新建推演」表单：决策问题、案件短名、商业计划、敏感度、
「创建并开始」。他能填，但 30 秒内答不出：

- 它评估什么？——一个已有经营方案里的具体决策，不是整份 BP 的泛泛评价；
- 它需要什么？——一个决策问题 + 可读的商业计划；
- 它交付什么？——决策简报与一页纸 FINAL（带出处），不是一段聊天；
- 谁拍板？——你；系统只给建议，不代替你采纳。

第 3 项（解释为什么被拒/缺什么仍可继续）同样缺一句「什么算合格材料」：表单只把空字段留在那里，
点「创建并开始」没有任何提示。

期望：首屏在不增加字段的前提下把这四问答出来，并在不能提交时点名缺什么；非目标（不做预测、
不代替专业签字、不自动采纳）一句话说清。范围只限文案与提示，不新增路由、状态或字段。

## 当前情况

- `packages/bizsim-pack/src/client/client.js` 的 `new.*` 字典只有字段标签与校验消息
  （`new.question` / `new.bp` / `new.storageNote` / `new.secretBlocked` 等），没有任务定位、输出承诺、
  拍板人、非目标；`cases.empty` 也只有「还没有案件工作区」。
- 真实页面：`runtime/e2e/new-1280.png`（表单）、`new-submit-1280.png`（空表单提交无提示）、
  `cases-1280.png`（案件列表）。
- 表单的提交按钮在问题或 BP 为空时 `disabled`，但没有说明为什么；`secret` / `mixed` / `tooLarge`
  的解释只在选择敏感度或提交后才出现。
- P1（research `product-definition` §9）要求「Start/New 首屏定位、例子、输入三层、输出承诺、非目标、
  Decision Review 默认」，其中除 Decision Review 默认外均未实现。

## 已决问题（2026-10-31）

- **只改首屏文案与提示**：一个 `cockpit` change，加 6 条双语文案键 + 首屏任务块 + 缺项提示；
  不改字段、路由、Host 契约、状态。
- **验收以可观察文本为准**：渲染出的新案件表单必须包含任务、交付物、拍板人、非目标；问题或 BP
  为空时必须点名缺哪一项。

## 下一步

1. 建 change `start-new-first-screen`（capability: `cockpit`，2 条 ADDED requirement）；
2. 先写契约测试（渲染新案件表单，断言四问与缺项提示）；
3. 再改 `client.js`：任务块、缺项提示、cases 空态同一句定位；
4. 跑 `pnpm verify` / `pnpm test` / `pnpm openspec:check`，归档并关卡；
5. 用 `probes/e2e/cockpit-shot.mjs --view new` 重拍首屏，代理重跑 5 项走查，再交真人。

## 方案与取舍

- **首屏任务块（已选）**：在字段上方放三行（评估什么 / 需要与交付 / 非目标），复用 `bsim-note` 样式。
  取舍：首屏变长，但四问不靠滚动；不改布局结构。
- **只把缺项写进 placeholder**：不选——placeholder 会随输入消失，读不到「为什么不能提交」。
- **靠 H0 对话里解释**：不选——L4 要的是进入前 30 秒就能说清楚，而不是跑一轮之后。
- **新增独立“关于”页面**：不选——第二个入口与第二份文案，违反单一入口。

## 验收标准

- 新案件表单首屏（无输入时）渲染出：评估什么、需要什么、交付什么、谁拍板、非目标各一句；中英字典都有对应键。
- 问题或商业计划为空时，首屏点明还缺哪一项（不依赖 placeholder），且提交按钮仍不可用。
- 敏感度 `secret` 的阻断解释仍只在提交时出现（保持既有行为）。
- cases 空态复用同一句定位（还没有案件工作区时也能读到）。
- `pnpm verify`、`pnpm test`、`pnpm openspec:check` 全绿；不改变任何 Host/路由/状态行为。

## Change map

- change_count: 1
- changes: `start-new-first-screen`
- why_this_many: 一个 cockpit 面、两条相邻 requirement（任务陈述、缺项提示），共享同一份文案键与同一组渲染测试。
- not_split_because: 两块都在 `NewCaseForm` 的同一段渲染里，拆开会让「四问」与「缺什么」各自漂移；不涉及 Host 或状态。
- landing_order: `start-new-first-screen`

## 落地关联

- change: `start-new-first-screen` (archived 2026-10-31)
