---
status: 已定性
opened: 2026-12-25
---

# user-story-e2e-exploration：以 Story Charter 驱动真实 GUI 探索，在当前 BizSim 主干上能否抓到可复现缺陷，并把发现下沉到更快的确定性测试资产？

> 问题：以 Story Charter 驱动真实 GUI 探索，在当前 BizSim 主干上能否抓到可复现缺陷，并把发现下沉到更快的确定性测试资产？
> 消费者：`openspec/changes/archive/2026-12-25-resume-pending-chat-truth/`（BUG-1200，已归档）；BUG-1201（修就绪，待下一轮）
> 产出的卡：BUG-1200、BUG-1201
> 结论：**能**。5 条 Story Charter 的 1 轮真实 GUI 探索抓到 2 个可复现缺陷（同一 resume 流程），其中 1 个已修并下沉为 59 行的 spec-lane strict-context 矩阵（秒级，RED→GREEN）。其余 4 条故事无缺陷。旧 journey 的 13 条红是 0.5.6 fixture 腐坏，不是产品 bug。
> 归档：2026-12-25

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [story-charters.md](story-charters.md) | 5 条 Story Charter（前置状态/动作/可见预期/领域真态/对抗变体） | 2026-12-25 |
| [2026-12-25-exploration-log.md](2026-12-25-exploration-log.md) | 环境、基线、走了什么、被证伪的猜想 | 2026-12-25 |
| [2026-12-25-evidence.md](2026-12-25-evidence.md) | 数字、命令、截图/报告坐标 | 2026-12-25 |
| [2026-12-25-round2-exploration.md](2026-12-25-round2-exploration.md) | 第二轮（J20–J26 未跑面）：archive/restore/export/import、adopt、rerun、publish 拒绝、doctor；**无新 bug** | 2026-12-25 |
| [2026-12-25-e2e-slow-suite-audit.md](2026-12-25-e2e-slow-suite-audit.md) | e2e 最慢 5 个 suite 的下沉审计（仅 comparison-round 可下沉） | 2026-12-25 |
| [2026-12-25-story-fixture-builder.md](2026-12-25-story-fixture-builder.md) | 6 个当前 pack fixture 的可重复生成方式 | 2026-12-25 |

## 结论与建议

1. **发现端确实缺**：1179 个归档 bug 里 97.8% 已有永久回归，但热窗口 130 张卡的 `source` 没有一张 e2e。
   下一步该投的是「故事探索」，不是再加断言。
2. **Story Charter 一轮有效**：S3 的「在新建对话中继续回答」一次点击就打出 2 个 P1。
   其余 4 条是负结果，也是负证据（写进 log，避免重复走）。
3. **下沉路径成立**：BUG-1200 的永久回归是 strict-context 矩阵 spec（`tests/contracts/client-strict-context-matrix.spec.ts`），
   不在浏览器里复跑。失败类是「未 inject 的 service 属性读取」，更低一层看不到 Cordis proxy 语义。
4. **门禁建议（已落，见 issue 2026-12-25-e2e-exploration-measurement）**：
   - `probe:escape-rate` 加 by-source，用数据回答「e2e 探索值不值得继续投」；
   - 探索 fixture 记录 pack 版本，旧 fixture 在跑 journey 前直接报「需要重建」，别再给 13 条假红；
   - `resumePendingCaseInChat` 这类 client action 的 whole-client 用例要用 **strict Cordis proxy** 的 ctx，
     不能把 `ctx.get` 直接委派给真实 ctx（BUG-1200 的漏网原因）；
   - 探索结论写成 Story Charter + 负结果，不新增 ledger/阈值门禁。
5. **留白**：模型真实回合、L4 人类评审、并发/多标签、语言切换本轮未跑；5 条 story 只是基线，不是覆盖率。
