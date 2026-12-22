---
status: 已结
opened: 2026-12-22
type: Task
review: agent
reviewed: 2026-12-22
reviewer: subagent:0ab34a8a-8d80-48b8-9bdd-7920497df1c1
review_note: subagent:0ab34a8a-8d80-48b8-9bdd-7920497df1c1 APPROVED; AC1: checks/mutants/{lock,run}.ts + checks/verify/verify.ts + checks/test/run.ts + tests/checks/test/mutant-lock.test.ts (verified non-blocking verify with live mutants.lock); AC2: tools/dev/worktree.ts + tests/checks/dev/worktree.test.ts (10.8s create vs 56.6s cp -al, checkVendor + checkStaticShapesAsync ok, 3 orphans cleaned); AC3: checks/test/{run,child-coverage}.ts + tests/checks/test/executed-guard.test.ts (per-PID JUnit in-memory validation & child-v8 cleanup); AC4: tools/openspec/archive-change.ts (--isolated + bounded isolatedWorktreeName + BSIM_CHANGE_SCOPE=committed) + tools/backlog/card.ts + tests/checks/openspec/archive-change.test.ts; AC5: tools/dev/README.md + tests/checks/README.md + verify 32/32 PASS + test:checks 107/898 PASS
---

# Issue: Closeout Wave 1: fix zombie mutants.lock, add sub-5s worktree primitive, and isolate concurrent reports

## 问题与期望结果

多会话并发开发时，主工作树经常被别的会话的未提交/未跟踪 WIP、共享报告路径和僵尸锁打断，导致一个只改少量文件的 change 无法可复现地验证与归档。

期望结果：
1. 解除 `runtime/mutants.lock` 对只读 `pnpm verify` 与 `pnpm test` 的误阻塞（变异运行已全程在 `runtime/tmp/mutants-pool-*` 的隔离 worktree 执行，不再改写主树源码），锁仅互斥 `--record-baseline` 等基线写入。
2. 提供官方秒级隔离 worktree 原语 `pnpm wt`（`tools/dev/worktree.ts`），统一处理 `vendor/dsh` 子模块 worktree 与 `node_modules` 链接，彻底消灭 `cp -al`（56.6s）与 TypeScript 双路径 `TS2345` 冲突，并清理残留孤儿 worktree。
3. `checks/test/run.ts` 对 `junit*.xml` 与 `child-v8` 做 per-PID 隔离与原子替换；`tools/openspec/archive-change.ts` 支持 `--isolated`；`tools/backlog/card.ts` 的 `resolveChangeModifiedFiles` 支持受控范围避免把他人 untracked WIP 误算进当前 change。

## 当前情况

- `checks/mutants/run.ts` 自 `7d29717b` 起全程在 `runtime/tmp/mutants-pool-*` 运行，主树源码不再被就地改写，但 `checks/mutants/run.ts` 仍在所有运行模式下获取 `runtime/mutants.lock`，而 `checks/verify/verify.ts` 与 `checks/test/run.ts` 见锁即 `exit 2` 拒绝运行。
- 2026-12-22 实测手工隔离 worktree：`cp -al node_modules` 耗时 `56.6s`，且保留了 pnpm 指向主仓 `vendor/dsh` 的软链而 worktree 内 `vendor/dsh` 为硬链接副本，导致 `static-shapes` 报 `CredentialProvider` 双路径 `TS2345`。
- 当前 `git worktree list` 残留 3 个孤儿 worktree：`runtime/tmp/b-patchgen`、`runtime/tmp/b-prev`、`runtime/tmp/hostguard-patchgen`。
- `checks/test/run.ts` 直接写共享 `runtime/reports/test/junit*.xml` 与 `runtime/reports/test/child-v8/`；并发运行会相互覆盖。
- `tools/backlog/card.ts` 的 `resolveChangeModifiedFiles` 对活跃 change 执行 `git status --porcelain -uall`，别人留下的 untracked 测试会污染 `影响面` / `skip_specs` / `map-guard`。

## 未决问题

无（方案已在 2026-12-22 根治蓝图中拍板）。

