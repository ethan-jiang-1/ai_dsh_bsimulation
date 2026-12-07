# Code Discipline & TypeScript Alignment

> Read when: you are creating or modifying source files, test suites, maintenance
> scripts, or static enforcement gates in this repository.

Standing contract for repository language selection, compiler/linter enforcement, script execution, and structural anti-bloat rules (aligned with `vendor/dsh` `dsh-v0.2.2-rc.5`).

## 1. Language Baseline (`vendor/dsh`-Aligned Rules R1–R8)

Every new file in this repository defaults to strict TypeScript / TSX / CSS Modules unless it falls under an explicit closed-set exception below:

| Rule | Layer | Mandatory Standard | Enforcement |
|---|---|---|---|
| **R1** | Host / Shared / CLI internals (`packages/bizsim-pack/src/`, `scripts/`) | Strict `.ts` inheriting `vendor/dsh/tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`); `paths: {}`; builds to gitignored `packages/bizsim-pack/lib/` | `tsc -b packages/bizsim-pack`, `verify-plugin-entry-exports` |
| **R2** | Web Client UI & Styles (`packages/bizsim-pack/src/client/`) | `.tsx` / `.ts` (`jsx: "react-jsx"` using `PLATFORM_MODULES` `react/jsx-runtime`) + multi-line `*.module.css` (`lightningcss` `data-plugin` scoped styles); zero `createElement`/`h()`/`var` or inline CSS-in-JS | `tsconfig.client.json`, `verify-client-domain-graph`, Oxlint `react` hooks |
| **R3** | Test Suites (`tests/`) | Vitest 4 (`*.spec.ts`, `*.spec.tsx`, `*.e2e.ts`, `*.entry.ts`, `*.test.ts`) with `pool: 'forks'`, `--no-webstorage`, single-React `resolve.alias`, and `@vitest/coverage-v8` | `checks/test/lanes.mjs`, `checks/quality/baseline-guard.mjs` |
| **R4** | Maintenance Scripts (`checks/`, `tools/`, `probes/`, `snapshots/`) | `.ts` executed via `tsx` / `node --import tsx/esm`; typechecked under root `tsconfig.scripts.json` | `tsc --noEmit -p tsconfig.scripts.json`, `language-discipline` |
| **R5** | Oxlint + Pre-commit | `.oxlintrc.json` mirrors `vendor/dsh` (`categories.correctness: "off"`, `typeAware: true`, `sonarjs`, `@stylistic`, test-only relaxations, `react/rules-of-hooks` + `exhaustive-deps`, exact `packages/bizsim-pack/lib/**` ignore); `.oxlintrc.staged.json` runs on staged `.ts`/`.tsx` in `pre-commit` | `pnpm lint`, `pnpm lint:staged`, `tools/dev/hooks/pre-commit` |
| **R6** | Structural Guards | `language-discipline`, `verify-no-unknown-casts` (AST fingerprint ratchet), `verify-plugin-entry-exports` (Loader surface only), `verify-client-domain-graph` (layering & cycles), `.jscpd.json` (`minTokens: 60`, `minLines: 6`), plus `verify-node-next-types` & `verify-export-jsdoc` (when `lib/` ships) | `pnpm verify`, `pnpm dup` |
| **R7** | Runtime Validation (`R-030`) | Trust static TypeScript inside typed in-process seams; treat all untrusted external inputs (CLI argv, disk JSON/Markdown, HTTP bodies, plugin `Config['~standard']`) as `unknown` and narrow via runtime validators | `checks/gates/document-only.mjs`, runtime validator specs |
| **R8** | Source vs Artifact Plane | In-repo development & Vitest read authoritative `<pack>/src/` directly; installed `dsh plugin add` runtime executes compiled JS artifacts in bare `node` without `tsx` | `vitest.config.ts`, `pack-install` |

## 2. Closed-Set Exceptions (`checks/quality/mjs-legacy-baseline.json`)

