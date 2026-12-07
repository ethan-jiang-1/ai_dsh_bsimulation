# Proposal: ts-01-foundation-and-gates

<!-- Check `openspec/rejected/<domain>.md` before designing. Only promote a durable rejected route (`R-NNN`) when it passes the three admission tests in `openspec/rejected/README.md`; never duplicate positive `openspec/specs/`. -->

## Why

The repository currently relies on loose `tsc --checkJs --noImplicitAny false`, hand-rolled `node:test` `.mjs` suites, missing root Vitest/Oxlint/React devDependencies, and `.mjs`-only gate assumptions (`checks/gates/`, `checks/quality/baseline-guard.mjs`, `checks/test/lanes.mjs`). Without a TypeScript/Vitest/Oxlint foundation, rename-safe baseline tracking, and zero-new-`.mjs` bleeding-stop guards, downstream Client TSX, Host/Lib/CLI TS, distribution cutover, and script convergence cannot land safely.

## 可观察断言

- 入口: `pnpm verify --strict-warnings && pnpm test && pnpm test:mutants && pnpm test:client:whole && pnpm lint && pnpm dup && pnpm typecheck`
- 看到: Root dual-face tsconfig, Vitest 4, Oxlint (`typeAware: true` + `sonarjs` + `@stylistic`), jscpd, 7 `.ts`/`.tsx`-aware gate upgrades, 4 bleeding-stop structural guards, and standing code-discipline docs pass together with zero `vendor/dsh/` modifications and zero product runtime edits.
- 反例: Adding a new `.mjs` outside the closed baseline, introducing a new `as unknown` cast, adding a forbidden export to `packages/bizsim-pack/src/index.js`, or adding a cross-domain client import fails `pnpm verify` (`language-discipline` / `verify-no-unknown-casts` / `verify-plugin-entry-exports` / `verify-client-domain-graph`).

## What Changes

- Install the 14 missing root `devDependencies` (`react`, `react-dom`, `@types/react`, `@types/react-dom`, `jsdom`, `vite-tsconfig-paths`, `vitest`, `@vitest/coverage-v8`, `lightningcss`, `oxlint`, `oxlint-tsgolint`, `eslint-plugin-sonarjs`, `@stylistic/eslint-plugin`, `jscpd`) and add `lint`, `lint:fix`, `lint:staged`, and `dup` scripts in root `package.json`.
- Establish dual-face tsconfig under `packages/bizsim-pack/` (with ambient `.d.ts` files at pack root so shipped `src/` stays untouched), root scripts tsconfig, and root Vitest config (`pool: 'forks'`, `--no-webstorage`, `standardDecoratorPlugin()`, `vite-tsconfig-paths`, single-React `resolve.alias`), migrating `checks/test/run-whole-client.mjs` and `tools/backlog/prove-red.mjs` off `vendor/dsh/node_modules/.bin/vitest`.
- Add Oxlint full & staged configs, jscpd config, Oxlint runner (`checks/verify/`), and staged TS/TSX linting in `tools/dev/hooks/pre-commit`.
- Upgrade the 7 existing `.mjs`-coupled gates/runners (`checks/gates/product-files.mjs`, `checks/gates/complexity.mjs`, `checks/gates/document-only.mjs`, `checks/gates/hygiene.mjs`, `checks/gates/static-shapes.mjs`, `checks/quality/baseline-guard.mjs`, `checks/test/lanes.mjs`) for `.ts`/`.tsx`/`.css` support and `.mjs -> .ts/.tsx` rename continuity.
- Add and register 4 bleeding-stop guards under `checks/gates/` and frozen baseline JSON files under `checks/quality/` with red-first `.test.ts` suites under `tests/checks/gates/`.
- Document standing language and anti-bloat discipline in `docs/engineering/` and wire into `docs/README.md`, `AGENTS.md`, and `CHARTER.md` within existing line budgets.
- 明确不做：不修改任何已交付产品运行时代码、`packages/bizsim-pack/package.json`、`packages/bizsim-pack/client/client.js`、`behaviorDigest`、`checks/release/artifact.mjs`、`checks/gates/pack.mjs`、`tests/contracts/client-modules.spec.mjs`（400L 规则留待 Issue 2 先立后废），且绝对不碰 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `package.json`, `pnpm-lock.yaml`, `tsconfig.json`, `tsconfig.scripts.json`, `vitest.config.ts`, `.oxlintrc.json`, `.oxlintrc.staged.json`, `.jscpd.json`, `packages/bizsim-pack/tsconfig.json`, `packages/bizsim-pack/tsconfig.host.json`, `packages/bizsim-pack/tsconfig.client.json`, `packages/bizsim-pack/host-env.d.ts`, `packages/bizsim-pack/css-modules.d.ts`, `checks/gates/`, `checks/quality/`, `checks/test/`, `checks/verify/`, `checks/README.md`, `tools/backlog/prove-red.mjs`, `tools/build/client.mjs`, `tools/dev/hooks/pre-commit`, `docs/engineering/`, `docs/README.md`, `AGENTS.md`, `CHARTER.md`, `tests/checks/`, `tests/contracts/`
- Compatibility: Backward-compatible with all existing `.mjs` tests, `checks/`, `tools/`, `probes/`, and shipped `packages/bizsim-pack/` runtime files.
- Acceptance: `pnpm verify --strict-warnings && pnpm test && pnpm test:mutants && pnpm test:client:whole && pnpm lint && pnpm dup && pnpm typecheck` green with `vendor/dsh/` clean.

