# Design

## Context

- Touched plane(s): **both** — deterministic software plane (`bsim` CLI + `src/lib/*` projections + `src/shared/contracts.ts`) and light model-visible agent plane (1-line skill pointers in 4 on-demand Lead skills; resident patches and `scaffold/` untouched).
- Checked rejected: `R-014` (worker isolation untouched; zero shell tools granted to workers), `R-015` (no resident prompt bloat, no `CASE.md`), `R-016` (no polling or unbounded asks), `R-017` (H1/H2 separation preserved; `scaffold final` refuses pre-H2), `R-018` (structural headings stay English; shared `COMMANDS`/`GATES` owners reused), `R-027` (declarative flag schemas in every command, no `--workspace` added to run-local commands), `R-028` (`v7..v14` compatibility preserved; legacy-skipped gates return `legacy: true` in `--json`).
- Existing owners reused verbatim:
  - `src/lib/gate-hints.ts:deriveGateHints` (shared by `bizsim_check` and `bsim check --json`)
  - `src/shared/contracts.ts:BIZSIM_ERROR_CODES` (`GATE_FAILED`, `PROJECTION_INVALID`)
  - `src/shared/ingest-contract.ts` (`validateIngestManifestShape`, `summarizeManifestCoverageGaps`, `coverageItemMatchesFile`)
  - `src/lib/gates/sources.ts` (`SOURCE_COLUMNS`, `COVERAGE_COLUMNS`, new `escapeSourceMdCell` paired with `unescapeMdCell`)
  - `src/lib/methods/what-if.ts` (`V6_DERIVED_COLUMNS`)
  - `src/lib/decisions.ts` (`FINAL_OUTCOME_BY_DISPOSITION`, `iterationNumber`, `latestDecision`, `decisionRows`)
  - `src/lib/gates/panel.ts` (`PANEL_REPORTS`, `PANEL_VERDICTS`, `VERDICT_KEYS`, `panelVerdictClass`, new `findBriefAnchoringErrors` wrapping `checkBriefAntiAnchoring`)
  - `src/lib/digest.ts` (`basisDigest`, `planDigest`)
  - `src/lib/run-settings.ts` (`readRunSettingsResult`, `postureFromSettings`)
  - `src/lib/document.ts` + `src/lib/write.ts` (G1-G21 parsing + G17-G20 atomic/transactional writes)

## Goals / Non-Goals

- Goals:
  - Eliminate drift between `bizsim_check` and `./bin/bsim check --json` by calling the exact same `deriveGateHints()` owner and emitting stable `BIZSIM_ERROR_CODES`.
  - Provide 5 idempotent, locked, section-scoped `bsim` projection/scaffold levers inside the existing CLI binary so models stop hand-copying digests, tables, blind-spot rows, panel tallies, and `FINAL.md` mechanical fields.
- Non-Goals:
  - No 33rd gate, no new CLI binary, no edits to `vendor/dsh/`, no edits to `role-guard.ts` / `PROTECTED_WRITE_FILES`, no changes to `scaffold/templates/run/` (preserving `snapshots/session/lead-bsim-init/`).
  - Do not change `bizsim_check` output schema (`CHECK_TOOL_OUTPUT_SCHEMA`), keeping `snapshots/session/lead-short/tool-schemas.expected.json` byte-identical.

## Decisions

