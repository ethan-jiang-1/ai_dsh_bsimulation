# Design

## Context

- Plane: both (`deterministic software plane` + `model-visible agent plane` for `presets/lead/skills/basis/SKILL.md` body only).
- Checked rejected: R-001, R-015, R-019, R-028, R-032, R-033, R-049
- Existing `src/lib/document.ts` parses G1–G21 Markdown tables with exact `startLine`/`endLine` positions, `src/lib/write.ts` enforces G19 atomic writes with `{ rejectSymlinks: true }`, and `src/lib/state.ts` provides `withGuardedCaseLock`.
- Hard ceilings respected: zero edits to `vendor/dsh/`, zero edits to `preset.patch.yml` (`16,463 / 16,500 B`), zero edits to `basis/SKILL.md` YAML frontmatter (`skillCatalogBytes: 1,853 / 2,200 B`).

## Goals / Non-Goals

- Goals:
  - `basis/basis.json` is the single structured input source projected deterministically into `basis/BASIS.md ## Basis Items` via locked pre-freeze `bsim basis --write`.
  - v13+ `checkBasis` catches `value`/`unit`/`time_scope` drift and status/`use_mode` contradictions (`conditional` + `base`; 4 ineligible statuses without `blocked`).
  - `eligibleBasisForCalc` rejects all 5 ineligible states (`missing`, `conflicting`, `stale`, `excluded`, `use_mode=blocked`) from every deterministic calculation and Studio `numericBasis`, while allowing `conditional` in `scenario`/`sensitivity` and emitting sorted `conditional_refs`.
- Non-Goals:
  - No automatic migration of v7–v12 cases (`R-028`).
  - No `what-if` multi-scenario `overrides` (2/3) or `DECISION.json` cross-check (3/3).
  - No silent unit/currency conversion (`R-033`).

## Decisions

1. **Schema Version (`state.ts`)**: Bump `RUN_SCHEMA_VERSION` from `12` to `13`; keep `SUPPORTED_SCHEMA_MIN = 7`. `v7–v12` runs (including `specimens/cafe-payback` at `v12`) remain exempt from v13-only Basis agreement, contradiction, and `conditional_refs` checks.
2. **Pre-Freeze Single-Source Projection (`src/lib/basis-render.ts` + `scripts/bsim/commands/basis.ts`)**:
   - `renderBasisItemsTable(items)` outputs canonical 13-column table (`basis_id`, `role`, `source_ref`, `value_kind`, `value`, `unit`, `time_scope`, `materiality`, `use_mode`, `status`, `confidence`, `frame_ref`, `route_or_revisit`), escaping newlines as spaces and unescaped `|` as `\|`.
   - `projectBasisItemsMarkdown(basisMdText, items)` parses with `parseDocument` and `findSection(doc, 'Basis Items')` (throwing `GrammarError` on broken grammar, duplicate heading, or missing section). Replaces `lines.slice(table.startLine, table.endLine)` verbatim when a table exists, preserving all other sections and prose byte-for-byte (or replaces blank/placeholder body when no table exists yet).
   - `writeBasisProjection(runDir)` acquires `withGuardedCaseLock`, refuses terminal/blocked/superseded statuses, refuses `phase !== 'basis'` (hinting `bsim advance <run> --to basis` on `framed`), refuses `basis_digest !== null`, reads both `basis/basis.json` and `basis/BASIS.md` with `{ rejectSymlinks: true }`, validates non-empty `items[]` with `B-\d+` IDs, and writes via `writeAtomic(..., { rejectSymlinks: true })`.
   - `bsim basis <runDir>` without `--write` runs `previewBasisProjection(runDir)` read-only without lock or disk writes.
3. **v13+ `checkBasis` Rules (`src/lib/gates/basis.ts`)**:
   - Require `value`, `unit`, `time_scope` columns on `v13+`.
   - `checkStatusUseMode`: on `v13+`, reject `status === 'conditional' && use_mode === 'base'` and reject `status ∈ INELIGIBLE_BASIS_STATUSES && use_mode !== 'blocked'` in both Markdown and JSON views.
   - `checkViewAgreement`: on `v13+`, also compare `value`, `unit`, `time_scope`. For `value`, strip backticks and trim; when both parse via `parseStrictNumeric`, compare numeric equality; when only one parses numeric, fail; otherwise compare whitespace-normalized text.
