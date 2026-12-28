---
status: 已定性
opened: 2026-12-28
review: agent
reviewed: 2026-12-28
reviewer: agent:round3-research
review_note: 三轮研究定案：A1 后 11 个残余失败中 8 个 wallMs>180s（7 个未回答 ask_user_question、1 个 wait_agent）；根因是 eval 没有 operator、只认隐藏 id horizon_target 的 H0 答案。产出 issue round3-unanswered-ask。
---

# 06 第三轮剥洋葱：A1 修好了量尺，但评估里没有「人」

> 问题：两轮采纳之后，第二轮 Phase A1 修好了 oracle 量尺；W2 剩余 11/21 失败里 8 个 `wallMs>180s`、7 个停在未回答的 `ask_user_question`——第三层根因是否是 eval 没有 operator（只认隐藏 id `horizon_target` 的 H0 答案）把「守规矩地问人」判成 trial-timeout，以及把 pending ask 作为 stage slice 合法终态是否就是最小修复？
> 消费者：用户委托（2026-12-28，第三轮剥洋葱深挖）
> 产出的卡：[2026-12-28-round3-unanswered-ask](../../issues/2026-12-28-round3-unanswered-ask.md)
> 结论：A1 之后 11 个残余失败里 8 个是超时（7 个停在未回答的 ask_user_question、1 个 wait_agent），因为 eval 没有 operator、只认隐藏 id horizon_target 的 H0 答案；stage slice 的合法终态可以是 pending ask——把 pending ask 当合法终态、按 artifacts/gates/patterns 正常判分，是先把「测量不到」与「模型做错」分开的最小修复。
> 归档：2026-12-29

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [what-and-eval-round3-unanswered-ask.md](what-and-eval-round3-unanswered-ask.md) | 活文档：A1 之后的第三层判断（评估里没有人）、逐 trial 超时证据、pending-ask 终态的最小 change 方案，以及公开 seam 五处缺口的后续卡 | 2026-12-28 |
| [2026-12-28-post-a1-residual-audit.md](2026-12-28-post-a1-residual-audit.md) | 时点记录：A1 后静态重分级 6/21→10/21 的逐 trial 账、8 个超时/7 个未答 ask 的实测、五处 seam 缺口 file:line、一次无凭据 live probe 的 SKIP 记录 | 2026-12-28 |