1. **Zero cycle placement for `FINAL_OUTCOME_BY_DISPOSITION`**: Placed in `src/lib/decisions.ts` (already imported by `gates/final.ts`, `scaffold.ts`, and `brief-render.ts`) rather than creating a `gates/final.ts -> brief.ts -> brief-render.ts -> gates/final.ts` cycle.
2. **Idempotent defaults on `scaffold pev`**: When `--iter` is omitted, targets `maxExistingIter || 1` instead of incrementing unconditionally, guaranteeing repeat execution targets the same directory. `EXECUTE.md`, `VALIDATE.md`, and `DISPOSITION.md` are created only when absent and never overwritten once present (`R-023`).
3. **Anti-anchoring single owner**: `gates/panel.ts` exports `findBriefAnchoringErrors(text)` wrapping its existing `checkBriefAntiAnchoring()` helper; `panel-render.ts` calls it before returning or writing `panel/brief.md` and fails closed on any leak.
4. **No averaging in `panel tally`**: `panel-render.ts` groups seats by `panelVerdictClass` (`support` / `conditional` / `oppose`), emits exact split/unanimous phrasing compatible with `checkChairConsistency`, and appends H1 options whenever `strong_oppose` appears.
5. **Conservative `bsim init` `_run-settings.json` fallback**: When `--type` is explicit, behavior and stdout/logs are byte-identical (`lead-bsim-init` snapshot untouched). When `--type` is omitted, reads `_run-settings.json` via `readRunSettingsResult` (fail closed on corrupt/symlinked files) and maps `pace` via `postureFromSettings`; `auto`/`custom`/absent refuses with `missing --type`.
6. **Exact prose preservation & no-op write skipping**: Every projection compares `nextText !== original` before writing under `withGuardedCaseLock`, keeping repeat runs byte-identical and `changed: false`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `seedBasisSources` | 缺 `sources.json` 则从 `SRC-1` 初始化；缺 `manifest.json` 视为 0 盲点 | `sources.json` 非对象/schema!=1 或 `manifest.json` 形状非法均拒写并返回 `BIZSIM_PROJECTION_INVALID` | 冻结态（`basis_digest != null`）或 `phase != basis` 拒写；已存在但 `sha256` 漂移的 `SRC-1` 拒覆盖 | `phase === 'basis'` 且 `basis_digest === null` 时锁定写入 `SRC-1` 与未披露盲点 | 无 session 状态依赖，仅依赖 run lock | 失败不落盘，修复后重跑幂等 |
| `projectScenarioTables` | 缺 `SCENARIOS.md`/`model.json`/`timeseries.json` 拒写 | 损坏 JSON 或缺 `## Derived Metrics`/`## Scenario Matrix` 拒写且不改原文件 | `closed`/`blocked`/`superseded` 拒写 | `what-if` 与 `multi-period-cashflow` 分别投影 | 仅依赖 run lock 与 pack 校验 | 失败不改 `SCENARIOS.md`，重跑幂等 |
| `scaffoldFinal` | 无 H2 `candidate_disposition` 拒写 | 未知 H2 option 拒写 | 非 `reviewed`/`validated` 或 terminal 状态拒写 | H2 记录后写入/更新 `- outcome_kind:` | 仅依赖 run lock 与 pack 校验 | 失败不创建 `FINAL.md` |
| `scaffoldPev` | 缺 `--iter` 默认 `maxExistingIter || 1` | `--lane` 非 `a|c`、`--iter` 非 `1..3`、`--candidate` 非法均拒写 | 已存在 `VALIDATE.md`/`EXECUTE.md`/`DISPOSITION.md` 跳过不覆写 | 仅新建缺失模板或更新 `PLAN.md` 机械头 | 仅依赖 run lock 与 pack 校验 | 失败不留半成品（`writeTransaction`） |
| `panel brief/tally` | 缺 `basis.json`/场景或 `<3` verdicts 拒写 | 重复 lens、非法 verdict、confidence 越界、brief 泄漏锚定词均拒写 | `closed`/`blocked`/`superseded` 拒写 | 盲化 `brief.md` 与无均值 `PANEL.md` | 仅依赖 run lock 与 pack 校验 | 失败不覆盖原文件 |
| `init` `_run-settings.json` | 省略 `--type` 且 `pace` 为 `auto`/缺省拒建 | 损坏/非 JSON/symlink `_run-settings.json` fail-closed | 显式 `--type` 保持原路径字节一致 | `pace: fast|medium|slow` 解析为 `quick_review|stress_test|decision_review` | 无 session 状态依赖 | 失败前不创建 `runs/` 目录 |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| 全部 `--write` levers | `readTextResult`/`readJsonObject`/`writeAtomic`/`writeTransaction` 全部 `rejectSymlinks: true`（G17/G18） | `describeReadFailure` 返回结构化错误且 `--json` 带 `BIZSIM_PROJECTION_INVALID`，不落盘 |

## Alternatives

- Separate CLI binary or extra `bsim-project` script: rejected — duplicates resolver/pack-compat wiring and violates the single `bsim` CLI contract.
- Put `FINAL_OUTCOME_BY_DISPOSITION` in `gates/final.ts` and import from `brief-render.ts`: rejected — introduces an ESM circular dependency with `gates/final.ts -> brief.ts -> brief-render.ts`.
- Auto-increment `scaffold pev` iteration when `--iter` is omitted: rejected — breaks idempotency when run twice.
- Promote to openspec/rejected/: no (reuses existing R-014..R-028 guardrails)

## Risks / Trade-offs

- Editing 4 on-demand Lead skills (`basis`, `simulate`, `synthesize`, `deliver`) changes `snapshots/surface/assembled.json` if skill text is tracked there; mitigated by running `pnpm surface:record` if `surface-source` asks for it and checking `pnpm probe:surface-audit`.
- Adding `panel` and `scaffold` to `COMMANDS` requires keeping `scripts/bsim/README.md` and `tests/cli/adversarial-matrix.e2e.ts` in lockstep (verified directly).

## Migration Plan

none
