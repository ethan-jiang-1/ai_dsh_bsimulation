---
status: 已结
opened: 2026-12-21
type: Task
review: agent
reviewed: 2026-12-21
reviewer: subagent:ab4b822e-bde8-4b0a-bbad-3db6a3084e90
review_note: Independent reviewer APPROVE after blocking-fix re-audit. AC1: packages/bizsim-pack/scripts/bsim/cli-main.ts + tests/cli/command-matrix.spec.ts; AC2: packages/bizsim-pack/src/lib/trace.ts + tests/lib/host/host-session-link.spec.ts; AC3: packages/bizsim-pack/src/shared/contracts.ts + src/client/contract/store.ts + tests/contracts/situation-engine.spec.ts; AC4: packages/bizsim-pack/src/host/typed-tools.ts + src/host/retry-breaker.ts + tests/lib/host/host-reanchor-and-breaker.spec.ts; AC5: packages/bizsim-pack/src/lib/state.ts + tests/lib/run/lock-internals.spec.ts + tests/cli/agent-pack-writers.e2e.ts + tests/contracts/module-surface.spec.ts; AC6: packages/bizsim-pack/src/lib/present-receipt.ts + src/lib/publish.ts + tests/lib/evidence/present-receipt.spec.ts; AC7: packages/bizsim-pack/src/shared/contracts.ts + src/client/contract/{situation,stage-spine}.ts + tests/contracts/stage-spine.spec.ts; AC8: pnpm build:pack + pnpm verify:closeout (32 gates, 169 spec/1645, 68 e2e/644) + pnpm test:client:whole (6/46) + pnpm test:page (exit 0, problems=[], exceptions=[], leaked=[])
---

# Issue: single-owner-structural-prevention

## 问题与期望结果

Round 3 的 18 张非黑洞 P1/P2（以及 `BUG-908` P0）都来自三类构造期缺陷：第二份事实/清单漂移、调用方手工记住的守卫义务、以及 fail-open 哨兵值/非穷尽分支。与其给双实现登记 owner-pair 门禁，不如直接删除第二实现与调用方义务，并把安全临界状态改成判别联合与穷尽 `switch`。

## 当前情况

1. `cli-main.ts` 未在唯一分发入口统一拦截 `BSIM_CASES`，导致各子命令各自重复检查（`start.ts`、`workspace.ts`、`runs.ts`）。
2. `canRelinkStaleOwner` 逻辑在 `src/lib/trace.ts`、`src/host/workspace.ts`、`src/host/session-link.ts` 三处各写一份。
3. `projectionFingerprint`（`src/client/contract/store.ts`）手工列举 18 个字段，漏列任意字段都会导致 UI 静默不刷新（`BUG-894` 同类）。
4. `retry-breaker.ts` 在 observer 与 guard 里通过字符串分支自判只读工具，未与 `typed-tools.ts` 的 `BizSimHostToolName` 穷尽绑定。
5. `mutateState` / `mutateStateWithAudit` 默认不校验 `agent_pack` 兼容性，需每个调用方手工记得先调 `assertAgentPack`（`BUG-890`/`907` 同类）。
6. `PresentEvidenceInvalidation` 用 `maxSeq: number | null` 表达「序号水位」与「无可读日志须按时间 fail-closed」两种语义（`BUG-908` 同类）。
7. `situation.ts` 与 `stage-spine.ts` 用 `if/else` 处理 `run.status`，缺少针对 `RUN_STATUSES` 的穷尽分类与 `assertNever` 护栏（`BUG-895` 同类）。

## 未决问题

无（repo owner 已拍板一次性完成 7 项单主人结构收口）。

## 下一步

移至 `待落地` 并创建 `x-conforms-to` OpenSpec change `single-owner-structural-prevention`。

## 方案与取舍

- 已核查 `openspec/rejected/`（`R-001`, `R-003`, `R-019`, `R-020`, `R-023`, `R-024`, `R-049`）与 `openspec/triggers.md`：不新增并行状态文件或第二控制面，保持 `bsim` 为唯一 `state.json` 写者；不改 `vendor/dsh`；保持 `logs/present.invalidated.json` 磁盘 schema 向后兼容。
- `retry-breaker.ts` 现状核查确认 observer 与 guard 两侧均已调用 `isReadOnlyTypedToolCall`，本项属于**单主人穷尽收口**（将只读语义上收至 `typed-tools.ts` 的 `BIZSIM_HOST_TOOL_READONLY`），而非修复已存在的漏判。
- `state.ts` 校验 `agent_pack` 须保持无环依赖：`pack-id.ts` 不依赖 `state.ts`，将 `SUPPORTED_SCHEMA_MIN` 与 `assertAgentPackCompat` 放进无环路径并让 `gates/agent-pack.ts` 委托复用。

## 验收标准

- AC1: `cli-main.ts` 在唯一入口拦截 `BSIM_CASES`（豁免 `doctor`/`--which`/`--version`/`--help`），`start.ts` 移除重复检查，并有自动枚举 `Object.keys(COMMANDS)` 的测试（遵守 `R-057`）。
- AC2: `trace.ts` 导出唯一 `canRelinkStaleOwner` 并被 `attachSession`、`host/workspace.ts`、`host/session-link.ts` 共同调用，附三处一致的 parity 测试。
- AC3: `projectionFingerprint` 改为排除易变 `observed_at` 后的全量规范化 `stableStringify` 序列化，附未列名字段变更敏感性、`observed_at` 稳定性与键序稳定性测试。
- AC4: `typed-tools.ts` 导出穷尽类型 `BIZSIM_HOST_TOOL_READONLY` 与 `isReadOnlyBizSimHostTool`，`retry-breaker.ts` 通过单一 `isBreakerExemptToolCall` 复用（含穷尽性 + 已触发熔断器放行 `bizsim_check`/只读 `bizsim_calc` 并拒绝 `bizsim_calc({ write: true })` 测试）。
- AC5: `mutateState` / `mutateStateWithAudit` 默认在锁内强制 `assertAgentPack`（仅 `allowPackMismatch: true` 显式豁免，用于 `pack-accept.ts`），并提供 `withGuardedCaseLock` 供 case 写入口（`writeTrace`、`commands/check.ts`、`commands/brief.ts`、`commands/research.ts`、`commands/ledger.ts`、`lib/methods/run-calc.ts`）使用。
- AC6: `present-receipt.ts` 暴露判别联合 `PresentWatermark = { kind: 'seq'; maxSeq: number } | { kind: 'since_rerun' }`（磁盘 `max_seq` 兼容），`publish.ts` 穷尽 `switch` + `assertNever`。
- AC7: `situation.ts` 与 `stage-spine.ts` 用穷尽 `switch` + `assertNever` 分类 `RUN_STATUSES`，附完整 `RUN_STATUSES × RUN_PHASES` 矩阵测试。
- AC8: 通过 `pnpm build:pack && pnpm verify:closeout && pnpm test:client:whole && pnpm test:page` 与独立 subagent reviewer 复核（如新增 wiring mutant，需同步刷新 `mutants/baseline.json` 并过 `baseline-guard`）。

## Change map

- change_count: 1
- changes: single-owner-structural-prevention
- why_this_many: 7 项均为不改变对外产品行为的单主人结构收口（`x-conforms-to` 既有 requirement），共享一次构建、客户端整装与归档。
- not_split_because: 同一预防目标（删除第二实现、调用方义务与 fail-open 哨兵），单次有界落地即可一起审查验证。
- landing_order: 1/1

## 落地关联

- change: `single-owner-structural-prevention` (archived 2026-12-21)
