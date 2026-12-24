---
topic: batch-bug-fix-velocity
intent: 复盘 Waves 1-4 落地后 Round 6/7 批量修 bug 仍慢的结构原因，并在 2026-12-24 核对后给出六项未决契约的可验收结论；结论落到 issue，不改产品代码
---

# 批量修 Bug 效能复盘：为何 Waves 1-4 后仍只有约 1/3 速度

## 1. 与前两轮复盘的承接关系

仓库此前已有两次系统复盘（均已归档）：

- [2026-12-21-round3-closeout-speed-retro](../2026-12-21-round3-closeout-speed-retro/README.md)：Round 3（46 bug，5h32m，`~7.2 min/bug`）定位出编排问题（评审回环 + 反复跑全量 lane + 无 timebox）。
- [2026-12-22-closeout-tail-anatomy](../2026-12-22-closeout-tail-anatomy/README.md)：通过 Waves 1–4 落地了并发锁/工作树隔离、单一路径路由 + 内容寻址收据 `tools/dev/closeout-receipt.ts`、`pnpm closeout` 单入口和 `R-061`。

**核心问题**：既然 Waves 1–4 已经全部归档，为什么在 2026-12-23 的 Round 6（94 bug，2h20m）和 Round 7 里，写完代码之后收尾仍明显长于实现？

2026-12-23 的原始时间戳见 [2026-12-23-round6-round7-measurements.md](2026-12-23-round6-round7-measurements.md)。复发史见 [2026-12-23-recurrence-history.md](2026-12-23-recurrence-history.md)。2026-12-24 对六项未决契约的一手源核对见 [2026-12-24-undecided-contracts.md](2026-12-24-undecided-contracts.md)。

同题复盘 6 天内已有 3 次。per-card 反向补丁税自 2026-11-16 起反复出现。已有机制（verify:closeout、reverse-patch 生成器、batch prove-red、receipt 缓存）的结局审计仍以复发史为准。

## 2. 结论摘要（2026-12-24 核对后）

Round 6/7 收尾慢是真的。12-23 活文档把五条都写成了已坐实的结构根因；12-24 核对后，能站住的和需要改写的分开如下。

1. **收据零命中**：Round 6/7 没有调用 `pnpm closeout -- --apply`。`history.jsonl` 停在 12-22。`docsDigest` 把 `_backlog` 卡片写入也键进 `test:spec` / `test:e2e`，是后来真正走 closeout 时的过宽键，不是 12-23 零命中的已发生原因。
2. **静态反向补丁刷新税**：Round 6 的 8 次 refresh、Round 7 Change 3/4 的 refresh 提交，证明静态拷贝会在代码再动后腐烂。Round 7 Change 1/2 没有独立 refresh 提交。`.trimEnd()` 切坏 Round 7 C1 补丁，没有 12-23 git 证据。
3. **`prove-red --batch`**：已经共享一个工作树和一个 Vitest；仍逐卡串行 apply/run/reset，相同补丁不合桶，不回写卡片。Round 7 Change 3 的 30 张卡有 26 份不同补丁。退出挂起本轮未核实。
4. **30 卡爆炸半径**：Change 3 确实把 30 张卡放进一个 change，并留下 4 张卡因缺逐卡 RED/GREEN 笔记而晚 7 秒才归档。后来 git 显示的是 7 文件定向返工，实现→归档 12m37s，短于同波 13/14 卡 change 的 38–40 分钟。Round 6 的 31 卡单 14m44s 归档。卡数本身不是爆炸半径的充分条件。
5. **自动填表与波次收口**：`openspec:new` 今天不生成 `## Bug cluster` / `归属文件`。当前门禁要求每个碰 pack `src`/`scripts` 的 change 自己记录 `test:spec` + `test:e2e`。波次级一次全量收口不是今天的契约。

「改造后 3x」仍是未测量目标，本页不再把它写成已证实结果。

## 3. 六项未决契约的可验收结论

详细坐标与 git 核对见 [2026-12-24-undecided-contracts.md](2026-12-24-undecided-contracts.md)。

### 3.1 收据键

后来若拆键，每条命令的键必须覆盖它实际读到的字节。

