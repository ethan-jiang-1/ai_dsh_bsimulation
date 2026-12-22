# Proposal: closeout-orchestrator-and-review-flow

## Why

Three structural friction points remain in the closeout tail:
1. `SEAMS` in `checks/gates/openspec.ts` omits `tooling` and `docs`, forcing pure `tools/` and method-doc changes to masquerade as `seam: gate` and wait for synchronous independent subagent review (~40% of closeout wait time).
2. Machine-derivable `Delivery Record` fields (`影响面`, `归属文件`, `实际跑了什么`, `未执行的检查`) are hand-copied into Markdown, `tools/openspec/archive-change.ts`'s `carriedCards()` ignores `_backlog/bugs/` and `proposal.md#Decomposition.carried_issues`, and there is no single idempotent closeout entry writing closeout telemetry.
3. Review still lacks a compact auto-generated packet placed ahead of the final scoped verification pass, so any blocker forces a full re-verification cycle.

## 可观察断言

- 入口: `pnpm closeout`（`--status`、`--sync-record`、`--review-packet`、`--apply`）与 `pnpm openspec:archive`
- 看到: 纯 `tools/` 的 `skip_specs` 变更可声明 `seam: tooling` 并合规 `review: skipped`（碰 `CHARTER.md` 或 `checks/gates/` 仍强制独立 review）；`carried_issues` 中 `已落修` 的 carried bug 卡按逐卡独立 `prove-red` 注记归档（严禁通用注记）；`pnpm closeout` 自动派生机器事实、生成紧凑 blocker-only 审阅包并写入 `runtime/reports/closeout/history.jsonl`。
- 反例: 若声明 `seam: tooling` 却修改 `CHARTER.md` 或 `checks/gates/`，仍必须拒绝 `review: skipped`；若 carried bug 卡缺少逐卡 `backlog:prove-red` RED/GREEN 证据，不得用主卡通用 `note` 关闭。

## What Changes

- Add non-guarded `tooling` and `docs` to `SEAMS` (`checks/gates/openspec.ts`) and `openspec/schemas/bizsim/templates/proposal.md`, keeping `GUARDED_REVIEW_SEAMS` (`gate|protocol|state`) and `isGuardedChangePath` (`CHARTER.md`, `checks/gates*`) strictly enforced.
- Extend `tools/openspec/archive-change.ts` `carriedCards()` to include `_backlog/bugs/` and `proposal.md#Decomposition.carried_issues`, closing `已落修` carried bug cards strictly with per-card `prove-red` RED→GREEN notes (never the primary card's generic `note`, enforcing `R-050`).
- Create `tools/openspec/closeout.ts` (`package.json#scripts.closeout`) supporting `--status`, `--sync-record`, `--review-packet [--out <path>]`, and `--apply` (writing JSONL telemetry to `runtime/reports/closeout/history.jsonl`).
- Add `tests/checks/openspec/closeout.test.ts` and update `tools/README.md`, `tests/checks/README.md`, `openspec/AGENTS.md` (`<= 60` non-empty lines), and `docs/engineering/dev-loop.md` to establish `Checkpoint Commit -> Review (--review-packet) -> single scoped closeout -> atomic Archive`.
- 明确不做：不修改 `vendor/dsh/`，不削弱 `CHARTER.md` / `checks/gates/` / 产品 `gate|protocol|state` 的独立复核，不放松 `R-050` 逐卡 `prove-red` 约束，不修改任何质量基线文件。

## Capabilities

### New Capabilities

- none: repository closeout orchestration (`skip_specs: true`; no external product capability contract changes)

### Modified Capabilities

- none: repository governance/tooling layer only

## Impact

- Owner files: `checks/gates/openspec.ts`, `openspec/schemas/bizsim/templates/proposal.md`, `tools/openspec/archive-change.ts`, `tools/openspec/closeout.ts`, `package.json`, `tests/checks/openspec/closeout.test.ts`, `tools/README.md`, `tests/checks/README.md`, `openspec/AGENTS.md`, `docs/engineering/dev-loop.md`
- Compatibility: existing `pnpm openspec:archive` callers stay compatible; `CloseoutOptions` and `CloseoutResult` only add optional fields.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:checks`, compact review packet via `pnpm closeout -- --review-packet`, independent `subagent:<id>` review, and dogfooded archive via `pnpm closeout -- --apply`.

## Decomposition

- source_issue: `2026-12-22-closeout-orchestrator-and-review-flow`
- change_count: 1
- this_change: `closeout-orchestrator-and-review-flow`
- carried_issues: none
- why_this_many: Seam classification, carried bug closing, the single `pnpm closeout` orchestrator, and review-before-final-verify docs form one cohesive closeout orchestration layer.
- not_split_because: `--review-packet`, `--sync-record`, and `--apply` share change metadata, routing, and receipt inspection; dogfooding the full loop requires landing them together.
- landing_order: 1/1

## Change Focus

- primary owner: `tools/openspec/closeout.ts`
- seam: gate
- bounded question: How do we avoid unnecessary review waits on non-guarded tooling/docs changes, eliminate hand-copied Delivery Record fields, close carried bug cards safely under R-050, and standardize review-before-final-verify in one idempotent entry?
- adjacent contracts: `checks/gates/openspec.ts`, `tools/backlog/card.ts`, `tools/openspec/archive-change.ts`, `tools/dev/lane-router.ts`, `tools/dev/closeout-receipt.ts`
- evidence seam: `tests/checks/openspec/closeout.test.ts`
- not in scope: `vendor/dsh/`, `packages/bizsim-pack/`, baseline JSON files, Wave 4 telemetry probe and doc slimming
- triggered policies: none (`CHARTER.md` §7, §8, §13, `R-049`, `R-050`, `R-051`, `R-055`, `R-058` respected)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/openspec/closeout.ts`
- discovery entry: `pnpm closeout`
- earliest capture layer: `tests/checks/openspec/closeout.test.ts`
