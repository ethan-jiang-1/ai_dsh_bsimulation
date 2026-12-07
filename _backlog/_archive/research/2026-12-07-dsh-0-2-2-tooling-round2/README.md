---
status: 已定性
opened: 2026-12-07
review: agent
reviewed: 2026-12-07
reviewer: subagent:b5083f54-b844-4bd7-acce-00f3238750f9
review_note: All 5 Round 2 workstreams landed across Change 1 and Change 2 and verified green
---

# DSH 0.2.2 测试、探针、日志与侦测手段第二轮查漏补缺：第一轮 DSH 0.2.2 侦测工具与探索式 QA 落地后，为何仍有 24 例 0.2.2 缺陷（BUG-618..BUG-641）逃逸？结合全史 632 例（0.2.1 & 0.2.2）端到端逃逸样本与 vendor/dsh dsh-v0.2.2-rc.5 原生能力，还有哪些特别好用、特别通畅的手段值得在第二轮落进 tools/probes/tests/checks？

> 问题：第一轮 DSH 0.2.2 侦测工具与探索式 QA 落地后，为何仍有 24 例 0.2.2 缺陷（BUG-618..BUG-641）逃逸？结合全史 632 例（0.2.1 & 0.2.2）端到端逃逸样本与 vendor/dsh dsh-v0.2.2-rc.5 原生能力，还有哪些特别好用、特别通畅的手段值得在第二轮落进 tools/probes/tests/checks？
> 消费者：[2026-12-07-dsh-0-2-2-tooling-round2-hardening](../../issues/2026-12-07-dsh-0-2-2-tooling-round2-hardening.md)
> 产出的卡：`2026-12-07-dsh-0-2-2-tooling-round2-hardening`
> 结论：收敛为 5 组可落地改进（Host TS 契约桥 + `SlotMap` + `--dump-config-schema`；`in-memory-host-fetch` + `SlotTestRuntime` + `fast-check`；CDP/Inspector/DOM 无障碍与媒体排雷；`childFiles`+`paceMs` 多角色回放 + i18n AST 守卫；Host `PreToolDecision.info` 结构化拒绝码 + `inspector.publish` 镜像），拆 2 个 OpenSpec change 落地。
> 归档：2026-12-07

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-07-round2-gap-audit.md](2026-12-07-round2-gap-audit.md) | 第一轮落地复盘 + BUG-618..BUG-641 与 0.2.1 全史 E2E 逃逸深挖 + 6 大残余盲区与 5 块第二轮高顺滑度 DSH 0.2.2 借鉴坐标 | 2026-12-07 |
