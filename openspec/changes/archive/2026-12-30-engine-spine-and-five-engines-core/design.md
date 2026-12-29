# Design

## Context

- Touched DSH plugin plane: **deterministic software plane** (`packages/bizsim-pack/src/shared/methods/`, `packages/bizsim-pack/src/lib/`, `packages/bizsim-pack/scripts/bsim/`, `tools/build/`, `checks/gates/pack.ts`, `checks/gates/workspace.ts`, `checks/mutants/run.ts`, `openspec/triggers.md`). Zero edits to `vendor/dsh/` (`R-001`), zero runtime npm dependencies (`R-003`), zero edits to `presets/` or `src/client/`.
- Checked rejected: R-001, R-002, R-003, R-011, R-019, R-023, R-024, R-028, R-032, R-033, R-060

## Goals / Non-Goals

### Goals
- Eliminate all Node/CLI/projection two-method hardcoding via an open-closed `NodeSimulationMethod` v2 contract plus shared helpers (`method-kit.ts` in `packages/bizsim-pack/src/lib/methods/`, `primitives.ts` in `packages/bizsim-pack/src/shared/methods/`).
- Establish `ENGINE.md` (under `packages/bizsim-pack/src/methods-specs/<engine-id>/`) as the single human-authored source of truth per method, compiled by a deterministic generator (`method-manifests.ts` in `tools/build/`, checked in `checks/gates/pack.ts` and hashed by `tools/build/pack.ts`) into two tracked TypeScript artifacts: lightweight isomorphic routing metadata (`manifests.generated.ts`, zero SOP prose in browser bundles) and Node-only full SOP + minimal JSON guides (`guides.generated.ts`).
- Deliver auth-locked `bsim method set` (isolated in a dedicated `method-set.ts` module under `packages/bizsim-pack/src/lib/` to preserve the pinned `state.ts` export surface) and `bsim methods` CLI commands.
- Implement three deterministic, conserved SMB simulation engines (`funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`) with exact financial accounting invariants, `mode: 'reverse_breakeven'` support, and curated mutation kill coverage.

### Non-Goals
- Do not add `bizsim_methods` host tool or modify Lead skills (Issue 02).
- Do not add `/bizsim/methods` or `/bizsim/specimens` HTTP routes, bundled specimens, `SlotFactory`, or React labs (Issues 03–04).
- Do not bump `RUN_SCHEMA_VERSION` beyond `14` or introduce any probabilistic Monte Carlo engine (`T-003`).

## Decisions

1. **Open-Closed `NodeSimulationMethod` v2 + `method-kit.ts`**:
   - Extend `NodeSimulationMethod` with cohesive method-owned capabilities: `artifactFile`, `schemaTag`, `compassHint`, `preflightMarkdownProjection`, `projectToMarkdown`, `renderSummaryTable`, `loadBriefLedger`, `summarizeForPanel`, `extractIterationMetrics`, `hasComputedOutputs`, `referencedBasisIds`, `gateHints`, and `minimalExampleJson`.
   - `navigation.ts`, `scenario-render.ts`, `brief-crosscheck.ts`, `panel-render.ts`, `iteration-diff.ts`, `pack.ts`, `gate-hints.ts`, `cockpit/studio.ts`, and `checks/gates/workspace.ts` dispatch purely through registered methods — zero `if (method === 'multi-period-cashflow')` branches remain.
   - `packages/bizsim-pack/src/lib/methods/method-kit.ts` owns shared Basis anchor resolution, `conditional_refs` aggregation, `EPSILON` parity helpers, Markdown Scenario Matrix projection, and summary-table rendering to prevent `jscpd` duplication across all five engines.
2. **Shared Math & `R-033` Unit Primitives (`primitives.ts`)**:
   - Place `primitives.ts` in `packages/bizsim-pack/src/shared/methods/` (zero `node:*`) and import it from `shared/what-if.ts` and all new engines.
   - Separate **duration scalars** (`days`/`天`/`weeks`/`周` without leading `/`, `每`, `按`) from **per-period rates** (`/month`, `/week`, `/day`) so `ar_days` (`days`) never triggers false period-mismatch failures inside monthly/weekly models.
   - Extend count denominators (`click`, `clicks`, `return`, `returns`, `buyer`, `buyers`, `份`, `批`, `件`, `单`, `盒`, `套`) while rejecting ambiguous `"¥"` and scaled magnitudes (`万元`, `kCNY`, `M EUR`).
   - Standardize `roundHalfAway(value, decimals)`, `ceilExact(value)`, and `resolvePayback(...)` (`positive_from_start | recovered | unrecovered` with `paybackPeriod === null` unless `'recovered'`).
