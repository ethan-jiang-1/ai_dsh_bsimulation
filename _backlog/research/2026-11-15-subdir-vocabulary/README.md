---
status: 已定性
opened: 2026-11-15
review: agent
reviewed: 2026-11-15
reviewer: subagent:cb4c9f01-648c-4f53-ad6f-89da01ae9565
review_note: 独立复核（只报缺陷）复算 9 组数字并挑战 4 条论证，报 17 条缺陷，全部已改或已在研究页交代：一维 map 守卫本就存在（改为“收紧”而非“新增”）；内联路径受 docs-links 检查（原说法错，代价表已补 158 处）；漂移 25/17 改为 20/13（剔除 gates 通配的 4 次）；重复 basename 12 是 src+scripts（src 内 6）；spec 数 1518 是 .spec.ts（含 tsx 1819）；闭包 9.33 是 36 个平铺、含 gates 11.25；DSH 是先例不是规则；价格 10 倍改为实测 1.9 倍并改走理据（收益与表重复）；错放 44/20 改为 47/17（run-settings 归 run、e2e 按 subject）；R3 补 host/cockpit carve-out；gates 行按通配；hitl 的“无处可去”改为“两个模块被劈开”并披露提前落旧卡阶段 2 一小块；旧卡阶段 3/AC4/landing_order 三处已标注。研究页与 issue 卡按修正后的数字重写，pnpm openspec:check 与 pnpm verify:fast（17 gates）全绿。
---

# 源码树与测试树的分组词汇：源码树与测试树应各自拆出哪些子目录、按什么轴切，才能让同一个概念在两棵树里同名，并让「按名字找东西」这条路可被一条守卫检验？

> 问题：源码树与测试树应各自拆出哪些子目录、按什么轴切，才能让同一个概念在两棵树里同名，并让「按名字找东西」这条路可被一条守卫检验？
> 消费者：用户直接指派；下游 [2026-11-15-test-tree-carrier-migration](../../issues/2026-11-15-test-tree-carrier-migration.md)（阶段 3 被取代）与 [2026-11-15-lib-group-vocabulary](../../_archive/issues/2026-11-15-lib-group-vocabulary.md)
> 产出的卡：[2026-11-15-lib-group-vocabulary](../../_archive/issues/2026-11-15-lib-group-vocabulary.md)
> 结论：源码侧不建目录，把已有的“只查提到过”的地图守卫收紧成“每个平铺模块恰好一行”；测试侧改用同一 6 个组名、把 17 个错放套件送回、解散 `core/`；给源码建目录留一个显式触发条件。
> 归档：—

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| `subdir-vocabulary.md` | 规则 R1–R3、目标树、代价、与既有决定的关系、触发条件（活文档） | 2026-11-15 |
| `2026-11-15-subdir-audit.md` | 四棵树规模、套件→模块归属、地图漂移 17/25、搬动代价、DSH 对照（时点测量） | 2026-11-15 |
