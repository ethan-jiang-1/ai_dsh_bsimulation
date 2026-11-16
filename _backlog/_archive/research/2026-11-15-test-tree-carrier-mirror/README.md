---
status: 已定性
opened: 2026-11-15
review: agent
reviewed: 2026-11-14
reviewer: agent:main
review_note: 自审：全部数字由脚本复算，三份独立扫描交叉；openspec:check 与 verify:fast（17 gates）全绿
---

# 测试树与源码树如何对应：测试子目录应如何与源码 carrier 对应，才能在红灯、模块名或动词名处一次找到证明它的文件？

> 问题：测试子目录应如何与源码 carrier 对应，才能在红灯、模块名或动词名处一次找到证明它的文件？
> 消费者：用户直接指派；[2026-11-15-test-tree-carrier-migration](../../../issues/2026-11-15-test-tree-carrier-migration.md)
> 产出的卡：[2026-11-15-test-tree-carrier-migration](../../../issues/2026-11-15-test-tree-carrier-migration.md)
> 结论：测试树镜像 carrier——`checks` 按家族、五个 carrier 各自成目录、`tests/lib` 平铺成一模块一文件；源码侧分组不在本议题内，另开卡。
> 归档：2026-11-16

## 材料

| 文件 | 作用 | 日期 |
|---|---|---|
| `test-tree-carrier-mirror.md` | 规则、目标树、代价与取舍（活文档） | 2026-11-15 |
| `2026-11-15-test-tree-audit.md` | 四棵树规模、测试→carrier 对应质量、搬动代价、DSH 对照（时点测量） | 2026-11-15 |
