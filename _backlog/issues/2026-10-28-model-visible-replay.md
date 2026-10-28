# Issue: 模型可见回放没有 fixture，也没有原生 replay provider

> 立卡: 2026-10-28 | 状态: 推敲中 | 类型: Task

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
- 真实 turn 的观测在 `_backlog/research/evidence/`，是 controlled observation。

## 未决问题

- 回放要证明哪一层：`request/header`（工具面、preset、system）、`skill` 读取、
  还是 `deliverables/presented` 的重建？
- 用 test-only provider 行（读 fixture 返回固定响应）还是直接对日志做纯函数
  断言（不经过 agent loop）？
- 如果把 T4 降级成"日志可解析 + present 可重建"，是否已经足够支撑 R3 的承诺？

## 下一步

先做最小消费者：读一份 fixture 会话，重建 `request/header` 与 `deliverables/
presented`，断言与 fixture 里的记录一致。不需要模型，也不需要 replay provider；
如果这条成立，T4 可以按"日志派生"而不是"LLM 回放"来验收。

## 方案与取舍

- **纯函数重建**：便宜、keyless；证明的是"日志够用"，不是"模型会一样回答"。
- **test-only replay provider**：更接近 T4 原文；但要把 provider 行塞进测试
  profile，且 vendor 没有现成实现。
- **明确豁免**：在 67 写"T4 由 live turn 证据承担"，把它标成 controlled
  observation，而不是 gate；最诚实但最弱。

## 验收标准

- 一条 keyless 测试能从 fixture 日志重建模型可见输入的至少一项，并与记录一致。
- 或：67 明确写出 T4 豁免理由与它依赖的 live evidence。
- 不引入模型 key，不把测试变成 flaky 的网络调用。
