---
status: 已结
opened: 2026-12-20
type: Task
review: agent
reviewed: 2026-12-20
reviewer: subagent:prevention-reviewer
review_note: independent review subagent:prevention-reviewer APPROVED after one REQUEST CHANGES cycle at e9760c51; acceptance evidence itemized in 落地关联
---

# Issue: Owner-pair parity witnesses：把同规则双实现的分叉先冻进 spec

## 问题与期望结果

Round 1 的多张 P0/P1 不是单点逻辑错误，而是**同一条规则在两个 owner 里各自正确**：818 的三套 shell 解析器、838 的 writer 与 gate、842 的 CURRENT 与状态、850 的 host 与 client 数值计算、856 的 navigation 与 structure gate。旧测试两边各测各的，所以任何一边单独看都会绿。

期望：把「成对 owner」的最小差分/roundtrip witness 变成一个持续存在的 spec 资产，至少让下面两对高频/高价值的 owner 在同语料下自动比较，并在 `docs/engineering/testing.md` 的测试地图里列出完整 owner-pair 清单，下一次人写新回归时能直接复用这个单位。

## 当前情况

- `cockpit-charts-whatif.spec.ts` 有一些 host/client 数值相等断言，但只覆盖少量例子；没有遍历 `SHARED_FORMULAS` 的全部公式和边界字符串。
- `navigation.e2e.ts` 验证导航覆盖所有 reachable state；`round1-cli-deployment-trace.e2e.ts` 只锁定了一个 v8 `nextGate`/`phaseGates` 对比。没有「所有 run type × phase × schema version 的 gate 列表来自同一张表」的矩阵。
- `docs/engineering/testing.md` 描述了 lane、fixture 与真实入口，但没有一张 「Owner pair → witness」 的可查表；Round 1 的复盘把 owner-pair 列为最高回报测试资产之一。
- 相关复盘：[Round 1 47 bug 复盘](../../_archive/research/2026-12-20-round1-retro-early-prevention/README.md) §5.2；研究本身明确：不要新增巨型 registry/gate，先把 witness 种到已有 suite map 里。

## 未决问题

1. 哪些 owner pair 需要运行时 witness，哪些只需在表中引用既有 roundtrip/e2e？先做两对确定可自动比较的（host/client 数值、navigation/phase gates），其余在表中指向已有 `round1-artifact-grammar-gates.spec.ts`、`bash-differential.e2e.ts`、`round1-protocol-evidence.spec.ts` 等既成资产。
2. 数值矩阵是否全公式都跨所有字段组合？先采用共享 formula registry 的参数和两三个代表性边界字符串（合法/非法），不造大语料；后续新增 formula 自动被枚举。

## 下一步

1. 新增 `tests/contracts/owner-pair-parity.spec.ts`：`computeMetric` 与 `computeWhatIfMetric` 对 `SHARED_FORMULAS` 每个公式共享同一严格数字语料（合法两边同值，拒绝两边同拒）；`nextGate` 对 `phaseGates(..., state.run_schema_version)` 对 `RUN_TYPES` × 可推进 phase × 各 schema version 返回同一 gate 列表。
2. 更新 `tests/contracts/README.md` 的 suite 表与计数、`docs/engineering/testing.md` 的 owner-pair 表。
3. 在临时反向改动（去掉 `nextGate` 的 version 透传）上确认新 spec 变红，再恢复；保留验证记录。
4. 跑 `pnpm test:spec`、`pnpm verify`、`pnpm test:checks`；不修改运行时代码，不新建大批新 harness/gate。

## 方案与取舍

已查 `openspec/rejected/repo.md`：R-052 要求 gate 证明走公开门禁而不是内部 helper 代签；R-049 反对按文件切碎 change。本 issue 只加一个 spec witness 和测试地图，不碰默认 fixture/原型链运行时代码，不新增 gate 文件；用现有的 `SHARED_FORMULAS`/`RUN_TYPES`/`phaseGates` 作为唯一枚举源。选择最小 witness 而非大 registry，因为上一轮研究表明单位应落在可失败的双端语料，而不是新增治理文件。

## 验收标准

- AC1: `owner-pair-parity.spec.ts` 的数值测试遍历 `Object.keys(SHARED_FORMULAS)`，对每个公式至少验证一个基本接受与一个界外/严格解析拒绝；host 接受时 client 值相等，否则 client 必须 null。
- AC2: 同一 spec 遍历 `RUN_TYPES` × 可推进 phase × {7,8,9,10,11,12}（含缺省 legacy），`nextGate().gates` 与 `phaseGates(..., version)` 相等；v8 不包含 `brief` 的边界也由这个枚举覆盖。
- AC3: `tests/contracts/README.md` 对 suite 数/条目与 `docs/engineering/testing.md` 的 owner-pair 表同步；既有 `doc-structure`、`doc-maps` 契约通过。
- AC4: 临时移除 `nextGate` 的 version 参数透传（或恢复 client 的 `Number` 解析）会让 AC1/AC2 至少一处变红；恢复后 `pnpm test:spec` 全绿。
- AC5: 不改 `packages/bizsim-pack/src` 运行时行为，不新增 gate 文件；`pnpm verify` / `pnpm test:checks` PASS。

## Change map

- change_count: 1
- changes: 2026-12-20-owner-pair-parity-witness
- why_this_many: 同一 owner-pair 测试资产（一个新增 witness suite 加测试地图），不是两个独立机制。
- not_split_because: 数值和 navigation 的 witness 共用一个 suite、一张表、一个 change；拆开会让「owner pair 是资产单位」再次只剩口号。
- landing_order: 1/1

## 落地关联

- change: `2026-12-20-owner-pair-parity-witness` (archived 2026-12-20)
- AC1: `tests/contracts/owner-pair-parity.spec.ts` enumerates `Object.keys(SHARED_FORMULAS)`, base acceptance/value parity + per-param `0x10` rejection + comma case.
- AC2: `tests/contracts/owner-pair-parity.spec.ts` enumerates `RUN_TYPES` × advancing phases × `[undefined, 7..12]` with `nextGate` and `phaseGates`, including v8 `brief` boundary.
- AC3: `tests/contracts/README.md` (68 suites) + `docs/engineering/testing.md` Owner-pair witnesses; doc-structure/check-layout batch 22 passed.
- AC4: temporary removal of all 5 `state.run_schema_version` arguments in `packages/bizsim-pack/src/lib/navigation.ts` made `tests/contracts/owner-pair-parity.spec.ts` fail (1 failed); restored and passed. `pnpm test:spec` 156 files / 1584 tests passed.
- AC5: `pnpm verify` 32 gates PASS (2 archive warnings); `pnpm test:checks` 104 files / 860 tests passed; no runtime behavior changed; independent reviewer APPROVED at `e9760c51`.