- `verify*` 继续键入 `_backlog` 与活动 `tasks.md`。
- `test:spec` 是 in-process 产品车道，仍键入代码/测试字节，并键入它读的 `docs/` + `openspec/`。未读的 `_backlog` 卡片正文可以不进 spec 键。
- `test:docs` 键入它的 `DOC_SUITES` 实际读到的字节，包括那些套件读到的 `checks/` 与 `tools/`。
- `doc-maps` 键入它读的 `docs/` + `openspec/`。
- `test:e2e` 继续键入代码字节，并键入它读的 `docs/` + `openspec/`；未读的 `_backlog` 卡片正文、反向补丁、Delivery Record 可以不进 e2e 键。
- `test:e2e` 不能改成代码键；`test:spec` 不能改成文档键。
- 收据仍是字节摘要；`CI` / `--no-cache` 仍绕过；不跨提交复用 `pack-install` 报告（R-053）；`doc-maps` 盖章来源不变（R-061）。

### 3.2 反向补丁证据

R-050 要的是 fix change + 逐卡 `prove-red` RED→GREEN + 冻结归档。它没有规定反向补丁必须是静态围栏副本。

后来可以保留静态围栏，也可以让活卡用 git 引用当来源，只要 `prove-red` 仍逐卡打出 RED 再 GREEN。归档时要么冻结围栏，要么冻结引用并保住对象可达。今天的读卡器还不认只有 git 引用的卡。

### 3.3 closeout 入口

当前文档同时允许 `pnpm closeout -- --apply` 与 `pnpm openspec:archive ... --close`。Round 6/7 走的是后者。

`closeout --apply` 不传 `carriedNotes`，carried 卡只从自己的 `review_note` / `变异` 行取证。缺 RED/GREEN 时卡进 `skippedCarried`，closeout 不因此失败。Round 7 Change 3 的 4 张遗留卡，归档当时的 `变异` 行还没有 RED/GREEN；即使当时走 closeout，也不会被自动关掉。归档提交把这 4 张的 `变异` 行补上了 RED/GREEN，7 秒后才用 `review_note` 归档。

把 closeout 改成唯一入口，是文档与流程变更，不是今天的门禁。

### 3.4 prove-red 批处理

后来可以做相同补丁签名合桶、按测试文件并发、`--write-cards` 回写逐卡 RED/GREEN。验收时每张卡仍必须自己红、自己绿。同文件不同补丁不能合并 apply。

### 3.5 波次收口

在当前门禁下，不能让同波次的单个 pack change 跳过已记录的 `test:spec` + `test:e2e`。若后来要做波次收口，必须改 `closeoutLaneEvidenceErrors`、testing/dev-loop 文档与 lane-router；仍保留逐卡 `prove-red`；仍走分层 closeout；单 change 独立合入仍走今天的全量 lane。

### 3.6 拆卡边界

文档边界是一个合约族，不是 8–15 卡，也不是同一测试文件。8–15 只能作为过程启发。硬性上限若拆开一个合约族，或为了凑数把两个族塞进一单，与现行 bug-fix 规则和 R-049 冲突。

`openspec:new --carried` 后来可以自动填 `## Bug cluster` 与 `归属文件`，卡片仍是标题/回归/关联的源。

## 4. 明确不做（红线守恒）

- 不恢复 `fix: direct`（R-050）。
- 不允许 carried bug 卡继承主卡的泛化 `review_note`。
- 不取消 `seam: gate|protocol|state` 的独立子代理 review。
- 不修改 `vendor/dsh/`。
- 不把 `test:e2e` 改成代码键。
- 不在当前门禁下让 pack change 跳过 `test:spec` + `test:e2e`。
- 不回写已归档卡去刷新腐补丁。

## 5. 建议拆卡路线

已立 [2026-12-24-batch-bug-fix-closeout-contracts](../../issues/2026-12-24-batch-bug-fix-closeout-contracts.md)。落地时建议仍按契约拆，不按 12-23 的 3x 数字拆：

1. 收据键按命令读集拆分，并让 Round 之后的收尾真正调用 `pnpm closeout -- --apply` 或至少留下可核对的收据。
2. `prove-red --batch` 合桶 + 逐卡回写；`move.ts --batch`；`reverse-patch` 过渡写卡。
3. 评估活卡 git 引用是否替换静态围栏；`openspec:new --carried` 自动填表。
4. 评估 8–15 是否只写成过程启发；评估波次收口是否值得改门禁。

## 6. 12-23 原文主张（保留对照，不再当现行结论）

12-23 活文档曾写：`docsDigest` 击穿导致 Round 6/7 零使用；静态反向补丁是第二事实源；`prove-red --batch` 是伪批处理且退出偶发挂起；30 卡大单把返工爆炸半径放大 3 倍；缺少自动填表与波次级全量收口；改造后 68 bug 约 40–45 min。这些句子的逐条核对见 [2026-12-24-undecided-contracts.md](2026-12-24-undecided-contracts.md) §7。
