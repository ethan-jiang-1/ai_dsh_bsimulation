# Design: bp-lock-engine-and-skills

## Context

This change touches both planes: the deterministic software plane (`what-if` v2 causal DAG kernel, Node adapters, closed formula registry, and mutants) and the model-visible agent plane (on-demand `src/methods-specs/what-if/ENGINE.md` plus additive routing in `sim-engines`, `simulate`, `red-team`, and `pev-validate` skills), alongside the governance constitution (`exploratory-bp-simulation.md`, `CHARTER.md` §18, `R-032`/`R-064`, `T-003`/`T-039`/`T-040`).

- Checked rejected: R-001, R-003, R-014, R-015, R-028, R-032, R-033, R-054, R-062

## Goals / Non-Goals

**Goals**
- Codify BizSim's exploratory BP north star, two-face plain-language boundary, and single-core `what-if` admission bar in policy, `CHARTER.md` §18, `R-032`/`R-064`, and `T-003`/`T-039`/`T-040`.
- Ship zero-dependency isomorphic `bizsim-causal-what-if/2` supporting single-period and `1..60` period causal stock-flow models, strict dimensional algebra (`R-033`), acyclic within-period execution (`prev`/`lag` cross-period feedback), `vital_lever <= 12` / `nodes <= 60`, `missing` basis refusal in forward calc (allowed in Goal-Seek), 4 built-in deterministic lenses (`calc.causal_{eval,tornado,goalseek,mc}.v2`), readable Chinese formula table projection, and 4 exploratory BP blueprints with omission checklists.
- Preserve `RUN_SCHEMA_VERSION = 14`, `DEFAULT_SIMULATION_METHOD_VERSION = 1`, `SHARED_FORMULAS` (9 v1 formulas), legacy `what-if/1` compatibility, and all `R-015`/`R-062` prompt/skill byte ceilings and guardrails.
- Align `critic` (`red-team`) onto single-pass isolated adversarial pre-mortem attacking projected Chinese formulas (avoiding multi-round sycophancy collapse) and `validator` (`pev-validate`) onto decoupled blind rubric checks atop deterministic `bsim calc`/`bsim check`.

**Non-Goals**
- Replacing bundled specimens, changing Cockpit UI or `studio.ts` wire shapes (Change 2).
- Deleting the 4 abandoned engines (`multi-period-cashflow`, `funnel-cohort`, `inventory-working-capital`, `pricing-channel-mix`) yet (Change 3).
- Editing any `preset.patch.yml` (47 B total headroom) or `basis/SKILL.md` (51 B headroom), or touching `vendor/dsh/`.
- Claiming credentialed live-LLM trajectory behavior from static/deterministic checks (`R-054`).

## Decisions

