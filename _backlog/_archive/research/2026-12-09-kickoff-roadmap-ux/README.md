---
status: 已定性
opened: 2026-12-09
review: agent
reviewed: 2026-12-09
reviewer: subagent:7ba4686d-aaa5-4881-81c4-18740c336dd8
review_note: 独立只读复核针对产出卡的两个变更（kickoff-briefing-script、stage-spine-copy）给出 pass-with-fixes，修复已落；本题的根因诊断由这两项变更的证据复用，未单独向用户确认三问（默认值见结论）；活体 n≥3 轨迹与真实浏览器观察未采集
---

# kickoff-roadmap-ux：用户把 BP 丢进去后为什么不知所措？能否不大改现有 UI，只靠「先交底、再动手」的对话脚本加最小的路标/文案对齐，把推演全程变得可预期？

> 问题：用户把 BP 丢进去后为什么不知所措？能否不大改现有 UI，只靠「先交底、再动手」的对话脚本加最小的路标/文案对齐，把推演全程变得可预期？
> 消费者：用户 2026-12-09 直接委托（「丢进问题后不知所措，先说脉络再动手」）；已由 issue [kickoff-briefing-and-stage-spine](../../issues/2026-12-09-kickoff-briefing-and-stage-spine.md) 消费
> 产出的卡：[kickoff-briefing-and-stage-spine](../../issues/2026-12-09-kickoff-briefing-and-stage-spine.md)（已结）、[BUG-710](../../../bugs/BUG-710-lead-reads-cli-source-for-decision-json.md)（Lead 翻自家 CLI 源码，调查中）
> 结论：「不知所措」的主因是 Lead 开场不交底、先拍板后给依据、同一概念多个叫法，而不是界面缺件；以「先交底再动手」（A 只改 Lead 话术 + B 进度条/文案对齐五段）落地，不加新面板；默认值：五段名采纳、A+B 同一 issue 两个变更、Lead 翻源码另立 BUG-710。
> 归档：2026-12-09

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [kickoff-roadmap-ux.md](kickoff-roadmap-ux.md) | 活文档：根因诊断、「先交底再动手」方案（A 话术 + B 路标对齐）、备选取舍、草拟变更面与验收、待拍板三问；附版本/迭代轮次核查 | 2026-12-09 |
| [2026-12-09-live-session-autopsy.md](2026-12-09-live-session-autopsy.md) | 时点记录：一次真实 Lead 会话前 34 分钟的用户可见时间线与三套进度说法 | 2026-12-09 |

## 资产组

- `ux/`：可交互体验原型（`index.html` + `prototype.css` + `prototype.js`，纯静态、双击即开）。左右对照「现状 v8（逐字复现真实会话）」与「交底版（方案 A+B 示意）」，右栏逐条解释设计理由。调试参数：`?mode=v8`、`?speed=5`、`?auto=1`、`?hold=<n>`。
