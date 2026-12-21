---
status: 已结
opened: 2026-12-21
type: Task
review: agent
reviewed: 2026-12-21
reviewer: subagent:reviewer-state-sequence
review_note: 独立 review subagent:reviewer-state-sequence APPROVED (no blocking findings; seed coverage assertions and docs wording tightened); acceptance evidence itemized in 落地关联
---

# Issue: 状态序列 + 不变量：用合法 phase 序列覆盖单命令看不到的协议盲区

## 问题与期望结果

Round 1 的 BUG-839–843、851、855 都是「单条命令各自正确、连起来才成漏洞」：839 的旧 receipt 在 rerun 后继续被信任；840 的 reject 放在 approve 后面才暴露；841 的 guard、H2、brief 各自正确但序列里失配；855 的第二次 request/header 与坏 zstd 也只在组合中出现。**权限、证据的「当前」语义是序列语义。**

期望：用已有的 run-protocol phase graph 生成 10–20 条带种子的确定性序列（含 block/superseded/legacy v8 等旁支），每一步后断言不变量：状态与 CURRENT/compass/projection 一致；gate 结果等于从当前 authored truth 重新推导；任何已失效的 receipt、guard、accept、预设都不再生效；被拒绝的命令不留下状态或磁盘变化。

这是 [Round 1 复盘](../../_archive/research/2026-12-20-round1-retro-early-prevention/README.md) §5.4 的候选。

## 当前情况

- Round 1 的回归多为单命令/单 bug 的 literal 用例（`tests/lib/run/round1-protocol-evidence.spec.ts`、`tests/lib/run/round1-cli-deployment-trace.e2e.ts` 等），没有从 phase graph 生成序列的资产。
- `tests/lib/run/phase-graph.spec.ts` 与 `tests/lib/run/navigation.e2e.ts` 覆盖合法转移/导航，但不驱动「命令序列 → 状态不变量」。
- 研究 §5.4 点名了 6 条候选序列：`rerun → present → publish`；`approve → reject → approve → block`；`H2 adopt → conditional_go pending guard → brief/final`；`review_route finalize → 修改 decision → compass/gate`；`retry exhaust → plural/singular select`；`default → lead preset 的 header 切换`。
- 没有带种子的序列生成器，也没有「每一步后重推导」的断言 helper。

## 未决问题

1. 用哪个合法状态图作为唯一枚举源（run-protocol 的 phase graph 还是 `RUN_TYPES`/phase 表）？需要确认不会把 test 侧的枚举抄成第二份真相。
2. 先做哪几条序列：建议先 `rerun → present → publish` 与 `approve → reject → approve → block`（839/840 直接证据），再扩到 H2 / review_route / retry / preset。
3. 序列测试放 `.spec`（in-process）还是 `.e2e`（subprocess）？按真实入口选 e2e；只有需要真实 CLI 的才 e2e。

## 下一步

1. 选定 phase graph 枚举源，写一个小的 seeded sequence 生成器（10–20 条，含 block/superseded/legacy v8）。
2. 先落两条最短序列，并在每一步后断言状态/派生视图/失效证据的不变量。
3. 用临时反向改动（例如去掉 rerun 水位或 pending guard）确认序列测试会红，再恢复并记录。
4. 更新测试地图（`tests/lib/README.md`、`docs/engineering/testing.md`）的说明。

## 方案与取舍

已查 `openspec:rejected/repo.md`：R-052 要求 proof 走公开 seam；R-049 反对按文件拆 change；R-057 反对硬编码 gate/命令列表（序列枚举也要从真相源派生）。本卡只加测试资产，不改运行时语义、不加 gate 框架、不引入第二状态账本。

## 验收标准

- AC1: 存在 seeded 序列测试，枚举源是现有 phase graph / `RUN_TYPES` 表（不是手写 gate/phase 列表），覆盖 ≥ 2 条研究点名的序列（先 `rerun → present → publish`、`approve → reject → approve → block`）。
- AC2: 每一步后断言不变量：状态与 CURRENT/compass/projection 一致、gate 结果从当前 authored truth 重推导、已失效的 receipt/guard/accept/预设不再生效；被拒绝的命令不留下状态或磁盘变化。
- AC3: 至少一条临时反向改动（恢复旧行为）会让新序列测试变红；恢复后绿，并留下红绿证据。
- AC4: 测试地图（`tests/lib/README.md` / `docs/engineering/testing.md`）有该资产的入口；`pnpm test:spec`（或相应 lane）、`pnpm verify` PASS；无 vendor 改动。

## Change map

- change_count: 1
- changes: 2026-12-21-state-sequence-invariants
- why_this_many: 一个 seeded 序列生成器与它的不变量断言是同一测试资产，不拆。
- not_split_because: 生成器与断言互为证据，拆开无法独立验收。
- landing_order: 1/1

## 落地关联

- change: `2026-12-21-state-sequence-invariants` (archived 2026-12-21)
- AC1: `tests/lib/run/state-sequence-invariants.spec.ts` 的 seeded phase walk 从 `PHASES` / `TRANSITIONS` / `RUN_TYPES` 枚举（12 seeds，覆盖 3 个 RUN_TYPE、v8 与 blocked/superseded），并覆盖 `rerun → present → publish` 与 `approve → reject → approve → block` 两条序列。
- AC2: 每步 `assertDerivedViewsAgree` 重读 state 并重推导 `CURRENT.md === deriveCompass`、projection 的 phase/status/revision/gates、`nextGate.gates === phaseGates` 与 structure gate 的 Gate line；旧 receipt / research approval 失效，被拒绝的 publish 除 `logs/checks.md` 审计行外 state 与磁盘不变。
- AC3: `publish.ts` 的 `watermarkApplies` 改 `false` 后新 spec 1 failed / 2 passed（`predates the latest rerun` 断言不抛），恢复后 3 passed。
- AC4: `tests/lib/README.md` suite 表与 `docs/engineering/testing.md` "State-sequence invariants" 段登记；`pnpm test:spec` 157 files / 1588 tests、`pnpm test:checks` 104 files / 862 tests、`pnpm verify` 32 gates PASS；无 vendor / 运行时改动。