1. **Keep `R-032` Active & Add `R-064`**: Retain `R-032` in `## Active` (never superseded) because anti-mental-math, anti-black-box-code, and `BASIS.md` input-only isolation remain iron laws; clarify that governed finite-operator dimension-checked acyclic DAGs projected for Red-Team audit satisfy `R-032`. Add Active `R-064` barring vertical daily-operations calculators or fixed templates (`multi-period-cashflow`) as peer top-level engines; reserve top-level additions for mathematically orthogonal triggers `T-039` (`decision-tree`) and `T-040` (`wargame`).
2. **Dual-Version `what-if` Without Bumping `RUN_SCHEMA_VERSION`**: Keep `RUN_SCHEMA_VERSION = 14` (avoids churning all 5 specimens and `v15-future` fixture) and keep `DEFAULT_SIMULATION_METHOD_VERSION = 1` (`R-028` fallback for omitted `v7..v11` runs). Advance only `WHAT_IF_METHOD_VERSION = 2` and dispatch all 12 `NodeSimulationMethod` hooks inside `lib/methods/what-if.ts` by `isCausalWhatIfDocument(doc)` (`schema === 'bizsim-causal-what-if/2'`). Reject `method_version: 1` carrying a v2 document in `checkScenario`.
3. **Closed Lens Formula IDs (`calc.causal_*.v2`)**: Keep `SHARED_FORMULAS` (9 v1 formulas) unchanged so `FORMULAS === SHARED_FORMULAS === WHAT_IF_FORMULAS` stays intact. Register 4 closed causal lens IDs (`calc.causal_eval.v2`, `calc.causal_tornado.v2`, `calc.causal_goalseek.v2`, `calc.causal_mc.v2`) in `WHAT_IF_SHARED_METHOD.formulaIds` and `what-if/ENGINE.md#key_formulas` so `isRegisteredFormulaId()` in `brief-core.ts` remains strictly fail-closed while `loadBriefScenarioLedger` reconciles `DECISION.json#change[]` rows by `metric_id` (= node ID) + `scenario_id` + `effect_kind`.
4. **Zero-Dep Isomorphic Engine + Low-Complexity Decomposition**: Place pure engine logic in `src/shared/methods/what-if-causal.ts` (zero `node:*`, zero third-party deps per `R-003`, zero `!`/`any`/`as unknown`, unique `isCausalWhatIf*`/`hasCausalWhatIf*` predicate names, every function complexity `<= 25`). Keep Node I/O, Basis hydration, Markdown projection, and brief ledger adaptation in `src/lib/methods/what-if-causal-node.ts`.
5. **SOP in `what-if/ENGINE.md`, Non-Pruning Routing in Roomy Skills**: Respect `R-015` (47 B `totalPatchBytes` headroom) and `R-062` (zero guardrail pruning without L3.5 `repeat >= 3` ablation) by authoring the full causal DAG schema, WWHTBT elicitation guide, and 4 blueprints inside on-demand `src/methods-specs/what-if/ENGINE.md` (zero 4KB surface cap) and making small additive updates only in `sim-engines` (+1256 B free), `simulate` (+387 B free), `red-team` (+3034 B free), and `pev-validate` (+2117 B free).
6. **Mainstream Anti-Sycophancy Adversarial Pre-Mortem + Decoupled Blind Verifier**: Grounded in 2024–2026 MAD sycophancy evidence and neuro-symbolic verification practice, `red-team` executes a single-pass isolated pre-mortem attacking the projected Chinese formula table for V-2 structural omissions and concrete stress parameters, while `pev-validate` stays isolated from `EXECUTE.md` and verifies 3 crisp rubrics atop deterministic `bsim calc`/`bsim check` (formula table parity, `conditional_refs`/`missing` hygiene, and preservation of Red-Team/panelist `CRITICAL` risks in `DECISION.json`).

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `compileCausalModel` (DAG/dims/V-1/V-3) | Missing `nodes`/`horizon` throws `[struct]` | Unknown op/node/unit or cycle throws `[struct]`/`[dim]`/`[cycle]` | v1 `what-if` docs bypass v2 compiler cleanly | `bizsim-causal-what-if/2` validated strictly | Pure stateless compilation across sessions | Pure function; fixing input passes cleanly |
| `evaluateCausalWhatIfDocument` (`missing` & `R-033`) | Absent `basis_ref` in `basis.json` fails closed | Scaled units (`万元`, `¥`, `kCNY`), mixed currencies, `conflicting`/`blocked` fail closed | v1 `eligibleBasisForCalc` path unchanged | `status: missing` refused in forward calc (even under overrides), allowed only in `goal_seeks` | Stateless evaluation using frozen `basis.json` | Deterministic re-run with fixed seed |
| `checkWhatIfScenario` (version lock & recompute) | Missing `scenarios/model.json` or `SCENARIOS.md` returns `{ ok: false }` | Corrupt JSON or mismatched `computed`/matrix returns `{ ok: false }` | `method_version: 1` with v1 doc passes; `v7..v11` omitted resolves to `v1` | `method_version: 1` with v2 doc fails closed; `method_version: 2` reconciles v2 | Read-only check, lock-free | Re-running `bsim calc --project` restores sync |
| `loadWhatIfBriefLedger` (`isRegisteredFormulaId`) | Empty `computed` rejects numeric `change[]` row | Unregistered `formula_ref` still rejected by `brief-core.ts` | v1 `derived[]` lookup untouched | v2 registers computed `calc.causal_*.v2` and matches by `metric_id` + `scenario_id` | Read-only ledger | Updating `DECISION.json` passes cross-check |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `checkWhatIfScenario` / `projectWhatIfMarkdown` | Delegates to `readJsonObject(..., { rejectSymlinks: true })` / `caseFiles` containment; symlinks refused | Returns `{ ok: false, errors: [...] }` data; never raw uncaught fs exception |

## Alternatives

- **Add a 6th method ID (`causal-what-if`)**: Rejected — breaks 5:5 parity across 11 assertions (`SharedMethodRegistry`, `NodeMethodRegistry`, `STUDIO_LABS`, `GuidePage`, `specimens/`), duplicates `what-if`, and violates single-core `R-064`.
- **Bump `RUN_SCHEMA_VERSION` to 15**: Rejected — churns all 5 bundled specimens and invalidates `tests/fixtures/schema-corpus/v15-future/` without benefit when `state.simulation.method_version` already versions simulation engines.
- **Supersede `R-032` or add arbitrary JS/Python expression eval**: Rejected — weakens anti-mental-math/anti-black-box guarantees (`openspec/policies/exploratory-bp-simulation.md`, `R-003`).
- **Free-form multi-round debate between Lead and Critic**: Rejected — induces LLM sycophancy collapse and wastes tokens without deterministic grounding; single-pass isolated pre-mortem fed into deterministic `what-if` v2 stress scenarios is both stronger and cheaper.
- Promote to openspec/rejected/: yes (artifacts: elevating vertical SMB daily calculators or fixed-financial-template calculators into top-level peer engines alongside what-if)

## Risks / Trade-offs

- **Existing tests asserting `what-if` `version === 1`**: Mitigated by updating the 3 exact pins (`simulation-methods.spec.ts`, `host-typed-tools.spec.ts:482`, `dsh-plugin-lifecycle.spec.ts:390`) while keeping legacy `v7..v11` fallback `=== 1`, and checking `projection-wire-contract.spec.ts`.
- **Mutant baseline & anchors (`M1..M93`)**: Preserved untouched by leaving `src/shared/what-if.ts`, `studio-labs.tsx`, and `studio.css` untouched; adding `M94..M99` requires recording the baseline on a clean committed tree (`checks/mutants/run.ts:1235`).
- **Keyless evidence limit**: Live LLM authoring accuracy for `bizsim-causal-what-if/2` is not proved by unit/gate tests and remains tracked for credentialed `probe:trajectory` in Change 3 (`R-054`).

## Migration Plan

Additive dual-version upgrade (`what-if` v1 remains readable; `what-if` v2 is opt-in via `schema: "bizsim-causal-what-if/2"` on `method_version: 2` runs). Legacy 4 non-`what-if` engines stay registered until Change 3 removes them atomically alongside `GuidePage`/`Settings` cleanup.
