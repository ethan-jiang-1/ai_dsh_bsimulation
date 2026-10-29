# Issue: 模型可见回放没有 fixture，也没有原生 replay provider

> 立卡: 2026-10-28 | 状态: 已结 | 类型: Task

## 问题与期望结果

FAQ 24 §07 的 T4 要求"模型可见 ⟺ 可从日志重建"有一条回放证明。现在的证据是
手工 live turn（`docs/evaluation.md`），而 67 又把 live turn 排除在 gate 之外。
于是这条最重要的数据规则（R3）只有设计论证，没有可执行证明。

本卡从 `2026-10-28-acceptance-proof-gaps` 拆出。

## 当前情况

- 固定版本的 vendor 里没有 replay provider：`vendor/dsh/packages/llm/` 只有
  `llm-deepseek`、`llm-deepseek-api-key`、`llm-pi-ai`、`llm-retry` 等，没有
  `dsh-llm-replay` 一类。
- `probes/e2e/page-replay.mjs` 回放的是页面 DOM，不是模型请求。
- `snapshots/session/` 有会话日志 fixture，但没有"回放这些事件 → 重建请求"的
  消费者。
- 真实 turn 的观测在 `_backlog/_archive/research/evidence/`，是 controlled observation。

## 未决问题

已定（2026-10-28）：

1. **证明层 = 模型可见输入的子集**：preset/cwd（`session` 事件）、system 指令
   （`system/message`）、工具面（`request/header`）、assistant 输出。这足以证明
   "日志够重建模型看到的东西"，不需要模型回答等价。
2. **纯函数重建，不引入 replay provider**：vendor 没有 replay provider；加一个
   test-only provider 会把测试绑到内部装载协议上，收益不抵成本。
3. **不承诺 response equivalence**：本卡只证明输入可重建；"模型会给出同样答案"
   不在 R3 的承诺里，也不该由 keyless 测试声称。

## 下一步

已落地：`tests/lib/evidence/replay.test.mjs` 读
`snapshots/session/lead-l1.v1.jsonl`，断言 header（preset/cwd）、事件序列、
工具面、system 文本、assistant 文本都可从日志重建；并在 67 的证明表登记。0 change。

## 方案与取舍

- **纯函数重建**：便宜、keyless；证明的是"日志够用"，不是"模型会一样回答"。
- **test-only replay provider**：更接近 T4 原文；但要把 provider 行塞进测试
  profile，且 vendor 没有现成实现。
- **明确豁免**：在 67 写"T4 由 live turn 证据承担"，把它标成 controlled
  observation，而不是 gate；最诚实但最弱。

## 验收标准

- 一条 keyless 测试从 fixture 重建 preset、cwd、工具面、system 文本与 assistant
  文本，缺一项就失败。
- 67 的证明表有一行指向它；T4 的"response equivalence"明确不在承诺内。
- 不引入模型 key，不发起网络调用。

## 触发词扫描

活跃触发词逐条过：T-001/003/006/007/008/009/010/011/012/014/017/018/019/020/021
都与"日志能否重建模型可见输入"无关，不触发。

## Change map
- change_count: 0
- changes: none
- why_this_many: 纯测试证明，没有可观察行为变化。
- not_split_because: 一个 fixture、一条重建断言；拆开只会重复读取。
- landing_order: replay 测试 -> tests map -> 67 -> 关闭本卡。

## 落地关联
- change: none (test-only replay proof; response equivalence is out of scope)
