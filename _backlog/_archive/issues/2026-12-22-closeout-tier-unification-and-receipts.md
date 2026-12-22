---
status: 已结
opened: 2026-12-22
type: Task
review: agent
reviewed: 2026-12-22
reviewer: subagent:6c07b10c-bf74-4c49-8308-fa90fe2aae05
review_note: AC1: tools/dev/lane-router.ts + tools/dev/verify-closeout.ts + package.json; AC2: tools/dev/closeout-receipt.ts + tests/checks/dev/closeout-receipt.test.ts + tools/openspec/archive-change.ts + tools/dev/pre-push.ts; AC3: tests/checks/eval/eval-self-check.test.ts + tests/contracts/dsh-host-contracts.spec.ts + tests/contracts/dsh-client-contracts.spec.ts + checks/gates/index.ts + tests/checks/verify/local-gates.test.ts; AC4: pnpm verify:closeout measured in openspec/changes/closeout-tier-unification-and-receipts/tasks.md (docs cold 19.8-22.9s, hit 0.96s env -u CI, tools cold 94.1-111.0s vs 304s before); AC5: docs/engineering/dev-loop.md + docs/engineering/testing.md + tools/dev/README.md + tests/checks/README.md + tests/checks/verify/verify-entry.test.ts, pnpm verify --strict-warnings 32/32 PASS, pnpm test:checks 108/108 PASS, reviewer APPROVED.
---

# Issue: Closeout Wave 2: unify lane-router tiers, add content-addressed receipts, and remove compute bottlenecks

## 问题与期望结果

12-13 搭好的路径分档体系在 12-20～12-22 被三次加码的 `verify:closeout`（当前为无分档的 `pnpm verify && pnpm test:coverage`，实测 `5m04s`）击穿，仓内出现 `pre-push.ts`、`archive-change.ts`、`openspec.ts`、`package.json` 四处各说各话的收尾契约；同时缺少内容寻址收据导致同一棵未改代码树反复重跑，且管线内部存在多处重复计算。

期望结果：
1. 抽取唯一路径路由真理（拟建 lane-router.ts），由 `pre-push.ts`、verify-closeout.ts、`archive-change.ts` 共同消费，消除无分档本地 `test:coverage`。
2. 落地合规的内容寻址验证收据（拟建 closeout-receipt.ts，`codeDigest` + `docsDigest` 落在 `runtime/cache/closeout-receipts/`），同内容免重跑、改 1 字节必失效、`CI=true`/`--no-cache` 强制绕过。
3. 零断言损失削掉 4 块实测性能肥肉：合并 `eval-runner` / `eval-self-check` 重复 self-check、复用 `dsh-client-contracts` / `dsh-host-contracts` 的 TS `SourceFile` 缓存、消除日常收尾双份 tarball 安装、在 `checks/gates/index.ts` 为重型子进程并发加限流。

## 当前情况

- `package.json#scripts.verify:closeout` 为 `pnpm verify && pnpm test:coverage`（实测 `5m04s`，351 文件 / 3232 测试），连 0 字节产品代码的工具改动也被引导跑全量覆盖率。
- `tools/dev/pre-push.ts` 已按路径分档，而 `tools/openspec/archive-change.ts` 仍提示 `CI/release owns pnpm test:coverage`，`checks/gates/openspec.ts` 只要求碰 `src`/`scripts` 的改动跑 `test:spec + test:e2e`。
- 2026-12-22 `junit.xml` 显示：`dsh-client-contracts.spec.ts` `90.3s`、`dsh-host-contracts.spec.ts` `56.2s`（重复创建 TS Program）、`eval-runner.test.ts` `60.9s` + `eval-self-check.test.ts` `56.4s`（重复启动 self-check）、`pack-install.entry.ts` `24.3s`（与 `verify` 的 `pack-install` 重复打包装包）。
- `checks/gates/index.ts` 的 `runAllGatesConcurrently` 对全部 `ASYNC_FIRST_GATES` 无上限并发启动，多进程争抢 CPU 使 `verify` 波动至 `25–50s`。

## 未决问题

无（方案已在 2026-12-22 根治蓝图中拍板）。

## 下一步

Wave 1 归档后移至 `待落地`，通过 `pnpm openspec:new closeout-tier-unification-and-receipts --issue 2026-12-22-closeout-tier-unification-and-receipts --domain repo --no-spec` 落地，经独立 reviewer 复核后归档。

## 方案与取舍

已排查 `openspec/rejected/repo.md` 与 `openspec/triggers.md`：
- **R-053（关键边界）**：R-053 禁止跨提交复用陈旧 `pack-install` smoke 报告与放松基线。本卡收据是按完整文件字节哈希（`codeDigest` + `docsDigest`）索引的内容寻址缓存：代码改 1 字节即失效，`CI=true` 与 `--no-cache` 始终绕过；`coverage-baseline.json`、`mutants/baseline.json`、全量 CI matrix 丝毫不松。
- **R-052**：不删、不跳过任何测试断言，也不把公开证明换成内部 helper。
- **R-049**：Wave 2 聚焦“单一路径分档 + 内容寻址收据 + 验证性能去肥”一个内聚目标，开 1 个 change。
- **R-055**：收据存于已登记的 `runtime/cache/` 槽位。
- **R-001**：`vendor/dsh` 严格只读。
- **triggers.md**：无新增触发。

## 验收标准

- AC1: 拟建 lane-router.ts 成为 `pre-push.ts` 与 verify-closeout.ts 的唯一路径分档源；`package.json` 的 `verify:closeout` 指向拟建 verify-closeout.ts（支持 `--print`/`--full`/`--no-cache`/`--base`/`--files`），且 `--full` 仍包含 `test:coverage`。
- AC2: 拟建 closeout-receipt.ts 落盘 `runtime/cache/closeout-receipts/<codeDigest>.json`；拟建 closeout-receipt.test.ts 证明：1 字节代码变动必失效、仅改文档保持 `codeDigest` 命中代码测试而文档检查失效、`CI=true` 与 `--no-cache` 必绕过；`archive-change.ts` 与 `pre-push.ts` 复用收据。
- AC3: 四块性能肥肉零断言损失收口：`eval-runner` / `eval-self-check` 去重、`dsh-client-contracts` / `dsh-host-contracts` 复用 TS `SourceFile` 缓存、日常 pack closeout 不双跑 tarball 安装、`runAllGatesConcurrently` 限流重型子进程；前后耗时实测写入 Delivery Record。
- AC4: 实测达成目标量级：tools/docs closeout `≤35s`（原 `5m04s`）、pack 首趟 closeout 明显下降、仅改 `tasks.md`/`docs/` 复验 `≤5s`（收据命中）、`verify` 并发稳定性提升且结果与 `runAllGates` 等价。
- AC5: 文档（`tools/dev/README.md`、`tests/checks/README.md`、`docs/engineering/dev-loop.md`、`docs/engineering/testing.md`）与 `verify-entry.test.ts` 同步更新；`pnpm verify --strict-warnings && pnpm test:checks` 通过；独立 `subagent:<id>` 复核通过。

## Change map

- change_count: 1
- changes: closeout-tier-unification-and-receipts
- carried_by: none
- why_this_many: 统一路由、内容寻址收据与四块计算去肥共同实现“closeout 按面付费且同内容免重跑”，属同一验证执行层变化。
- not_split_because: 路由与收据直接决定 `verify-closeout.ts` 跑什么及何时命中缓存，性能去肥在同一验收度量下核对前后收益，合一落地可避免中间反复改契约。
- landing_order: 1/1

## 落地关联

- change: `closeout-tier-unification-and-receipts` (archived 2026-12-22)
