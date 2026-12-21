# Design

## Context

- Touched plane: deterministic software plane（CLI 分发、case 状态写通道、session relink、host retry-breaker、publish 水位、client projection 派生与指纹）。
- Checked rejected: `R-001`（`vendor/dsh` 只读）、`R-019`（唯一 `state.json` 写者）、`R-020`（workspace/session 绑定）、`R-024`（单通道 fail-closed I/O）、`R-028`（兼容版本范围）、`R-049`（单一 change 归并）、`R-057`（测试自动枚举 `COMMANDS`）。

## Goals / Non-Goals

- Goals: 对全部 7 项给出明确的「删掉了哪份事实副本或调用者义务」，并保持模块依赖无环、零行为回归。
- Non-Goals: 不改 `logs/present.invalidated.json` 磁盘字段（保留 `max_seq`）；不改变 `bsim doctor` 对 `BSIM_CASES` 的结构化诊断行为。

## Decisions

| # | 收口项 | 删掉了哪份事实副本或调用者义务 |
|---|---|---|
| 1 | `cli-main.ts` 统一 `BSIM_CASES` 拦截 | 删除 `commands/start.ts` 等 CLI 入口各自记得检查 `BSIM_CASES` 的义务（保留 `workspace.ts` / `runs.ts` 给直接库调用方；豁免 `doctor`） |
| 2 | `trace.ts` `canRelinkStaleOwner` | 删除 `attachSession`、`validateEnterTarget`、`ownerAllowsLink` 三处手抄的 stale-owner 判定副本 |
| 3 | `projectionFingerprint` 用 `stableStringify` | 删除 `store.ts` 里手列 18 个字段的投影指纹副本；`stableStringify` 下沉 `shared/contracts.ts` 并由 `lib/value.ts` re-export，避免前后端重复 |
| 4 | `typed-tools.ts` `BIZSIM_HOST_TOOL_READONLY` | 删除 `retry-breaker.ts` 里与工具名脱节的字符串分支副本；用 `Record<BizSimHostToolName, ...>` 编译期穷尽约束（说明：现状 observer/guard 均已调用旧 helper，本次为单主人收口） |
| 5 | `state.ts` 内置 `assertAgentPackCompat` + `withGuardedCaseLock` | 删除调用方在 `mutateState`/`mutateStateWithAudit` 前手工记得调 `assertAgentPack` 的义务；`SUPPORTED_SCHEMA_MIN` 与校验逻辑留在无环的 `state.ts`，`compat.ts` 与 `gates/agent-pack.ts` 复用；仅 `pack-accept.ts` 显式传 `allowPackMismatch: true` |
| 6 | `PresentWatermark` 判别联合 | 删除 `maxSeq: number | null` 双重语义哨兵，改 `{ kind: 'seq'; maxSeq: number } | { kind: 'since_rerun' }`，在 `publish.ts` 用穷尽 `switch` + `assertNever` |
| 7 | `classifyRunStatus` + `assertNever` | 删除 `situation.ts` / `stage-spine.ts` 散落的终态/阻塞状态字符串分支 |

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `cli-main.ts` `assertNoLegacyCasesEnv` | `BSIM_CASES` 未设或空白放行 | 任意非空值一律在分发前拒绝（除 `doctor`/`--help`/`--version`/`--which`） | 旧环境变量名仍显式报错 | 新 `--workspace` 正常放行 | 无 session 状态 | 取消环境变量即可重试 |
| `state.ts` `assertAgentPackCompat`（锁内） | legacy 无 `agent_pack` / 无 `run_schema_version` 放行 | `RUN_RECORD.md` 声明超界版本或无效 digest 拒绝 | 同 schema 不同 digest 默认拒绝，仅 `pack-accept.ts` 显式传 `allowPackMismatch: true` | 匹配 pack 或已 `pack_accept` 放行 | 锁内读取，同/新 session 一致 | 拒绝零写入，`accept-pack` 后重试成功 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `state.ts` `assertAgentPackCompat`（锁内） | 依赖 `caseFiles` / `readState` 既有 symlink containment | 读取失败抛错、零状态写入 |
| `cli-main.ts` `assertNoLegacyCasesEnv` | 纯环境变量检查，不触碰文件系统 | 纯环境变量检查 |

## Alternatives

- 维持双实现并新增 owner-pair 登记门禁：违背 `simple-reliable-control.md` 与 `docs/engineering/testing.md`「删掉副本」。
- 在 `state.ts` 中反向 import `gates/agent-pack.ts`：引入循环依赖（`agent-pack.ts` 已 import `state.ts`）。
- Promote to openspec/rejected/: no (各收口项均已受 `R-019`/`R-020`/`R-024`/`R-049`/`R-057` 覆盖，无新增禁区)

## Risks / Trade-offs

- 若有测试直接调 `mutateState` 篡改 pack-mismatched 夹具，会立即暴露为 fail-closed（符合安全预期，需在 `pack-accept` 外显式修正夹具或声明理由）。

## Migration Plan

- `none`（无磁盘格式变更；`logs/present.invalidated.json` 保留 `max_seq`）。
