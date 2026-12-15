---
status: 已定性
opened: 2026-12-15
review: agent
reviewed: 2026-12-15
reviewer: agent
review_note: 两轮对照 0.3.0-rc.2 tag 源码逐 API 复核（含 requestRejection→admit 的修正与 AgentToolRegistry 结构化方案）；结论已出，产出的卡 2026-12-15-dsh-0-3-0-upgrade-adaptation 已建
---

# DSH 0.2.2→0.3.0 升级适配调研：升 vendor/dsh 要动本仓哪些地方

> 问题：从 vendor/dsh dsh-v0.2.2-rc.5 升到 dsh-v0.3.0-rc.2，本仓（pack 清单/presets/host/客户端/测试/门禁/工具链/工作区）有哪些破坏性适配点，哪些无需改动？
> 消费者：[2026-12-15-dsh-0-3-0-upgrade-adaptation](../../issues/2026-12-15-dsh-0-3-0-upgrade-adaptation.md)
> 产出的卡：[2026-12-15-dsh-0-3-0-upgrade-adaptation](../../issues/2026-12-15-dsh-0-3-0-upgrade-adaptation.md)
> 结论：要适配——3 个 P0 阻塞（engines.dsh 上限/Node 范围/两个已删禁用行）、2 个 P0/P1 静默破坏（`{ when }` 被移除、`requestRejection` 被删致写路由全 401 + 读路由需显式 anonymous）、1 批机械适配（React 19/pi-ai patch/快照/文档/4 份 spec delta）；其余依赖面与 API 已核实无需改动。
> 归档：2026-12-16

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [2026-12-15-dsh-0-2-2-to-0-3-0-adaptation.md](2026-12-15-dsh-0-2-2-to-0-3-0-adaptation.md) | 对 0.3.0-rc.2 tag 源码逐点核对后的适配清单（P0/P1/P2、证据、修法、执行顺序、未决点） | 2026-12-15 |