**Zero new `.mjs`/`.js` files are permitted anywhere in the repository** outside the closed baseline enforced by `checks/gates/language-discipline.mjs`:

| Exception | Scope | Class & Reason | Guard & Exit Condition |
|---|---|---|---|
| **1. CLI thin forwarder** | `packages/bizsim-pack/scripts/bsim/cli.mjs` | Permanent — external relative path contract (`./bin/bsim`, skills, docs) | Converged to 2-line forwarder to `<pack>/lib/bsim-cli.js`; internal CLI modules are `.ts` |
| **2. Zero-build case runner** | `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` | Permanent Class C — copied into standalone user case directories without `node_modules`/`tsx` | Frozen compact single-file runner verified in bare `node` |
| **3. POSIX shell helpers** | `tools/dev/env.sh` and existing `tools/dev/*.sh` | Permanent Class B — `source` mutates parent shell env (`DSH_HOME`) | Only operations impossible in a child process remain `.sh` |
| **4. Legacy `.mjs` tests** | Listed in `mjs-legacy-baseline.json` `legacy` | Temporary Phase 4 exit — existing `node:test` suites | Zero new `.mjs` allowed; every migrated suite must be pruned from baseline |
| **5. Legacy `.mjs` scripts** | Listed in `mjs-legacy-baseline.json` `legacy` | Temporary Phase 4 exit — existing `checks/`/`tools/`/`probes/` scripts | Zero new `.mjs` allowed; pruned batch-by-batch as scripts migrate to `.ts` + `tsx` |

## 3. Anti-Bloat & Code Length Discipline (No Artificial `max-lines`)

Following `vendor/dsh`, **code files do not carry an artificial per-file `max-lines` ceiling**. Line-cap cliffs cause artificial line compression (`399`-line files) and shallow splits without preventing coupling cycles. Instead, bloat is controlled structurally by:

1. **Client 3-layer dependency graph** (`verify-client-domain-graph`): `contract/` ← `<domain>/` (zero cross-sibling imports, zero cycles) ← `apply.ts`/`index.ts`.
2. **Minimal plugin entry surface** (`verify-plugin-entry-exports`): Loader fields only (`name`, `inject`, `Config`, `apply`), zero `export default` (`R-008`), zero helper leakage.
3. **Line width & style separation**: `@stylistic/max-len` (code width limit `140`, forbidding compressed single lines) + `*.module.css` separation for stylesheets.
4. **Clone prevention**: `.jscpd.json` (`minTokens: 60`, `minLines: 6`, `mode: "mild"`, ignoring `**/tests/**`, `**/tsdown*.config.ts`, and exact `packages/bizsim-pack/lib/**`).
5. **Function complexity ratchet & doc budgets**: `checks/gates/complexity.mjs` (monotonically non-increasing per-function cyclomatic ceiling) plus disclosure line budgets on `AGENTS.md` and `CHARTER.md`.

When splitting large modules, split along independent mutable state machines or cohesive domain boundaries—never create shallow helper bags that leak internal state.

## 4. Tier A vs Tier B Coverage Boundary

- **Tier A (Active Target)**: Full alignment with `vendor/dsh` TypeScript/TSX/CSS Modules, Vitest 4, `tsx` scripts, Oxlint type-aware + `sonarjs` + `@stylistic`, and structural gates while preserving BizSim's per-file uncovered-line and branch-floor ratchets (`checks/quality/coverage-baseline.json`, with suffix-rename continuity in `checks/quality/baseline-guard.mjs`).
- **Tier B (Deferred Assessment)**: Closing all remaining per-file uncovered lines toward `vendor/dsh`'s `100%` per-file bar is audited and scoped separately after TypeScript migration eliminates defensive dead branches.

## See also

- Evidence lanes, runner budgets, and coverage policy: [testing](testing.md)
- Repository invariants and governance gates: [CHARTER](../../CHARTER.md)
- Registered static gates and quality baselines: [checks/README](../../checks/README.md)