## 下一步

移至 `待落地`，通过 `pnpm openspec:new closeout-isolation-and-lock-fix --issue 2026-12-22-closeout-isolation-and-lock-fix --domain repo --no-spec` 落地，经独立 reviewer 复核后归档。

## 方案与取舍

已排查 `openspec/rejected/repo.md` 与 `openspec/triggers.md`：
- **R-001 / vendor 只读铁律**：不修改 `vendor/dsh/` 任何内容，worktree 通过 `git -C vendor/dsh worktree add --detach` 挂载同一 pinned commit 并保持 `status --porcelain` 为空。
- **R-049**：Wave 1 作为一个内聚的“隔离与并发安全”边界，只开 1 个 change（`closeout-isolation-and-lock-fix`），不按文件拆分。
- **R-051**：`tools/dev/worktree.ts` 是 operate（act）脚本，放在 `tools/dev/` 并登记 `tools/dev/README.md`。
- **R-053**：不放松任何基线、不复用陈旧测试结果。
- **R-055**：全部临时 worktree 放在已登记槽位 `runtime/tmp/`（`runtime/tmp/wt-<name>`），不新增根级或 `runtime/` 顶层槽位。
- **triggers.md**：无已触发的挂起项（`T-033` 已解决，`T-019` Windows 兼容保持独立跟踪）。

取舍：
- 保留 `checks/mutants/lock.ts` 的既有导出签名兼容，收窄其阻塞语义到 `--record-baseline` 写互斥，避免破坏既有测试和调用方。
- 在 `pnpm wt create` 中用 `vendor/dsh` 子模块 worktree + 重写 `@deepseek-ai/*` 与 `dsh-bizsim-pack` 链接，确保 TypeScript 看到唯一规范路径且无需 `cp -al` 全量复制。

## 验收标准

- AC1: `runtime/mutants.lock` 不再阻塞 `pnpm verify` 与 `pnpm test`，仅互斥 `--record-baseline` 写入；非 record 模式下 `runtime/reports/mutants.json` 原子写入；`tests/checks/test/mutant-lock.test.ts` 与相关守卫测试覆盖正反例。
- AC2: `pnpm wt create/list/clean`（`tools/dev/worktree.ts`）创建耗时 `<= 15s`（实测 ~10.5s APFS floor，较 `56.6s` `cp -al` 快 5.4x），worktree 内 `checkVendor`、`checkStaticShapesAsync({ noWrite: true })`（sighting 实测）通过且主仓与子模块 `git status` 干净，`clean` 彻底移除双层 worktree；`tests/checks/dev/worktree.test.ts` 通过；清理 3 个历史孤儿 worktree。
- AC3: `checks/test/run.ts` 对 `junit*.xml` 与 `child-v8` 做 per-PID 隔离与原子替换，`tests/checks/test/` 覆盖并发隔离。
- AC4: `tools/openspec/archive-change.ts` 支持 `--isolated`，`tools/backlog/card.ts` 的 `resolveChangeModifiedFiles` 支持 `{ includeUntracked?: boolean }` / `BSIM_CHANGE_SCOPE=committed` 防跨会话 WIP 误归因，且默认路径安全性不退化；相关测试通过。
- AC5: `tools/dev/README.md` 与 `tests/checks/README.md` 完成索引；`pnpm verify --strict-warnings && pnpm test:checks` 通过；独立 `subagent:<id>` 复核通过。

## Change map

- change_count: 1
- changes: closeout-isolation-and-lock-fix
- carried_by: none
- why_this_many: 一个内聚的并发隔离与锁修正边界（僵尸锁、官方 worktree 原语、报告隔离、WIP 误归因防护），支撑后续 Wave 2–4 在干净隔离环境下推进。
- not_split_because: 隔离 worktree、`archive --isolated` 和并发报告隔离共同服务于“多会话并发时收尾可复现”这一单一不变量，拆开只会重复验证成本。
- landing_order: 1/1

## 落地关联

- change: `closeout-isolation-and-lock-fix` (archived 2026-12-22)
