---
status: 已定性
opened: 2026-12-29
review: agent
reviewed: 2026-12-29
reviewer: agent
review_note: 已完成 5 层扫描与截图目检，产出 issue 2026-12-29-full-ui-ux-remediation-and-sweep
---

# 全界面低级错误与体验缺陷全景扫描：如何系统性走遍 BizSim 全部界面与状态以无死角暴露低级错误与体验短板？当前实测发现哪些问题、根因是什么、分别能否及如何修复？

> 问题：如何系统性走遍 BizSim 全部界面与状态以无死角暴露低级错误与体验短板？当前实测发现哪些问题、根因是什么、分别能否及如何修复？
> 消费者：[_backlog/issues/2026-12-29-full-ui-ux-remediation-and-sweep.md](../../issues/2026-12-29-full-ui-ux-remediation-and-sweep.md)
> 产出的卡：2026-12-29-full-ui-ux-remediation-and-sweep
> 结论：已识别 16 项 UI 缺陷、7 项 UX 结构性短板及 3 项宿主只读边界；确立 DSH 原生 Playwright `probes/e2e/ui-sweep.ts` 与 2-Change OpenSpec 闭环修复方案。
> 归档：2026-12-29

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [full-ui-ux-surface-scan.md](full-ui-ux-surface-scan.md) | 活文档：截屏/走查工具链评估（DSH 原生 Playwright）、7 大深层 UX 问题、16 项表层 UI 缺陷、宿主边界与 Wave 0–3 修复蓝图 | 2026-12-29 |
| [2026-12-29-scan-evidence-ledger.md](2026-12-29-scan-evidence-ledger.md) | 时点证据：静态审计、Playwright 冒烟、8 态 API / `--inspector` 摘要、WCAG 对比度表与逐屏走查台账 | 2026-12-29 |
