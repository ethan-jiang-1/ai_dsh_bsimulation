# Proposal: closeout-tier-unification-and-receipts

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

The repository's path-scoped gate tiers were bypassed by three consecutive escalations of `package.json#scripts.verify:closeout` (`pnpm verify && pnpm test:coverage`, measured at 5m04s regardless of changed paths), leaving four conflicting closeout contracts across `package.json`, `tools/dev/pre-push.ts`, `tools/openspec/archive-change.ts`, and `docs/engineering/`. In addition, repeated verification on unchanged code trees lacked content-addressed receipts, and four avoidable compute duplications inflated every run (`eval-runner` / `eval-self-check` running `runSelfCheck()` twice, `dsh-host-contracts` / `dsh-client-contracts` rebuilding TypeScript hosts/service tables repeatedly, daily pack closeout duplicating tarball installation via `test:entry`, and unbounded subprocess fan-out in `runAllGatesConcurrently`).

## 可观察断言

- 入口: `pnpm verify:closeout`（以及 `tools/dev/pre-push.ts`、`tools/openspec/archive-change.ts`）
- 看到: 工具或文档改动只跑对应路径档位（`verify:fast` + `test:checks` / `test:docs`），不跑全量 `test:coverage`；相同字节内容第二次运行命中 `runtime/cache/closeout-receipts/<codeDigest>.json` 并跳过已通过命令；代码改 1 字节或传入 `CI=true` / `--no-cache` 必然重跑。
- 反例: 若修改 `packages/bizsim-pack/src/` 1 字节、或置 `CI=true` / `--no-cache`，收据必须失效并重新执行对应命令；若移除 `eval-self-check` JSON 断言或 `dsh-host-contracts` 负例诊断，`pnpm test:checks` / `pnpm test:spec` 必须变红。

## What Changes

- Extract a single path-routing authority in `tools/dev/lane-router.ts` consumed by `tools/dev/pre-push.ts` and `tools/dev/verify-closeout.ts`, and point `package.json#scripts.verify:closeout` at `tsx tools/dev/verify-closeout.ts` (`--print`/`--dry-run`, `--full`, `--no-cache`, `--base`, `--files`).
- Add content-addressed verification receipts in `tools/dev/closeout-receipt.ts` stored under the registered `runtime/cache/closeout-receipts/` slot (`codeDigest` + `docsDigest` incl. `_dist/安装手册.md`), wired into `verify-closeout.ts`, `pre-push.ts`, and `archive-change.ts` (`doc-maps` receipt stamped only by `test:spec`, `test`, `test:coverage`, and `assertDocMapsGreen`, never static `verify` or `test:docs`), always bypassed when `CI` is truthy or `--no-cache` is passed.
- Update `tools/openspec/archive-change.ts` `settlementNotice` to match the unified `verify:closeout` contract.
- Remove four redundant compute costs with zero assertion loss:
  1. Consolidate duplicate `runSelfCheck()` calls between `tests/checks/eval/eval-runner.test.ts` and `tests/checks/eval/eval-self-check.test.ts` into one poisoned-`DSH_HOME` CLI `--self-check --self-check-timeout 120000 --json` run preserving every slice, oracle, replay, and watchdog assertion.
  2. Cache `baseHost` / `SourceFile`s and use `{ onlyVirtual: true }` on negative probes in `tests/contracts/dsh-host-contracts.spec.ts`, and cache the discovered DSH client service table in `tests/contracts/dsh-client-contracts.spec.ts`.
  3. Skip duplicate tarball installation (`tests/entry/pack-install.entry.ts`) in daily `selectCloseoutPlan` pack closeout while keeping `pack-install` in `verify --strict-warnings` and `test:entry` in `pnpm test` / `test:coverage`.
  4. Cap concurrent `ASYNC_FIRST_GATES` subprocesses in `checks/gates/index.ts` `runAllGatesConcurrently` while preserving `SEQUENTIAL_GATES` ordering and parity with `runAllGates`.
- Update `tests/checks/verify/verify-entry.test.ts`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`, `tools/dev/README.md`, and `tests/checks/README.md`.
- 明确不做：不修改 `vendor/dsh/`，不放松 `coverage-baseline.json` / `mutants/baseline.json` / `complexity-budget.json` / `lint-ruleset.baseline.json`，不改变 CI 全量覆盖率/变异矩阵，不跳过或删除任何测试断言。

## Capabilities

### New Capabilities

- none: repository verification orchestration (`skip_specs: true`; no external product capability contract changes)

### Modified Capabilities

- none: repository tooling and test-execution layer only

## Impact

- Owner files: `tools/dev/lane-router.ts`, `tools/dev/closeout-receipt.ts`, `tools/dev/verify-closeout.ts`, `tools/dev/pre-push.ts`, `tools/openspec/archive-change.ts`, `checks/gates/index.ts`, `package.json`, `tests/checks/eval/eval-runner.test.ts`, `tests/checks/eval/eval-self-check.test.ts`, `tests/contracts/dsh-host-contracts.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`, `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/checks/verify/local-gates.test.ts`, `tools/dev/README.md`, `tests/checks/README.md`, `docs/engineering/dev-loop.md`, `docs/engineering/testing.md`
- Compatibility: `tools/dev/pre-push.ts` preserves all existing exported types and functions via re-exports from `lane-router.ts`; `pnpm verify:closeout -- --full` still executes `verify --strict-warnings` + `test:coverage`.
- Acceptance: `pnpm verify --strict-warnings`, `pnpm test:checks`, targeted contract specs, measured before/after timings, and independent read-only subagent review.

## Decomposition

- source_issue: `2026-12-22-closeout-tier-unification-and-receipts`
- change_count: 1
- this_change: `closeout-tier-unification-and-receipts`
- carried_issues: none
- why_this_many: Unified path routing, content-addressed receipts, and the four compute deduplications all act on the verification execution layer under one before/after measurement target.
- not_split_because: Routing and receipts directly define `verify-closeout.ts`, and compute deduplication is measured against the same closeout tiers; combining them avoids intermediate contract churn.
- landing_order: 1/1

## Change Focus

- primary owner: `tools/dev/lane-router.ts`
- seam: gate
- bounded question: How do we restore path-scoped local closeout, eliminate redundant runs on unchanged bytes, and remove four proven compute duplications without weakening any gate or assertion?
- adjacent contracts: `checks/gates/index.ts`, `tools/openspec/archive-change.ts`, `tools/dev/pre-push.ts`, `openspec/rejected/repo.md` (`R-052`, `R-053`, `R-055`)
- evidence seam: `tests/checks/dev/closeout-receipt.test.ts`, `tests/checks/verify/verify-entry.test.ts`, `tests/checks/verify/local-gates.test.ts`, `tests/checks/eval/eval-self-check.test.ts`, `tests/contracts/dsh-host-contracts.spec.ts`, `tests/contracts/dsh-client-contracts.spec.ts`
- not in scope: `vendor/dsh/`, `packages/bizsim-pack/`, CI matrix weakening, baseline JSON files, Wave 3 orchestrator (tools/openspec/closeout.ts), Wave 4 metabolism probe/budget guards
- triggered policies: none (`CHARTER.md` §11, §14, §16, `R-052`, `R-053`, `R-055` respected)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/dev/lane-router.ts`
- discovery entry: `pnpm verify:closeout`
- earliest capture layer: `tests/checks/dev/closeout-receipt.test.ts`
