# Design

## Context

- `EscapeBucketCounts` (tools/backlog/archive-ledger.ts) 已有 byLane/byBarrier/byPrefix，无 bySource；旧 `escape-stats.json` 桶里没有该字段。
- `probes/e2e/journey.ts` 跑 19 条 journey 前不检查 fixture 的 `agent_pack`；`pack-id.ts` 的 `compareAgentPack`/`packIdentity` 已能给出 identity 比较。
- `tests/contracts/client-strict-context-matrix.spec.ts` 已有 `resumePendingCaseInChat` 的 strict proxy 行；`installReadOnlyViewerComposerLock` 的 conversation 读法尚未有行。
- Checked rejected: none: `pnpm openspec:rejected --domain cockpit` 的 R-043..R-046 不涉及（不改 bundle/route/不把 Chrome 塞进 pnpm test）。

## Goals / Non-Goals

- Goal: escape-rate 可看 by-source；旧 fixture 在跑 journey 前被拒绝；strict-context 规则写进 testing.md 并扩一行。
- Non-goal: 不改产品行为、不改 vendor、不新增 ledger。

## Decisions

- `bySource` 是 bucket 的可选字段：`validateBucket` 只在存在时校验，`readBucket` 缺省为 `{}`，`mergeEscapeBuckets` 用 `?? {}`。GC 写出的新桶会带 `bySource`。
- 新增 `probes/e2e/fixture-freshness.ts`：`staleFixtureRuns`/`fixtureFreshnessError` 纯函数，journey 在 `--fixtures` 处理之后、journey 运行之前调用。
- testing.md 在 UI/UX pre-merge contract 之后加一段 strict Cordis context 矩阵规则。

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `staleFixtureRuns` | 无 runs 目录 → [] | 坏 state.json → 跳过 | unpinned 不拦；mismatch → 拒绝 | current → 放行 | n/a | 重建 fixture 后放行 |
| `bySource` bucket | 旧桶无字段 → {} | 非数字记录 → 0 | 旧 escape-stats 可读 | 新桶写 bySource | n/a | n/a |

## Alternatives

- Promote to openspec/rejected/: no (local tooling guards)

## Risks / Trade-offs

- `sources` 是新增输出字段；只读 show，不影响 gate。旧 escape-stats 的 bySource 缺失会让 sources 少计历史桶（本轮热窗口数据齐全）。

## Migration Plan

none
