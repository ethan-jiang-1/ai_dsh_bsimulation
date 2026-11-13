---
status: 已结
opened: 2026-11-13
type: Task
review: agent
reviewed: 2026-11-13
reviewer: agent
review_note: Per-file uncovered-line ledger + client scope; red control trace 11 vs ledger 5; percentages rejected after measuring 1-12pp flake.
---

# Issue: 逐文件执行下限：known 列表变成具名豁免，客户端进入地板

> 立卡：2026-11-13 ｜ 类型：Task ｜ 来源：[test-evidence-shape](2026-11-13-test-evidence-shape.md) 的剩余两项之一
>
> **一句话**：覆盖率现在只保证"总量"和"新文件"；83 个 known 文件只要在 lcov 里出现过就算过关，客户端有数字但不在门里。要改成**逐文件绝对下限 + 具名豁免**，让"这一行没被执行"永远是一条可见的账，而不是总量里的小数点。

## 问题与期望结果

`checks/quality/coverage-gate.mjs` 今天的行为：

- `known` 列表里的 83 个文件只需要一条 lcov 记录，**没有任何逐文件阈值**；
- 新文件才有 lines/functions 90、branches 85 的 floor；
- 总量分支 floor 85.5，是唯一的质量压力；
- `src/client/**` 有 `test:coverage:client` 的记录（68.34 / 68.22 / 72.57），但不在门里。

后果：一个已知文件可以从 95% 静默掉到 60%，只要总量还站在 85.5 上。研究里的判断是：DSH 的 per-file 100% 是**绝对值**，我们当初删掉的是"与上一轮比较"的 ratchet（±1–12pp 噪声），不是 per-file 本身。

**期望结果**：每个产品文件有一个**绝对**下限（先按现状逐文件定，向 100% 收敛），达不到就红；确实不可达的行写进**具名豁免**（文件 + 行号 + 理由 + `TODO(owner)` 移除条件），而不是整文件"known"；客户端模块以自己的下限进门，host floor 不降。

## 当前情况

- 实测：host 97.17 / 86.02 / 98.27，87 个产品文件；client 18 个模块 68.34 / 68.22 / 72.57。
- `known` 83 条只有路径；新文件 floor 90/85/90；总分支 85.5。
- 研究结论（D130 之前的 §5 L6）：把 known 改成"逐文件具名未覆盖行 + 移除条件"；客户端显式豁免并写移除条件，而不是静默排除。
- 风险：一次全仓 100% 会同时红 83 个文件；必须先逐文件定绝对 floor（等于或略高于现状），再逐个收，不能降 host floor。

## 未决问题

1. 逐文件 floor 用"现状值"还是"统一 90/85/90"？建议先取 `min(现状, 目标)` 的整数百分点，写成绝对值，绝不随运行浮动。
2. 豁免粒度：按文件还是按行？建议**按行**（`path:line` + 理由），整文件豁免只留给"外部执行面"（子进程/浏览器）。
3. 客户端 floor 从 68 起步，还是先补几条测试再进门？建议先以现状绝对值进门，再逐文件抬。
4. `--update` 命令是否只允许"新增文件登记现状"，不允许下调已有文件的 floor？建议是。

## 下一步

- 本卡 `待落地` 后开 change `product-file-floor`：改 gate 数据结构（files → per-file floor + exemptions）、改 baseline、加客户端 floor、写负例、更新 `checks/README` 与 `docs/testing.md`。
- 负例：删掉 `posture.mjs` 一个分支测试 → 该文件红；给一个 known 文件删掉 lcov 记录 → 红；客户端某文件低于自己的 floor → 红。

## 方案与取舍

- **绝对 floor，不是 ratchet**：ratchet 对噪声敏感（当初删除的理由），绝对值可复现。
- **按行豁免，不是按文件**：整文件豁免是隐性空洞；按行让"哪一行没测"可见。
- **客户端单独一条曲线**：先记录、再定绝对 floor、再抬；不把 host floor 拉低来凑。
- **不做的**：不追求一次全仓 100%；不降低 85.5 总分支；不把 `client.js`（生成物）纳入。

## 验收标准

1. 每个产品文件有绝对 floor（写入 baseline），一个都不缺；known 列表消失或只剩具名豁免。
2. 删掉 `posture.mjs` 一个分支测试 → 该文件红，且错误点名文件与 floor；不是只掉总量 0.1pp。
3. 一个已知文件没有 lcov 记录 → 红；一个豁免行被覆盖 → 提示移除豁免。
4. 客户端 18 个模块进入 floor；某文件低于自己的 floor → 红。
5. host 总分支 floor 仍 85.5；`pnpm test:coverage` PASS；`pnpm verify:fast` 15 gates PASS。

## Change map

- change_count: 1
- changes: `product-file-floor`
- why_this_many: 一个覆盖率门面（数据结构、baseline、客户端、负例、文档）必须同批；拆开会出现"门还是旧的、baseline 已是新的"。
- not_split_because: floor、豁免、客户端曲线是同一份判据的三种输入，分开就会互相说谎。
- landing_order: `product-file-floor`

## 落地关联

- change: `product-file-floor` (archived 2026-11-13)
