# Proposal: mutant-blindspots-baseline-guard-and-gate-cap

## Why

1. `checks/mutants/run.ts` currently tracks 62 curated mutants skewed heavily toward document parsers (`M1..M47`), with only 1 mutant in `egress.ts` and 0 mutants across high-risk runtime modules (`role-guard.ts`, `typed-tools.ts`, `retry-breaker.ts`, `state.ts`, `ledger.ts`), and lacks opt-in `--files` / `--changed-since` selection flags for targeted local verification.
2. `checks/quality/baseline-guard.ts` verifies `coverage-baseline.json`, `mutants/baseline.json`, and `complexity-budget.json` against the git base, but does not enforce monotonic anti-downgrade comparison on `checks/quality/lint-ruleset.baseline.json` nor assert statically that the retired `no-unknown-casts.baseline.json` baseline under `checks/quality/` cannot be resurrected; meanwhile `GATE_LIST` stands at 32 gates without an explicit cap guard.
3. Uncovered hotspot debt remains elevated in `ledger.ts`, `state.ts`, and `case-ops.ts`, and the newly landed Phase 1/3 host files (`role-guard.ts`, `case-anchor.ts`, `retry-breaker.ts`) should be registered under the `<= 8` uncovered ceiling while tightening total `maxUncovered` and recording the `makePluginCtx` fake-stub freeze in `docs/engineering/testing.md`.

## 可观察断言

- 入口: `pnpm test:mutants -- --list`, `pnpm test:mutants -- --files checks/release/boot-workspace.ts`, `pnpm check:baseline-guard -- --base HEAD`, `pnpm test:coverage`, `pnpm test:checks`
- 看到: 变异体增至 `>= 78`（含 18 个新增高危公共接缝变异体）且重录后 `baseline.json` 为 `0 survivors`，支持 `--files` / `--changed-since` 且拒绝与 `--record-baseline` 混用；`baseline-guard` 拦截 `lint-ruleset.baseline.json` 降级并静默禁止 `no-unknown-casts.baseline.json` 复活；`GATE_LIST.length <= 32` 且保留 `node-next-types` 与 `export-jsdoc`；`coverage-baseline.json` 未覆盖行总量下降。
- 反例: 若调弱 `lint-ruleset.baseline.json` 任一规则级别、重建已退役 `no-unknown-casts.baseline.json`、删除 `role-guard`/`egress`/`state`/`ledger` 公共接缝断言、或突破 32 门禁上限，对应 `test:checks` / `test:mutants` / `verify` 立即变红。

## What Changes

- Expand `checks/mutants/run.ts` with 18 curated public-seam mutants (`M63..M80`, total `80 >= 78`) and opt-in `--files <csv|path>` / `--changed-since <ref>` filters (disallowed with `--record-baseline`) backed by unit tests in `tests/checks/quality/mutants.test.ts` (leaving `tools/dev/pre-push.ts` untouched).
- Add monotonic git-base comparison for `checks/quality/lint-ruleset.baseline.json` and non-waivable static rejection of the retired `no-unknown-casts.baseline.json` baseline in `checks/quality/baseline-guard.ts`, with red-first unit proofs in `tests/checks/gates/baseline-guard.test.ts`.
- Add a `GATE_LIST.length <= 32` freeze assertion and explicit retention check for `node-next-types` and `export-jsdoc` in `tests/checks/verify/local-gates.test.ts`.
- Add boundary/error-path tests for `ledger.ts`, `state.ts`, `case-ops.ts`, `role-guard.ts`, `case-anchor.ts`, and `retry-breaker.ts` across `tests/`, tighten `checks/quality/coverage-baseline.json` (registering Phase 1/3 host files at `<= 8` and strictly decreasing net `maxUncovered`), record the expanded `checks/mutants/baseline.json`, and document the new rules plus the `makePluginCtx` freeze rule in `docs/engineering/testing.md`.
- 明确不做：不修改 `packages/bizsim-pack/src/`、不修改 `scripts/`/`presets/`/`scaffold/`、不修改 `vendor/dsh/`、不更改 `tools/dev/pre-push.ts`（`R-053`）、不移除 `node-next-types` 或 `export-jsdoc`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `checks/mutants/run.ts`, `checks/mutants/baseline.json`, `checks/quality/baseline-guard.ts`, `checks/quality/coverage-baseline.json`, `tests/checks/quality/mutants.test.ts`, `tests/checks/gates/baseline-guard.test.ts`, `tests/checks/verify/local-gates.test.ts`, `docs/engineering/testing.md`
- Compatibility: Zero shipped-pack (`packages/bizsim-pack/src/**`) behavioral changes; repo quality tooling and regression tests only.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:coverage`, `pnpm test:mutants -- --record-baseline` (`total >= 78, killed === total, survivors: []`), `pnpm test:checks`, `pnpm test:spec`, `pnpm test:e2e`, `pnpm test:evidence`, `pnpm test:client:whole`, `pnpm probe:eval -- --self-check`, `pnpm probe:surface-audit`, `pnpm openspec:check`.

## Decomposition

- source_issue: `2026-12-14-mutant-blindspots-baseline-guard-and-gate-cap`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single maintenance change (`skip_specs: true`) hardening the repo quality floor atomically across mutants, baseline-guard, gate cap, and coverage ratchets with zero shipped-pack changes.
- not_split_because: All items verify and settle the same quality ledgers (`checks/mutants/baseline.json`, `checks/quality/coverage-baseline.json`, `checks/quality/baseline-guard.ts`) without touching `packages/bizsim-pack/src/`.
- landing_order: 4/4

## Change Focus

- primary owner: `checks/mutants/run.ts`, `checks/quality/baseline-guard.ts`, `checks/quality/coverage-baseline.json`, `tests/checks/verify/local-gates.test.ts`
- seam: gate
- bounded question: How to close 0-mutant blindspots on high-risk seams, prevent silent Oxlint/retired baseline regressions, freeze gate sprawl at `<= 32`, and ratchet down coverage hotspot debt with zero shipped-pack edits?
- adjacent contracts: `CHARTER.md`, `docs/engineering/testing.md`, `openspec/rejected/repo.md`, `checks/README.md`
- evidence seam: `pnpm test:mutants`, `pnpm test:coverage`, `pnpm test:checks`, `pnpm verify --strict-warnings`
- not in scope: any edits to `packages/bizsim-pack/src/`, `vendor/dsh/`, or `tools/dev/pre-push.ts`
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/rejected/repo.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/engineering/testing.md`
- discovery entry: `tests/checks/README.md`
- earliest capture layer: `pnpm test:checks` / `pnpm test:spec` / `pnpm test:mutants`
