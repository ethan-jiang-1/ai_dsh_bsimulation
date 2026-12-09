---
status: 已定性
opened: 2026-12-09
review: user
reviewed: 2026-12-09
reviewer: human:bowhead
review_note: 用户确认本轮判断（门禁效力取决于账本能否被自签）并授权 apply；四张产出卡已随 gate-ledger-self-proof 落地归档
---

# 门禁与回归资产的效力边界：DSH《质量门禁 / 限制 / 绕过》读完之后，我们的资产该改什么、不该改什么、成本对不对

> 问题：把 DSH 主仓的门禁网络（31 门 `run-gates` 调度器、AST 指纹棘轮、1,732 处抑制标记、逐文件 100% 覆盖）当镜子照我们自己的 `checks/` + `tests/` + `probes/` 栈，哪些是该抄的纪律、哪些是抄了会亏的结构、我们的“绕过经济学”缺口在哪、以及这套资产的时间账是否配得上它挡下的东西。
> 消费者：[BUG-709](../../bugs/BUG-709-baseline-guard-never-compares-against-base.md) 与三张同族 issue（规则集指纹、抑制族、准入红证）共用 change `gate-ledger-self-proof`
> 产出的卡：[BUG-709](../../bugs/BUG-709-baseline-guard-never-compares-against-base.md) P1、[2026-12-09-lint-rule-set-fingerprint](../../issues/2026-12-09-lint-rule-set-fingerprint.md)、[2026-12-09-suppression-family-floor](../../issues/2026-12-09-suppression-family-floor.md)、[2026-12-09-gate-admission-red-proof](../../issues/2026-12-09-gate-admission-red-proof.md)
> 结论：门禁的约束力不在检查数量，而在「被门禁保护的账本能否由被裁决方自己签字」——把豁免从注释搬进数据是对的方向，缺的是给账本装签名（默认 base 比对）、给规则集装账本、把行内抑制禁绝、给门禁装红证；四条已随 gate-ledger-self-proof 交付，效率上先记账再谈排程（R-053 禁止短路）。
> 归档：2026-12-09

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| [gate-network-effectiveness-and-economics.md](gate-network-effectiveness-and-economics.md) | 活文档：对标判断（十阶判定面映射、我们强于 DSH 的三件、四个真缺口与最小修法、效率账、不该抄的四样、与 FAQ 的两处分歧） | 2026-12-09 |
| [2026-12-09-gate-asset-baseline.md](2026-12-09-gate-asset-baseline.md) | 时点记录：本仓门禁/测试/变异资产的实测基线，含复算命令与两条可复现的绕过实验 | 2026-12-09 |