4. **5-State Calculator Admission (`src/lib/calc.ts` + methods + host + studio)**:
   - Keep `numericBasisValues(items)` exported for backward compatibility.
   - Export `INELIGIBLE_BASIS_STATUSES = ['missing', 'conflicting', 'stale', 'excluded'] as const` and `eligibleBasisForCalc(items): EligibleBasisResult` returning `{ values, units, conditionalIds, rejected }`.
   - `what-if.ts` (`basisInputs`, `runWhatIfCalc`, `checkDerivedRow`): fail closed on any `rejected` input naming the offending status/`use_mode`; compute sorted unique `conditional_refs` per derived metric and top-level `MethodCalcResult`; write or delete `entry.conditional_refs` in `model.json`; verify exact match in `checkDerivedRow` on `v13+` runs.
   - `multi-period-cashflow.ts` (`loadBasisMaps`, `runCashflowCalc`): reject ineligible basis refs on anchors and strategy `basis_refs`; emit top-level `conditional_refs` when any referenced basis ID is `conditional`.
   - `commands/calc.ts`: append `[conditional: ...]` when `conditional_refs` is non-empty.
   - `host/typed-tools.ts`: add optional `conditional_refs` array property to `CALC_TOOL_OUTPUT_SCHEMA` (top-level and per output item) and populate when non-empty.
   - `cockpit/studio.ts`: skip `INELIGIBLE_BASIS_STATUSES` and `use_mode === 'blocked'` from `model.numericBasis`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `bsim basis --write` | 缺 `basis.json`/`BASIS.md` fail closed | `GrammarError` / 非数组 / 缺 `B-*` 拒绝写入 | `phase !== 'basis'`（含 `framed`/`simulated`/`closed`）或 `basis_digest !== null` 拒绝 | `phase === 'basis' && basis_digest === null` 仅替换 `## Basis Items` | 持 `withGuardedCaseLock`，跨进程串行 | 修正后重跑幂等覆盖 |
| `checkBasis` (v13) | 缺 `value`/`unit`/`time_scope` 列报错 | 仅一侧可数值化或未知枚举报错 | `v7–v12` 豁免三列对账与矛盾组合规则（`R-028`） | `v13+` 强制数值/量纲/口径一致与 `conditional+base`/4态非`blocked` 拦截 | 只读无会话态 | 修正双视图后复检通过 |
| `eligibleBasisForCalc` | 缺 `status` 视为历史无状态跳过 5 态拦截（数值仍须严格解析） | 非对象/非 `B-*`/未知 `status` 拒入 `values` 并记 `rejected` | `v7–v12` 仅豁免 `model.json` 的 `conditional_refs` 对账，仍受 5 态拦截 | `conditional` 放行并写入 `conditionalIds` / `conditional_refs`；5 态硬拒 | 纯函数无状态 | 升级 `conditional→usable` 后重算自动清除 `conditional_refs` |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `bsim basis --write` | `basis/basis.json` 与 `basis/BASIS.md` 均启用 `{ rejectSymlinks: true }`，读写双拒 | 目录/权限/坏 JSON fail closed，原文件零改动 |
| `checkBasis` / `eligibleBasisForCalc` | 既有 `read.ts` containment 拦截逃逸软链 | 坏 JSON/缺失返回错误数据，不抛异常 |

## Alternatives

- Keep `value`/`unit`/`time_scope` excluded from `checkViewAgreement`: rejected — lets 10x numeric drift pass `basis` gate silently.
- Block `conditional` items from all deterministic calculations: rejected — prevents valid sensitivity/scenario modeling; instead forbid `conditional + base` and emit explicit `conditional_refs`.
- Promote to openspec/rejected/: no (reuses existing R-019, R-028, R-032, R-033)

## Risks / Trade-offs

- Existing `freshRun()` fixtures in tests that mix `missing`/`conflicting` with `use_mode: base` on unrelated rule tests will hit the new v13 contradiction check; migrate those fixtures to `use_mode: blocked` rather than weakening the gate.
- `basis/SKILL.md` body edit shifts `snapshots/surface/assembled.json` `skillBodyBytes` only (`patchBytes` and `skillCatalogBytes` remain unchanged).

## Migration Plan

none (zero auto-migration; `v7–v12` runs stay readable and evaluable under `R-028`)

## Open Questions

none
