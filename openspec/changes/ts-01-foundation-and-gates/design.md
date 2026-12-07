# Design

## Context

- Deterministic software plane only (repo tooling, compiler/linter configs, verification gates, tests, and engineering discipline docs). Shipped `packages/bizsim-pack/` runtime files and `vendor/dsh/` remain untouched.
- Checked rejected: R-001, R-003, R-008, R-030, R-047, R-048, R-049, R-051, R-052, R-053, R-055, R-058 (`pnpm openspec:rejected --domain repo` & `--domain platform`).

## Goals / Non-Goals

### Goals
- Install the 14 missing root `devDependencies` aligned with `vendor/dsh` while keeping `packages/bizsim-pack/package.json` untouched (`R-003`).
- Establish dual-face `packages/bizsim-pack/` tsconfigs (solution root + host + client), root scripts tsconfig, and root `vitest.config.ts` with single-instance React `resolve.alias` and `pool: 'forks'`.
- Enable Oxlint (`typeAware: true`, `sonarjs`, `@stylistic/max-len: 140`, `react/rules-of-hooks`, `react/exhaustive-deps`), staged pre-commit lint (`.oxlintrc.staged.json`), and `.jscpd.json` (`60 tokens / 6 lines / mild`).
- Upgrade 7 existing gates/runners (`product-files`, `complexity`, `document-only`, `hygiene`, `static-shapes`, `baseline-guard`, `lanes`) to understand `.ts`/`.tsx`/`.css` and track `.mjs -> .ts/.tsx` suffix renames without relaxing coverage/complexity floors.
- Land 4 bleeding-stop / anti-bloat gates (`language-discipline`, `verify-no-unknown-casts`, `verify-plugin-entry-exports`, `verify-client-domain-graph`) with red-first `.test.ts` suites.
- Publish the standing code-discipline guide under `docs/engineering/` and wire `docs/README.md`, `AGENTS.md` (`<= 100L`), and `CHARTER.md` (`<= 135L`).

### Non-Goals
- Do NOT migrate existing `.mjs` product/test/script files in Phase 0 (`R-030`).
- Do NOT modify `packages/bizsim-pack/package.json`, `client/client.js`, `checks/release/artifact.mjs`, `checks/gates/pack.mjs`, or `tests/contracts/client-modules.spec.mjs` (400L removal awaits Issue 2).
- Do NOT edit `vendor/dsh/` (`R-001`).

## Decisions

1. **Ambient `.d.ts` placement during `ts-01`**: Place `host-env.d.ts` and `css-modules.d.ts` at `packages/bizsim-pack/` root rather than inside `packages/bizsim-pack/src/` so `skip_specs: true` stays clean (`isShippedPackPath` rejects any `src/` change without `x-conforms-to`) and `doc-maps` (`src/client/README.md`) is unaffected.
2. **Oxlint plugin & ignore precision**: Verified `oxlint --rules` exposes `react/rules-of-hooks` and `react/exhaustive-deps` under `"plugins": ["react"]`. `.oxlintrc.json` and `.jscpd.json` ignore `"packages/bizsim-pack/lib/**"` explicitly (never `"**/lib/**"`).
3. **`static-shapes` consolidation**: Replace the duplicate pass over `checked` files with a single `strictNullChecks: true` pass over JS/MJS product files plus `tsc -b packages/bizsim-pack` and `tsc --noEmit` on root scripts tsconfig (preserving unit-test overrides when `files` is passed explicitly).
4. **Suffix-rename equivalence in `baseline-guard`**: Track unique 1:1 `<stem>.(mjs|js)` -> `<stem>.(ts|tsx)` transitions in `coverage-baseline.json` (`host` and `client`) and `complexity-budget.json`, bypassing `NEW_FILE_MAX_UNCOVERED` while strictly enforcing non-increasing `maxUncovered` / `ignore.lines` / complexity allowances.
5. **Closed-set language discipline + anti-bloat philosophy**: Freeze all legacy `.mjs`/`.js` paths in `checks/quality/` (requiring immediate removal when migrated so the baseline cannot go stale) alongside the 3 permanent exceptions (`packages/bizsim-pack/scripts/bsim/cli.mjs`, `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs`, `tools/dev/env.sh` + existing `.sh`). Replace artificial `max-lines` ceilings (retired in Issue 2) with structural modularity (`verify-client-domain-graph`, `verify-plugin-entry-exports`, `@stylistic/max-len: 140`, `.jscpd.json`, `complexity` ratchet).

## Alternatives

- Rewriting all 141 product files or 279 tests in Phase 0: rejected by `R-030` (big-bang risk and unreviewable diffs).
- Omitting `typeAware: true` / `sonarjs` / `@stylistic` or keeping `.mjs` allowed for new scripts: rejected per `vendor/dsh` alignment standard.
- Promote to openspec/rejected/: no (all rules fit existing R-001..R-059 guardrails and standing engineering discipline docs)

## Risks / Trade-offs

- **Risk**: `node:test` (`checks/test/run.mjs`) running `.test.ts` suites directly under Node 24 strip mode requires strictly erasable TS syntax (`import type`, no `enum`/parameter properties) until Phase 4 converges tests to Vitest 4. **Mitigation**: Author Phase 0 `.test.ts` suites in strict erasable TS and verify under both `pnpm test` (`node --test`) and `tsc -p` on the root scripts tsconfig.
- **Risk**: `CHARTER.md` currently sits at 133/135 lines. **Mitigation**: Tighten verbose wrapping in existing `CHARTER.md` sections without dropping any invariant, link, or policy pointer so §15 fits comfortably within 135 lines.

## Migration Plan

`none` (Phase 0 establishes parallel tooling/configs and freezes new `.mjs` additions; Issues 2–4 execute the incremental migrations).