## Decomposition

- source_issue: `2026-12-07-ts-01-foundation-and-gates`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: All Phase 0 deliverables are repo-side tooling, compiler/linter configs, standing discipline docs, and non-breaking gate readiness (`skip_specs: true`, zero shipped `packages/bizsim-pack/**` runtime edits); landing them as one cohesive change establishes the toolchain, zero-new-`.mjs` freeze, and anti-bloat detectors atomically before Issue 2/3/4 begin product and script migrations.
- not_split_because: Compiler configs (`tsconfig*`/`vitest.config.ts`/`.oxlintrc*`/`.jscpd.json`), the 7 `.ts`/`.tsx`-ready gate upgrades, the 4 bleeding-stop guards, and the standing `code-discipline.md` / `CHARTER.md` / `AGENTS.md` entries cross-reference each other and must pass `pnpm verify --strict-warnings` and `doc-contract.spec.mjs` together.
- landing_order: `ts-01-foundation-and-gates` (1/1; guarded seam — touches `CHARTER.md` and `checks/gates/`, requires `review: user` or independent `reviewer: subagent:<id>`)

## Change Focus

- primary owner: `checks/gates/`, `checks/quality/`, `docs/engineering/`, root compiler/lint/test configs
- seam: gate
- bounded question: How do we install the complete `vendor/dsh`-aligned TypeScript/Vitest/Oxlint/jscpd foundation, make existing gates and baseline tracking `.ts`/`.tsx`-ready, and stop new `.mjs` and structural bloat on Day 0 without touching `vendor/dsh/` or altering shipped pack behavior?
- adjacent contracts: `docs/engineering/testing.md`, `docs/engineering/repo-hygiene.md`, `docs/engineering/surfaces.md`, `CHARTER.md`
- evidence seam: `pnpm verify --strict-warnings`, `pnpm test`, `pnpm test:mutants`, `pnpm test:client:whole`, `pnpm lint`, `pnpm dup`, `pnpm typecheck`, negative tests under `tests/checks/gates/`
- not in scope: migrating `src/client/`, `src/host/`, `src/lib/`, `scripts/bsim/`, `checks/`, `tools/`, `probes/`, or legacy `tests/`; modifying `packages/bizsim-pack/package.json`; moving `client/client.js`; removing the 400L rule in `client-modules.spec.mjs`; touching `vendor/dsh/`
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `docs/engineering/` + `checks/gates/` + root compiler/lint/test configs
- discovery entry: `AGENTS.md` -> `CHARTER.md` -> `docs/engineering/`
- earliest capture layer: `pnpm verify --strict-warnings`, `pnpm test:checks`, `pnpm lint`, `pnpm dup`, `pnpm typecheck`, `pnpm test:client:whole`
