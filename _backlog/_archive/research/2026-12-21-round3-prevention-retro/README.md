---
status: 已定性
opened: 2026-12-21
review: agent
reviewed: 2026-12-21
reviewer: subagent:ab2d2569-6c79-4f9d-b270-6eacabe95d7f
review_note: Track 1-3 all implemented, independently reviewed (APPROVE), and archived
---

# Round 3 复盘：如何让提交时就高质量，而不是靠猎虫兜底

> 问题：三轮猎虫（126 个 bug）之后：哪些架构收口、构造期不变量与验证底座能把同类缺陷提前到构造期就拦住，而不是每轮靠猎虫兜底？
> 消费者：用户委托（Round 3 收口后的预防研究；用户已授权 repo owner 自主拍板并推进落地）
> 产出的卡：[shell-fence-fail-closed-and-parser-budget](../../issues/2026-12-21-shell-fence-fail-closed-and-parser-budget.md) · [single-owner-structural-prevention](../../issues/2026-12-21-single-owner-structural-prevention.md) · [submit-time-verification-hardening](../../issues/2026-12-21-submit-time-verification-hardening.md)
> 结论：不是在最晚、最贵的事后测试层继续加码，而是落 4 层架构级预防：封死动态 Bash 与统一 ParseBudget 两个无限 P0 黑洞、删除第二实现与调用方手工义务、升级真实 DSH 服务契约/含故障动作的状态机 PBT/可执行 Guard Contract Harness、以及补齐 closeout 与治理卫生；手工逐 guard mutant 入 pre-push 与常设 owner-pair 登记表 gate 明确降级/否决。
> 归档：2026-12-21

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [round3-prevention-retro.md](round3-prevention-retro.md) | 主分析：三轮数据、病因重分类、owner 拍板的 4 层预防架构与被否决路线 | 2026-12-21 |
