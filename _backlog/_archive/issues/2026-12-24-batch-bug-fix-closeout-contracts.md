---
status: 已结
opened: 2026-12-24
type: Task
review: skipped
reviewed: 2026-12-24
review_note: skip_specs tooling; no guarded path moved. AC1: tests/checks/dev/closeout-receipt.test.ts tools/dev/closeout-receipt.ts; AC2: tests/checks/backlog/reverse-patch.test.ts pnpm backlog:reverse-patch --write; AC3: tests/checks/openspec/closeout.test.ts tools/openspec/archive-change.ts; AC4: tests/checks/backlog/prove-red.test.ts pnpm backlog:prove-red --batch --write-cards; AC5: docs/engineering/dev-loop.md openspec/methods/bug-fix.md; AC6: openspec/methods/bug-fix.md
---

# Issue: Round 6/7 批量修 bug 收尾契约：收据键、反向补丁、closeout 入口、prove-red 批处理、波次收口与拆卡边界

## 问题与期望结果

Round 6/7 批量修 bug 时，写完代码之后的收尾仍明显长于实现。2026-12-24 研究核对后，六项未决契约已有可验收结论，见 [`_backlog/research/2026-12-23-batch-bug-fix-velocity/`](../research/2026-12-23-batch-bug-fix-velocity/README.md)。

期望结果：在不降门禁底线的前提下，把这六项契约改成可落地、可验收的收尾路径。六项可验收结论已审定；本卡进入落地。

## 当前情况

一手源核对见 [2026-12-24-undecided-contracts.md](../research/2026-12-23-batch-bug-fix-velocity/2026-12-24-undecided-contracts.md)。核对后的现行事实：

1. **收据键**：Round 6/7 的 `receiptHits = 0`，历史原因是没有调用 `pnpm closeout -- --apply`。[`runtime/reports/closeout/history.jsonl`](../../runtime/reports/closeout/history.jsonl) 停在 2026-12-22。当前 `docsDigest` 覆盖 `_backlog/`，所以 `_backlog` 写入会让 `test:spec` / `test:e2e` 收据一起失效。`test:spec` 是 in-process 产品车道（180 个 spec，其中 150 个直接 import pack/`src`）；`test:e2e` spawn 产品。代码改动今天已经会换掉 `<codeDigest>.json` 槽位。
2. **反向补丁证据**：活 `已落修` / 活 `已修` 必须带围栏 reverse `diff`。R-050 要的是 fix change + 逐卡 `prove-red` RED→GREEN + 冻结归档，没有规定补丁必须是静态副本。Round 6 的 8 次 refresh、Round 7 C3/C4 的 refresh，证明静态拷贝会在代码再动后腐烂。
3. **closeout 入口**：今天同时允许 `pnpm closeout -- --apply` 与 `pnpm openspec:archive ... --close`。Round 6/7 走的是后者。carried 卡缺逐卡 RED/GREEN 时进入 `skippedCarried`，归档不因此失败。Round 7 Change 3 在 `768282a1` 关掉 26 张卡，BUG-1090/1091/1097/1102 因归档当时笔记缺 RED/GREEN 留下；同一提交随后补上了这 4 张的 `变异` 行，7 秒后才归档。
4. **`prove-red --batch`**：已经共享一个工作树和一个 Vitest；仍逐卡串行 apply/run/reset，相同补丁不合桶，不回写卡片。Round 7 Change 3 的 30 张卡有 26 份不同补丁。退出挂起本轮未核实。
5. **波次收口**：今天没有 wave-closeout 契约。碰 pack `src`/`scripts` 的 change 必须自己记录 `test:spec` + `test:e2e`。change 归档成功不等于 carried 卡全部关掉。
6. **拆卡边界**：文档边界是一个合约族。8–15 不是今天的硬上限。Round 6 Change 2/3/4 分别是 16/18/31 张，Round 7 Change 3 是 30 张。30 卡单不是爆炸半径的充分条件。

「改造后 3x」仍是未测量目标。

## 未决问题

已审定，见下方 `方案与取舍`。

## 下一步

按 `## Change map` 开 1 个 OpenSpec change，按 AC1–AC6 落地并留可核对证据。

## 方案与取舍

已排查 `openspec/rejected/repo.md` 与 `openspec/triggers.md`：

- **R-049**：不按文件/层/任务拆 change；也不为了凑 8–15 卡拆开一个合约族，或把两个族塞进一单。
- **R-050**：不恢复 `fix: direct`；不取消逐卡 `prove-red`；不回写已归档卡去刷新腐补丁。
- **R-053**：收据仍是字节摘要；不跨提交复用陈旧 `pack-install` 报告。
- **R-061**：仍走分层 closeout；`doc-maps` 盖章来源不变；机器可导出字段不手抄。
- **R-001**：不改 `vendor/dsh/`。
- **triggers.md**：无新增触发。

 落地决定：

