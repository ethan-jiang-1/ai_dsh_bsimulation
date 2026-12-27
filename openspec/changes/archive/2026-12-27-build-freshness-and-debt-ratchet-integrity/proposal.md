# Proposal: build-freshness-and-debt-ratchet-integrity

## Why

The adversarial audit found three gate-fidelity and documentation-alignment gaps:
1. `tools/build/pack.ts --check`, `checks/gates/pack.ts`, and `tools/dev/gui.sh#ensure_pack_lib` only byte-check `lib/client.js`; `lib/index.js`, `lib/bsim-cli.js`, and `lib/types/**` are checked for file existence only.
2. `checks/gates/document-only.ts` hardcodes `MAX_PACK_LINT_ALLOW = 42` and `ERROR_SWALLOW_CEILINGS` in TypeScript outside `checks/quality/baseline-guard.ts`, and `document-only.test.ts` only checks that `MAX_PACK_LINT_ALLOW` is a positive integer.
3. `tools/openspec/archive-change.ts`, `docs/engineering/repo-hygiene.md`, and `docs/engineering/evaluation.md` disagree with `R-053` / `AGENTS.md` about where `test:coverage` runs. (Full zero-relaxation `coverage-baseline.json` sync across the 36 host + 12 client errors observed in `task-530` is sequenced right after Wave 3 in `coverage-ledger-zero-relaxation-parity` so Wave 3 edits to `routes.ts`/`publish.ts`/`state.ts` are covered in one pass.)

## 可观察断言

- 入口: `pnpm build:pack --check`, `checks/gates/pack.ts`, `tools/dev/gui.sh`, `pnpm check:baseline-guard`, and `pnpm test:coverage`
- 看到: Stale `src/index.ts` or `scripts/bsim/cli-main.ts` without rebuilding fails `checkPack` and triggers rebuild in `gui.sh`; raising `maxPackLintAllow` or any `errorSwallowCeilings` key in `checks/quality/document-debt.baseline.json` fails `baseline-guard`; `test:coverage` prose matches `R-053` and `checks/release/preflight.ts`.
- 反例: Mutating `src/index.ts` without rebuilding -> `pack` FAIL; removing `lib/.build-manifest.json` -> `pack` FAIL; raising `maxPackLintAllow` or `emptyCatch` in `document-debt.baseline.json` -> `baseline-guard` FAIL.

## What Changes

- Write `lib/.build-manifest.json` (SHA-256 digests of host/CLI/dts inputs excluding `package.json`, and of `lib/{index.js,bsim-cli.js,client.js,types/**}` outputs) in `tools/build/pack.ts`, verify it in `checks/gates/pack.ts#checkPackStatic`, and switch `tools/dev/gui.sh#ensure_pack_lib` to `node "$ROOT/tools/build/pack.ts" --check --quiet`.
- Move `MAX_PACK_LINT_ALLOW` and `ERROR_SWALLOW_CEILINGS` into `checks/quality/document-debt.baseline.json` loaded by `checks/gates/document-only.ts`, and guard it in `checks/quality/baseline-guard.ts` (with bootstrap skip strictly for `documentDebt` when absent at a valid pre-introduction git base).
- Align `test:coverage` statements in `tools/openspec/archive-change.ts`, `docs/engineering/repo-hygiene.md`, `docs/engineering/evaluation.md`, `checks/README.md`, and `docs/engineering/testing.md`.
- 明确不做：Does not modify `vendor/dsh`, does not add a 33rd gate to `GATE_LIST`, does not re-enable `test:coverage` in CI (`R-053`), and defers zero-relaxation `coverage-baseline.json` sync to `coverage-ledger-zero-relaxation-parity` right after Wave 3.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `tools/build/pack.ts`, `checks/gates/pack.ts`, `tools/dev/gui.sh`, `checks/quality/document-debt.baseline.json`, `checks/gates/document-only.ts`, `checks/quality/baseline-guard.ts`, `checks/quality/coverage-baseline.json`, `tests/checks/gates/{framework,baseline-guard,document-only}.test.ts`, `tools/openspec/archive-change.ts`, `checks/README.md`, `docs/engineering/{testing,repo-hygiene,evaluation}.md`
- Compatibility: `lib/.build-manifest.json` stays local (excluded from `packages/bizsim-pack/package.json#files` and npm tarballs). `package.json` is excluded from `inputsDigest` so manifest-only edits do not falsely invalidate built JS/d.ts.
- Acceptance: `framework.test.ts`, `baseline-guard.test.ts`, `document-only.test.ts`, `release-artifact.test.ts`, `pnpm test:coverage`, and `pnpm verify --strict-warnings`.

## Decomposition

- source_issue: `2026-12-27-build-freshness-and-debt-ratchet-integrity`
- change_count: 1
- this_change: `build-freshness-and-debt-ratchet-integrity`
- carried_issues: none
- why_this_many: One `seam: gate` repo-governance change closing build freshness, debt ratchet protection, coverage ledger parity, and contradictory `test:coverage` prose.
- not_split_because: All items sit on the repository judge/build surface without changing product runtime behavior.
- landing_order: 2

## Change Focus

- primary owner: `tools/build/pack.ts` + `checks/gates/pack.ts` + `checks/quality/baseline-guard.ts` + `checks/gates/document-only.ts`
- seam: gate
- bounded question: Do host/CLI/dts freshness, document debt ceilings, and coverage parity fail closed on drift without adding a 33rd gate or breaking tarball packaging?
- adjacent contracts: `R-053` (CI disables `test:coverage`; `release:preflight` runs it by default unless `--skip-coverage`), `framework.test.ts` (`package.json` mutation fixture)
- evidence seam: `tests/checks/gates/{framework,baseline-guard,document-only}.test.ts` + `pnpm test:coverage` + `pnpm verify --strict-warnings`
- not in scope: `vendor/dsh`, runtime product code, adding a 33rd gate
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `tools/build/pack.ts` + `checks/quality/baseline-guard.ts` + `checks/quality/document-debt.baseline.json`
- discovery entry: `tests/checks/gates/framework.test.ts` + `tests/checks/gates/baseline-guard.test.ts`
- earliest capture layer: `checks/gates/pack.ts` + `checks/quality/baseline-guard.ts`