3. **Auth-Locked `bsim method set` (`method-set.ts`)**:
   - Keep `state.ts` exports unchanged (`tests/contracts/module-surface.spec.ts`); implement `setCaseSimulationMethod` in `packages/bizsim-pack/src/lib/method-set.ts` using `withGuardedCaseLock`, `checkAuthorize(runDir)`, `caseFiles(runDir)`, and `mutateStateWithAudit`.
   - Allow mutation ONLY when: (a) `phase ∈ {'intake', 'framed', 'basis'}`, (b) `status ∉ {'blocked', 'superseded'}`, (c) `basis_digest === null`, (d) `checkAuthorize(runDir).ok === false`, (e) no conflicting scenario JSON artifact from a different registered method exists on disk, and (f) target method is registered (no-op idempotent return when already set to target).
   - Consume zero `ask_receipt` rows; atomically update `state.json`, refresh `CURRENT.md`, and append to `journal.md` and `logs/checks.md`.
4. **Cross-Engine `bsim rerun` & `bsim diff`**:
   - Include `'state.json'` in `rerun.ts` `snapshotFiles` so every archived iteration retains its exact method declaration.
   - Widen `IterationMetricChange.source` in `packages/bizsim-pack/src/shared/contracts.ts` from `'model' | 'timeseries'` to `string`, and make `iteration-diff.ts` probe all registered methods across `iterPrefix`.
5. **Deterministic `ENGINE.md` Manifest Generator (`method-manifests.ts`)**:
   - Parse YAML frontmatter + Markdown body from `packages/bizsim-pack/src/methods-specs/<id>/ENGINE.md` via build-time devDependency `yaml` (zero runtime pack dependencies per `R-003`).
   - Enforce 1:1 parity against `SharedSimulationMethod` (`id`, `version`, `artifact_file`, `schema_tag`, `key_formulas`), rejecting missing, extra, or drifted fields.
   - Emit two tracked files (`manifests.generated.ts` in `src/shared/methods/` for browser-safe routing cards; `guides.generated.ts` in `src/lib/methods/` for Node-only full SOP + minimal valid JSON examples).
   - Wire `--check` into `checks/gates/pack.ts` and include `src/methods-specs/**/ENGINE.md` in `tools/build/pack.ts` input hashing.
6. **Three Hardened SMB Math Kernels**:
   - `funnel-cohort` (`bizsim-funnel-cohort/1`, `scenarios/funnel-cohort.json`): per-cell `(m,c)` + ratio-of-sums portfolio conservation (`blended_order_return_rate` vs `blended_gmv_return_rate`), exact gross/net repeat returns with `return_cogs_recovery_rate ∈ [0,1]`, separated Unit-Cohort (`m=1`, unified `payback_kind`, `cac_payback_month: null` unless `'recovered'`) and Calendar Marketing Cash axes, unbounded `fc.breakeven_repeat_orders_per_buyer.v1`, `mode: 'cohort_forward' | 'reverse_breakeven'` with `solved_for_basis_ref` verified `status: 'missing'` (never admitted to numeric inputs).
   - `inventory-working-capital` (`bizsim-inventory-wc/1`, `scenarios/inventory-wc.json`): explicit `opening_lots[]` FIFO value conservation `V[t-1] + R_val[t] - COGS_norm[t] - COGS_clr[t] === V[t]`, per-period supplier balance-sheet recursion (`Prepay`, `AP`, supporting `L=0` & `K=0`), exact multi-period lagged AR `AR(t) = sum_{k=0}^{q-1} Rev(t-k) + f*Rev(t-q)` (bit-identical to `multi-period-cashflow` when `ar_days <= D`), non-annualized Horizon GMROI (`null` on zero denom), signed `net_working_capital_tied(t)`, exact MOQ guard `qty === 0 || (qty >= moq && (qty - moq) % multiple === 0)`.
   - `pricing-channel-mix` (`bizsim-pricing-mix/1`, `scenarios/pricing-mix.json`): unified closed-form breakeven lift `Shortfall / (m_inc * sum Q_base)` with discriminated `breakeven_status` (`already_accretive | achievable | unachievable_negative_margin`), directed `migrations[]` with non-negative unit guard `migrated_out <= base_units * (1 + min(0, volume_lift_ratio))`, `min_commission_per_order`, `commission_base: 'pocket' | 'list'`, `*_ratio` fields, `pm.negative_margin_cell_count.v1`, and `mode: 'reverse_breakeven'` support.
   - Register all three scenario JSON artifacts in `ARTIFACT_SCHEMA_REGISTRY` (`27 -> 30` entries) and add their artifact filenames to `checks/gates/workspace.ts` forbidden template pre-creation list.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `bsim method set` pre-auth lock | Missing `--method` fails closed (exit 2) before touching disk | Unknown/non-string method ID or invalid `state.json` fails closed leaving disk untouched | Legacy `v11` run without `simulation` field fails closed (`requires v12+`) without mutating state | Registered `v12..v14` method at `intake/framed/basis` with `basis_digest === null` and `!checkAuthorize.ok` commits atomically | Session-independent case lock; switching to same method is idempotent no-op without revision churn | After fixing unauthorized state or removing conflicting scenario artifact, retry succeeds cleanly; post-`basis_authorize approve` always refuses |
