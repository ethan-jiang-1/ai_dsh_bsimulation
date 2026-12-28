# Code Discipline & TypeScript Alignment

> Read when: you are creating or modifying source files, test suites, maintenance
> scripts, or static enforcement gates in this repository.

Standing contract for repository language selection, compiler/linter enforcement, script execution, and structural anti-bloat rules (aligned with `vendor/dsh` `dsh-v0.3.0-rc.4`).

## 1. Language Baseline (`vendor/dsh`-Aligned Rules R1–R8)

Every new file in this repository defaults to strict TypeScript / TSX / CSS Modules unless it falls under an explicit closed-set exception below:

| Rule | Layer | Mandatory Standard | Enforcement |
|---|---|---|---|
| **R1** | Host / Shared / CLI internals (`packages/bizsim-pack/src/`, `scripts/`) | Strict `.ts` inheriting `vendor/dsh/tsconfig.base.json` (`strict`, `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`); `paths: {}`; builds to gitignored `packages/bizsim-pack/lib/` | `tsc -b packages/bizsim-pack`, `verify-plugin-entry-exports` |
| **R2** | Web Client UI & Styles (`packages/bizsim-pack/src/client/`) | `.tsx` / `.ts` (`jsx: "react-jsx"` using `PLATFORM_MODULES` `react/jsx-runtime`) + multi-line `.css` / `*.module.css` stylesheets (`rolldown` + `lightningcss`, injected as scoped `<style data-plugin>` and removed on `dispose()`); zero `createElement`/`h()`/`var` and no CSS-in-JS stylesheet blocks (small `CSSProperties` token objects for dynamic layout remain) | `tsconfig.client.json`, `verify-client-domain-graph`, Oxlint `react` hooks |
| **R3** | Test Suites (`tests/`) | Vitest 4 (`*.spec.ts`, `*.spec.tsx`, `*.e2e.ts`, `*.entry.ts`, `*.test.ts`) with `pool: 'forks'`, `--no-webstorage`, single-React `resolve.alias`, and `@vitest/coverage-v8` | `checks/test/lanes.ts`, `checks/quality/baseline-guard.ts` |
| **R4** | Maintenance Scripts (`checks/`, `tools/`, `probes/`, `snapshots/`) | `.ts` executed via `tsx` / `node --import tsx/esm`; typechecked under root `tsconfig.scripts.json` | `tsc --noEmit -p tsconfig.scripts.json`, `language-discipline` |
| **R5** | Oxlint + Pre-commit | `.oxlintrc.json` mirrors `vendor/dsh` (`categories.correctness: "off"`, `typeAware: true`, `sonarjs`, `@stylistic`, test-only relaxations, `react/rules-of-hooks` + `exhaustive-deps`, exact `packages/bizsim-pack/lib/**` ignore); `.oxlintrc.staged.json` runs on staged `.ts`/`.tsx` in `pre-commit` | `pnpm lint`, `pnpm lint:staged`, `tools/dev/hooks/pre-commit` |
| **R6** | Structural Guards | `language-discipline`, `verify-no-unknown-casts` (AST fingerprint ratchet), `verify-plugin-entry-exports` (Loader surface only), `verify-client-domain-graph` (layering & cycles), `static-shapes` (AST stacked-JSDoc and closed ephemeral-token/stale-`.mjs` comment checks; never natural-language prose regexes per `R-062`), `.jscpd.json` (`minTokens: 60`, `minLines: 6`), plus `verify-node-next-types` & `verify-export-jsdoc` (when `lib/` ships) | `pnpm verify`, `pnpm dup` |
| **R7** | Runtime Validation (`R-030`) | Trust static TypeScript inside typed in-process seams; treat all untrusted external inputs (CLI argv, disk JSON/Markdown, HTTP bodies, plugin `Config['~standard']`) as `unknown` and narrow via runtime validators | `checks/gates/document-only.ts`, runtime validator specs |
| **R8** | Source vs Artifact Plane | In-repo development & Vitest read authoritative `<pack>/src/` directly; installed `dsh plugin add` runtime executes compiled JS artifacts in bare `node` without `tsx` | `vitest.config.ts`, `pack-install` |

### Comment & Prose Truth (Write-Time & Review-Time, `R-062`)

