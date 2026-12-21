---
status: 调研中
opened: 2026-12-21
---

# Round 3 复盘：如何让提交时就高质量，而不是靠猎虫兜底

> 问题：三轮猎虫（126 个 bug）之后：哪些测试资产、流程与门禁能把同类缺陷提前到提交时拦住？下一轮最值得先做的 3–5 件事是什么？
> 消费者：用户委托（Round 3 收口后的预防研究）
> 产出的卡：—（本文只给候选，不新增卡；用户决定哪些升格）
> 结论：不是再加一层门禁，而是把「新守卫的邻域语料 / 同一规则的两个 owner / 状态序列 / 真实 oracle 差分」做成提交时可跑的资产；最优先：diff-scoped mutation、owner-pair 同语料强制、closeout 补齐 test:checks、state-sequence PBT、以及新守卫必带 mutant + 反例。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [round3-prevention-retro.md](round3-prevention-retro.md) | 主分析：三轮数据、6 类假绿机制、按 ROI 排序的可执行预防清单 | 2026-12-21 |
