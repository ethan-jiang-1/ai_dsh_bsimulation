# Issue: 决策简报应显示 ask 的真实选项
> 立卡: 2026-10-24 | 状态: 已结 | 类型: Task

## 问题与期望结果

侧栏 Brief 的“你的决定”现在只显示：

```text
At H1, which route do you take on this assessment?
3 · 推荐: 无
在对话里回答；这里只读
```

用户看不到三个选项分别是什么、各自什么后果，也不知道“推荐: 无”是“没有推荐”还是“数据没读出来”。这不是视觉问题，是决策信息缺失。

期望：在 Brief 里按只读方式展示真实 options：

- 每个选项：序号 / label / consequence；
- 推荐项加 `Tag`，已记录项加 check；
- 没有推荐时写“未给出推荐”，不写“无”；
- option 太多时默认折叠，不把窄栏撑爆；
- 仍然没有回答控件，回答只发生在对话里。

## 当前情况

- `projection.ask.options` 和 `brief.ask.options` 已经有数据；`DecisionView` 已经逐条渲染 `label — consequence (protocol_option)`。
- `Brief` 只渲染 `options.length` 和 `recommended`，没有渲染 options 本身；这就是“3 · 推荐: 无”的来源。
- cockpit spec 说两个 surface “render the same call, crux, and ask”；如果严格解释，Brief 缺 options 是 spec gap；但“侧栏是否必须展开所有选项”仍是产品选择，所以先按 issue 处理，不当 bug 直接修。

## Base note (2026-10-25)

The `cockpit` spec is unchanged by the shape-v2/run-protocol split: the
`The client registers one Decision view` requirement still owns "both surfaces
render the same ask". The projection already carries `ask.options`; this is not
a data-contract change and not a `run-protocol`/`legacy-runs` change. The work
rides in `cockpit-surface`'s ask section.

## 未决问题

- 不再问“要不要显示选项”：**显示**。Brief 的价值就是让用户不用切到 Decision view 也能看懂要决定什么。
- 折叠阈值：默认最多展开 3 个；超过 3 个显示“查看全部 N 个选项”。这个由实现决定，不再开产品问题。
- 选项文案是 run 内容，不翻译；只翻译“推荐 / 未给出推荐 / 已记录 / 查看全部”等 UI copy。

## 下一步

1. 在 `Brief` 的 ask card 里渲染 options 列表；复用 `DecisionView` 的行结构，抽一个 `AskOption` 组件。
2. 加 recommended / recorded 的 `Tag` 和 check。
3. 补 zh/en 字典和契约测试；在 390px 下验证不横向溢出。
4. 与 `cockpit-surface` 的 ask section 一起落，避免两套样式。

## 方案与取舍

- **方案 A（采用）**：Brief 显示 compact list；>3 折叠；无推荐写“未给出推荐”。只读，不出现 radio/answer。
- **方案 B（不采用）**：Brief 继续只显示摘要，用户点“查看选项”跳到 Decision view。多一次跳转，且现有测试禁止 sidebar 放 view-selection 控件，容易做成死路。
- **方案 C（不采用）**：在 Brief 里放可点击选项直接回答。违反只读/HITL 边界，不做。

## 验收标准

- 每个 `ask.options` 都有可见的 label 和 consequence；数量与 projection 一致。
- 推荐项有 `推荐` Tag；已记录项有 `已记录` Tag 和选中态；没有推荐时显示“未给出推荐”。
- 不出现输入框、radio、submit 或任何写路径；回答仍然只在对话里。
- 390px 下 options 不横向溢出；超过 3 个时有“查看全部”。
- zh/en 字典 parity；契约测试覆盖 options / recommended / recorded 三种状态。
- `pnpm verify`、`pnpm test`、`pnpm openspec:check` 绿。

## Change map

- change_count: 0
- changes: none
- carried_by: cockpit-surface
- why_this_many: no own change; the ask section is delivered by the cockpit-surface change.
- not_split_because: the options, recommendation, recorded state, and fold are one ask component; splitting would duplicate state and styles.
- landing_order: carried in cockpit-surface after BUG-001.

## 落地关联

- change: `cockpit-surface` (archived 2026-10-25，承载 ask section)
- 队列: 5/5