1. **Do not narrate code**: skip comments that restate what identifiers or control flow already say.
2. **Fix the type/structure instead of writing a confession**: if a comment apologizes for a lying type or workaround, tighten the type/boundary (`R7`) and delete the confession.
3. **Present-tense invariants only**: document only non-obvious invariants, host/external quirks, or negative-space decisions verifiable at `HEAD` (keep `(BUG-NNN)` trace tags); never write `used to ... now ...` change narration, session/reviewer IDs, or stale `.mjs` names (`static-shapes` enforces the structural/token subset mechanically).
4. **Review authority**: apply `vendor/dsh`'s [`dsh-prose-standard`](../../vendor/dsh/.agents/skills/dsh-prose-standard/SKILL.md) and [`dsh-trim-cot-leakage`](../../vendor/dsh/.agents/skills/dsh-trim-cot-leakage/SKILL.md) (wired into `pnpm closeout -- --review-packet`) instead of maintaining a second prose guide here ([R-062](../../openspec/rejected/repo.md#r-062)).

## 2. Closed-Set Exceptions (`checks/gates/language-discipline.ts`)

**Zero new `.mjs`/`.js` files are permitted anywhere in the repository** outside the closed baseline enforced by `checks/gates/language-discipline.ts` (the retired Phase 4 transitional lists are void: reviving a `legacy` entry is red):

| Exception | Scope | Class & Reason | Guard & Exit Condition |
|---|---|---|---|
| **1. CLI thin forwarder** | `packages/bizsim-pack/scripts/bsim/cli.mjs` | Permanent — external relative path contract (`./bin/bsim`, skills, docs) | Dual-mode forwarder: source checkout loads `scripts/bsim/cli-main.ts`, installed profile loads `<pack>/lib/bsim-cli.js`; internal CLI modules are `.ts` |
| **2. Zero-build case runner** | `packages/bizsim-pack/scaffold/templates/run/bin/bsim.mjs` | Permanent Class C — copied into standalone user case directories without `node_modules`/`tsx` | Frozen compact single-file runner verified in bare `node` |
| **3. POSIX shell helpers** | `tools/dev/env.sh` and existing `tools/dev/*.sh` | Permanent Class B — `source` mutates parent shell env (`DSH_HOME`) | Only operations impossible in a child process remain `.sh` |

## 3. Anti-Bloat & Code Length Discipline (No Artificial `max-lines`)

Following `vendor/dsh`, **code files do not carry an artificial per-file `max-lines` ceiling**. Line-cap cliffs cause artificial line compression (`399`-line files) and shallow splits without preventing coupling cycles. Instead, bloat is controlled structurally by:

1. **Client 3-layer dependency graph** (`verify-client-domain-graph`): `contract/` ← `<domain>/` (zero cross-sibling imports, zero cycles) ← `apply.ts`/`index.ts`.
2. **Minimal plugin entry surface** (`verify-plugin-entry-exports`): Loader fields only (`name`, `inject`, `Config`, `apply`), zero `export default` (`R-008`), zero helper leakage.
3. **Line width & style separation**: `@stylistic/max-len` (code width limit `140`, forbidding compressed single lines) + `*.module.css` separation for stylesheets.
4. **Clone prevention**: `.jscpd.json` (`minTokens: 60`, `minLines: 6`, `mode: "mild"`, ignoring `**/tests/**`, `**/tsdown*.config.ts`, and exact `packages/bizsim-pack/lib/**`).
5. **Function complexity ratchet & doc budgets**: `checks/gates/complexity.ts` (monotonically non-increasing per-function cyclomatic ceiling) plus disclosure line budgets on `AGENTS.md` and `CHARTER.md`.
6. **`src/lib/` acyclic & layered boundary**: `packages/bizsim-pack/src/lib/` maintains zero static value import cycles (Tarjan SCC) and zero imports into `host/`, `cockpit/`, or `client/` (pure core modules such as `state-core.ts` and `tool-trace-rules.ts` sit below orchestrators and host adapters), pinned in `tests/contracts/module-surface.spec.ts`.

When splitting large modules, split along independent mutable state machines or cohesive domain boundaries—never create shallow helper bags that leak internal state.

## 4. Tier A vs Tier B Coverage Boundary

- **Tier A (Active Target)**: Full alignment with `vendor/dsh` TypeScript/TSX/CSS Modules, Vitest 4, `tsx` scripts, Oxlint type-aware + `sonarjs` + `@stylistic`, and structural gates; `test:coverage` is disabled in CI/local pipelines per [R-053](../../openspec/rejected/repo.md#r-053), with behavioral defense carried by `test` + `test:mutants` + `checks/quality/baseline-guard.ts` (`coverage-baseline.json` stays only as a non-loosening ratchet for explicit `--coverage` runs).
- **Tier B (Deferred Assessment)**: Closing remaining per-file uncovered lines toward `vendor/dsh`'s `100%` per-file bar is audited separately when coverage is explicitly re-enabled.

## See also

- Evidence lanes, runner budgets, and coverage policy: [testing](testing.md)
- Repository invariants and governance gates: [CHARTER](../../CHARTER.md)
- Registered static gates and quality baselines: [checks/README](../../checks/README.md)
