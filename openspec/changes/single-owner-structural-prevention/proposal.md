# Proposal: single-owner-structural-prevention

## Why

Round 3 的 18 张非黑洞 P1/P2 与 `BUG-908` P0 均源自三类构造期缺陷：同一规则存在第二份事实或清单（`projectionFingerprint` 手列字段、三处 `staleOwner` 判定、`retry-breaker` 自判只读工具）、调用方需手工记得守卫义务（各 CLI 子命令自查 `BSIM_CASES`、各写者自调 `assertAgentPack`）、以及 fail-open 哨兵值与非穷尽分支（`maxSeq: number | null`、`superseded` 落入 `else` 分支）。直接删除第二实现与调用方义务、用判别联合和穷尽 `switch` 堵住非法状态，比再加一张 owner-pair 登记门禁更根本。

Source issue: [`_backlog/issues/2026-12-21-single-owner-structural-prevention.md`](../../../_backlog/issues/2026-12-21-single-owner-structural-prevention.md).

## 可观察断言

- 入口: `bsim` CLI 分发入口、`mutateState`/`mutateStateWithAudit`/`withGuardedCaseLock`、`attachSession`/`session/enter`/`session-link`、`retry-breaker`、`publishRun`、客户端 `projectionFingerprint`/`deriveCaseSituation`/`deriveStageSpine`
- 看到: 所有对外行为保持兼容既有契约；非 `doctor` 的全部 `COMMANDS` 在唯一入口拒绝 `BSIM_CASES`；三处 stale-owner 复用同一 `canRelinkStaleOwner`；`projectionFingerprint` 对任意未列名嵌套字段变更敏感且键序无关；`mutateState`/`mutateStateWithAudit`/`withGuardedCaseLock` 默认在锁内拒绝 `agent_pack` 不匹配；`PresentWatermark` 与 `RUN_STATUSES` 均采用穷尽 `switch` + `assertNever`
- 反例: 删除 `cli-main.ts` 的 `assertNoLegacyCasesEnv()` 或 `state.ts` 的默认 `assertAgentPackCompat()`，或向 `ProjectionData` 注入未列名字段变化，对应回归测试立即变红

## What Changes

- `cli-main.ts` 统一拦截 `BSIM_CASES`（豁免 `doctor`/`--which`/`--version`/`--help`），移除 `start.ts` 重复检查。
- `trace.ts` 导出唯一 `canRelinkStaleOwner`，供 `attachSession`、`host/workspace.ts`、`host/session-link.ts` 共同复用。
- 将 `stableStringify` 下沉至 `shared/contracts.ts`（`lib/value.ts` re-export 保持兼容），`projectionFingerprint` 改用 `stableStringify(data)`。
- `typed-tools.ts` 导出穷尽映射 `BIZSIM_HOST_TOOL_READONLY` 与 `isReadOnlyBizSimHostTool`，`retry-breaker.ts` 通过单一 `isBreakerExemptToolCall` 在 observer 与 guard 两侧复用（说明：现状两侧均已豁免只读调用，本项为单主人穷尽收口）。
- `state.ts` 内置无环 `assertAgentPackCompat` 与 `SUPPORTED_SCHEMA_MIN`（`compat.ts` 与 `gates/agent-pack.ts` 复用），`mutateState` / `mutateStateWithAudit` 默认在锁内强制校验（仅 `pack-accept.ts` 传 `allowPackMismatch: true`），并导出 `withGuardedCaseLock` 供 case 写入口复用。
- `present-receipt.ts` 暴露判别联合 `PresentWatermark`（保持磁盘 `max_seq` schema 兼容），`publish.ts` 穷尽 `switch` + `assertNever`。
- `shared/contracts.ts` 导出 `assertNever` 与穷尽 `classifyRunStatus`，`situation.ts` 与 `stage-spine.ts` 复用。
- 明确不做：不新增 spec delta（`x-conforms-to` 既有 requirement）；不改 `vendor/dsh`；不改变 `logs/present.invalidated.json` 磁盘格式；不放宽任何基线。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/{cli-main,commands/start,commands/check,commands/brief,commands/research,commands/ledger}.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `packages/bizsim-pack/src/lib/{value,state,compat,gates/agent-pack,pack-accept,trace,present-receipt,publish,methods/run-calc}.ts`, `packages/bizsim-pack/src/host/{workspace,session-link,typed-tools,retry-breaker}.ts`, `packages/bizsim-pack/src/client/contract/{store,situation,stage-spine}.ts`
- Compatibility: 完全向后兼容既有 CLI、磁盘 JSON schema、Host 与 Client 契约
- Acceptance: `pnpm build:pack && pnpm verify:closeout && pnpm test:client:whole && pnpm test:page` + 独立 subagent reviewer

## Decomposition

- source_issue: `2026-12-21-single-owner-structural-prevention`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: 7 项均为不改变对外产品行为的单主人结构收口（`x-conforms-to` 既有 requirement），共享一次构建、客户端整装与归档。
- not_split_because: 同一预防目标（删除第二实现、调用方义务与 fail-open 哨兵），单次有界落地即可一起审查验证。
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/state.ts` + `packages/bizsim-pack/src/shared/contracts.ts`
- seam: protocol
- bounded question: 如何删除 7 处第二实现、调用方手工义务与 fail-open 哨兵且不产生循环依赖或对外行为回归？
- adjacent contracts: `run/protocol`, `run/evidence`, `platform/deployment`, `platform/host-boundary`, `cockpit/ui`
- evidence seam: `spec` + `e2e` + `wholeClient` + `dom-replay`
- not in scope: 新增外部依赖、修改 `vendor/dsh`、修改磁盘 schema、重做 `mutants/run.ts`
- triggered policies: `CHARTER.md` §2, §3, §12, §14, §15

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/{shared/contracts,lib/state,lib/trace,lib/present-receipt,host/typed-tools}.ts` + `scripts/bsim/cli-main.ts`
- discovery entry: `openspec/specs/` (`x-conforms-to`)
- earliest capture layer: `spec`（各单主人 contract/parity 测试）+ `wholeClient` / `dom-replay`