| `method-manifests --check` (`pack` gate) | Missing `ENGINE.md` or generated `.ts` fails `pack` gate | Invalid frontmatter, missing required key, or formula/schema mismatch fails `pack` gate | Stale generated file after editing `ENGINE.md` fails `pack` gate naming `pnpm manifests:gen` | Newly added registered method must ship matching `ENGINE.md` + regenerated outputs | Pure deterministic repo gate (sessionless) | Running `pnpm manifests:gen` restores deterministic byte-identical green pass |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `bsim method set` | Symlinked `state.json`, `CURRENT.md`, `journal.md`, `logs/checks.md`, or `scenarios/*` refused via contained I/O (`G18`) leaving disk unchanged | Unreadable/corrupt `state.json` or `decisions/DECISIONS.md` fails closed before mutating state |
| `method-manifests --check` | Symlinked `ENGINE.md` or generated file refused via `lstatSync` (`isSymbolicLink()`) | Unreadable `ENGINE.md` or directory at expected path fails closed with explicit error |

## Alternatives

- **Multi-tarball external engine plugins (Candidate B)**: Breaks `R-002` (single publish tarball), causes Host vs out-of-process `cli.mjs` split-brain, opens `behaviorDigest` drift (`R-011`), and requires experimental DSH packages. Deferred to observable trigger `T-038`.
- **PTC / MCP remote calculation backend (Candidate C)**: Violates out-of-process `bsim` determinism (`CHARTER.md` §2), `R-021` export portability, `R-029` restricted-run confidentiality, and `R-003` offline install.
- **Case-snapshotted JSON Formula-Graph DSL**: Enables LLM self-grading math (`R-032`/`R-033`), Greenspun complexity (`R-060`), and schema hallucination (`T-034`).
- **Build-time `.md` inlining in `pack.ts`**: Breaks direct `.ts` execution under `vitest`, `tsx`, and `tsc -b` and bloats browser bundles with Agent SOP prose; replaced by tracked generated TypeScript modules (`manifests.generated.ts` + `guides.generated.ts`).
- Promote to openspec/rejected/: no (existing R-001/R-002/R-003/R-011/R-019/R-032/R-033/R-060 already cover single-pack, single-writer, zero-dep, closed-formula, and no-DSL invariants; external companion engine plugins are recorded as trigger T-038 in openspec/triggers.md)

## Risks / Trade-offs

- **Scope size across 3 new engines in one Change**: Mitigated by strict Milestone A → B → C Red→Green sequencing, shared `method-kit.ts`/`primitives.ts` keeping each engine compact and acyclic (`tests/contracts/module-surface.spec.ts`), and independent mutant kill verification.
- **Frontend lab parity gap between Change 1 and Change 4**: Existing `cockpit-studio.spec.ts` checks `what-if` and `multi-period-cashflow` and degrades safely to `null` for engines without registered Cockpit labs yet; 5:5 client lab parity is closed in Issue 04 (`ux-v10-five-labs-and-calc-receipts`).

## Migration Plan

none: `RUN_SCHEMA_VERSION` stays `14`, legacy `v11..v14` `what-if` and `multi-period-cashflow` cases remain 100% readable and valid without migration.