- **拆卡：** 1 个 OpenSpec change。六项是同一收尾/证据契约族，不按工具与文档拆。无产品行为变更，`skip_specs: true`。
- **AC1 收据键：** 保留 `codeDigest` 槽位。新增 `proseDigest`，覆盖 `docs/`、`openspec/`、`_dist/` 与根 `*.md`，不含 `_backlog/`。`test:spec` / `test:e2e` / `doc-maps` 用 `proseDigest`；`verify*` / `test` / `test:coverage` / `test:checks` 仍用含 `_backlog` 与活动 `tasks.md` 的 `docsDigest`。`test:docs` 键入 `DOC_SUITES` 读集（`docs/` + `openspec/` + `_dist/` + 根文档，以及 `checks/` / `tools/`，后两者已在 `codeDigest` 槽位）。`test:e2e` 不能改成代码键；`test:spec` 不能改成文档键。`CI` / `--no-cache` 仍绕过。
- **AC2 反向补丁：** 保留静态围栏；增加 `reverse-patch --write` 降低刷新税。活卡 git 引用延后。`prove-red` 仍逐卡 RED→GREEN；归档冻结围栏。
- **AC3 closeout 入口：** 两个入口仍合法。文档把 `closeout --apply` 写成默认路径。`skippedCarried` 不能被当成全部关完；不继承主卡 note。
- **AC4 `prove-red --batch`：** 相同补丁签名合桶；增加 `--write-cards` 回写逐卡 RED/GREEN。每张卡仍自己红、自己绿。同文件不同补丁不合并 apply。按测试文件并发是可选，不得破坏逐卡证明。
- **AC5 波次收口：** 保留现有逐 change pack 门禁；不改 `closeoutLaneEvidenceErrors` / lane-router。文档写明 change 归档 ≠ carried 卡全部关掉。
- **AC6 拆卡边界：** 8–15 只作过程启发，不写成硬上限。拆卡仍按合约族。

## 验收标准

- AC1: 收据键按命令读集拆分后，`test:spec` / `test:e2e` 仍随代码字节失效，也随它们读到的 `docs/` + `openspec/` 字节失效；只改未读的 `_backlog` 卡片正文不再打穿这两条 lane；`verify*` 仍随 `_backlog` / 活动 `tasks.md` 失效；`CI` / `--no-cache` 仍绕过。
- AC2: 反向补丁证据无论保留静态围栏还是改用活卡 git 引用，`pnpm backlog:prove-red` 仍逐卡打出 RED 再 GREEN；归档冻结围栏或冻结引用并保住对象可达。
- AC3: carried 卡缺逐卡 RED/GREEN 时仍进入 `skippedCarried`，且不能被当成全部关完；不继承主卡 note。
- AC4: `prove-red --batch` 若合桶或回写，每张卡仍必须自己红、自己绿；同文件不同补丁不能合并 apply。
- AC5: 在当前门禁下，碰 pack `src`/`scripts` 的 change 仍自己记录 `test:spec` + `test:e2e`；若后来改波次收口，单 change 独立合入仍走今天的全量 lane。
- AC6: 拆卡仍按合约族；8–15 不写成硬上限。

## Change map

- change_count: 1
- changes: batch-bug-fix-closeout-contracts
- why_this_many: 六项是同一收尾/证据契约族，一次落地。
- not_split_because: 收据键、反向补丁、closeout 入口、prove-red 批处理、波次收口与拆卡边界共享同一收尾路径；按工具与文档拆会打散同一契约。
- landing_order: batch-bug-fix-closeout-contracts

## 落地关联

- change: `batch-bug-fix-closeout-contracts` (archived 2026-12-24)
- AC1: `tests/checks/dev/closeout-receipt.test.ts` `tools/dev/closeout-receipt.ts`
- AC2: `tests/checks/backlog/reverse-patch.test.ts` `pnpm backlog:reverse-patch --write --path` live BUG-1107/BUG-1114 copies; archived `--write` exit 2
- AC3: `tests/checks/openspec/closeout.test.ts` `tools/openspec/archive-change.ts` `tools/openspec/closeout.ts`
- AC4: `tests/checks/backlog/prove-red.test.ts` `pnpm backlog:prove-red --batch --write-cards --json` live BUG-1107/BUG-1114 RED GREEN
- AC5: `docs/engineering/dev-loop.md` `openspec/methods/bug-fix.md`
- AC6: `openspec/methods/bug-fix.md`
