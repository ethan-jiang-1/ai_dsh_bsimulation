---
status: 已定性
opened: 2026-12-26
review: agent
reviewed: 2026-12-26
reviewer: agent:lead
review_note: agent:lead 自审：只读核查 + import-graph/hotspot/facade 三个可复跑脚本 + fresh-context hotspot-walk-02；关键计数经 AST 复核。未改产品源，未立卡；openspec:check 与 verify:fast 30 gates PASS（skip pack*），未跑 test。结论=借词表/热点法，不借 modules-root 与全仓 no-circular；唯一 Strong 候选 shell seam 待 owner 选 interface。
---

# deep-modules-and-layout-borrowing：对照 02-deep-modules-and-layout（深模块词表与深化 × 目录/导入机械边界 × 文档导航与规则落位 × 热点只读巡检 × Design It Twice），本仓哪些已落地、哪些触碰禁区、哪些经实验成立的缺口值得立卡，应如何借？

> 问题：对照 02-deep-modules-and-layout（深模块词表与深化 × 目录/导入机械边界 × 文档导航与规则落位 × 热点只读巡检 × Design It Twice），本仓哪些已落地、哪些触碰禁区、哪些经实验成立的缺口值得立卡，应如何借？
> 消费者：用户委托（2026-12-26）
> 产出的卡：原 [2026-12-26-deepen-shell-touch-seam](../../_archive/issues/2026-12-26-deepen-shell-touch-seam.md) 已于 2026-12-27 并入 [2026-12-27-shape-runtime-contracts](../../_archive/issues/2026-12-27-shape-runtime-contracts.md)（design 见 [shape-runtime-contracts design](../2026-12-26-shape-issue-consolidation-audit/2026-12-27-shape-runtime-contracts-design.md)）
> 结论：02 可直接借的是 deep-module 判断词表与 hotspot 巡检法；client 域图、文档指针/预算/地图与 gate 红证已是本仓更硬的既有物；modules-root 目录布局与全仓 no-circular 会先撞 40 文件 SCC 与 4 条层反向边，不借。唯一 Strong 候选是把 shell 触碰判定收成一个 interface（29 export 中 18 被 egress 消费、17 只被它消费；16 个共同 commit），待 owner 选 interface 后再立卡。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [deep-modules-and-layout-borrowing.md](deep-modules-and-layout-borrowing.md) | 活文档：总判断、去重与基线、已强项、不借的两整块、3 项只读实验、唯一 Strong 候选、推荐动作与 4 个拍板问题 | 2026-12-26 |
| [2026-12-26-02-mapping.md](2026-12-26-02-mapping.md) | 时点记录：02 六份正文逐条映射到本仓资产、门禁与禁区（已更强 / 已落地 / 不借 / 可探索） | 2026-12-26 |
| [2026-12-26-repo-evidence-ledger.md](2026-12-26-repo-evidence-ledger.md) | 时点记录：基线计数、import graph 实验、热点表、AST 复核、复跑脚本入口与没跑什么 | 2026-12-26 |
| [2026-12-26-hotspot-walk.md](2026-12-26-hotspot-walk.md) | 时点记录：fresh-context subagent 的只读热点巡检（3 个候选，唯一 Top = shell 触碰判定 seam） | 2026-12-26 |
