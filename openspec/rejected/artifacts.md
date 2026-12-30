# Rejected: artifacts

## Scope

Rejected modeling, calculation, provenance, and deliverable-rendering designs
for the `artifacts` domain (`artifacts/basis`, `artifacts/scenarios`,
`artifacts/assessment`, `artifacts/candidate-plan`, `artifacts/expert-panel`,
`artifacts/decision-brief`). Enforced by `checks/gates/rejected.ts`.

## Active

### <a id="r-032"></a>R-032 — Folding calculator formulas or Monte Carlo distributions into `BASIS.md`
- **Seam**: `protocol | gate`
- **Rejected**: Embedding calculated outputs, formula execution, or Monte Carlo probability distributions inside `basis/BASIS.md`, allowing free-text unverified derived numbers in `scenarios/SCENARIOS.md`, or executing black-box scripts/`eval` outside governed registries.
- **Why**: Mixes declared input facts/assumptions with derived outputs, lets models hallucinate arithmetic (`"roughly"`, `"about"`), and breaks deterministic reproducibility of scenario metrics.
- **Instead**: Keep `BASIS.md` / `basis.json` strictly as declared inputs (`B-*` / `SRC-*`) with Basis-digest keeping header `readiness` separate; compute all derived numbers via `bsim calc` using either closed `calc.*.v1` formulas or the governed `bizsim-causal-what-if/2` finite-operator, dimension-checked, acyclic DAG registered under closed `calc.causal_*.v2` lens IDs and projected to a readable Chinese formula table for Red-Team audit.
- **Reopen when**: never for putting outputs or distributions inside `BASIS.md`; `T-003` resolved by hosting deterministic-seed uncertainty (`calc.causal_mc.v2`) strictly inside `what-if` v2, never in Basis.
- **Origin**: `2026-10-22-deterministic-calculator`, `2026-10-23-basis-digest-readiness-versioned`, `bp-lock-engine-and-skills`, `openspec/triggers.md` (Legacy: D8, D16, D17, D24, D45)

### <a id="r-033"></a>R-033 — Silent dynamic unit/currency rescaling in `bsim calc`
- **Seam**: `gate | protocol`
- **Rejected**: Automatically rescaling mismatched input units or currencies inside `bsim calc` (e.g., silently converting `M EUR` to `EUR * 1e6` or normalizing arbitrary currencies into `CNY/person`).
- **Why**: Silent scaling hides unit/currency inconsistencies in `basis.json`, produces quietly wrong financial ratios (`calc.human_efficiency.v1` fixes `CNY/person`), and violates `openspec/policies/evidence-and-claims.md` (gaps and mismatches must surface loudly, never silently guess).
- **Instead**: Fail closed on unit/scale/domain mismatches and require explicit declared Basis values and units.
- **Reopen when**: A versioned formula explicitly declares a governed FX-rate Basis input (`B-*`) with full provenance.
- **Origin**: `2026-12-03-calc-unit-and-domain-guards`, `2026-10-23-calc-cny-efficiency` (Legacy: D44)

### <a id="r-034"></a>R-034 — Letting agents hand-author `deliverables/FINAL.md` prose directly without `DECISION.json`
- **Seam**: `protocol | gate`
- **Rejected**: Treating free-form model-written `FINAL.md` as the source of truth for the executive brief, or letting unsettled/rejected `D-*` assessment rows appear as settled claims in `FINAL.md`.
- **Why**: Free-form briefs routinely drop dissent, omit `DEC-*` human records, cite unsettled `D-*` rows, and diverge from what Cockpit Decision Studio renders.
- **Instead**: Keep `assessment/DECISION.json` as the sole structured brief source, render `deliverables/FINAL.md` deterministically via `bsim`, and enforce settled `D-*` / `B-*` / `DEC-*` provenance in `checkFinal`.
- **Reopen when**: never: single brief source and provenance invariant (`openspec/specs/artifacts/decision-brief/spec.md`).
- **Origin**: `2026-10-22-assessment-did-settlement`, `2026-10-22-gate-contract-brief-panel`, `2026-10-23-decision-brief-minimum` (Legacy: D18, D23, D30)

### <a id="r-035"></a>R-035 — Averaging expert-panel verdicts or collapsing chair dissent into fake unanimity
- **Seam**: `protocol | gate`
- **Rejected**: Computing numeric averages/votes across expert panelists, or letting the chair summarize split/opposing verdicts as unanimous consensus.
- **Why**: Averaging hides minority kill-criteria and creates false confidence on high-stakes business decisions.
- **Instead**: Keep 3–5 independent rubric-scored expert lenses with distinct structured verdicts and enforce dissent preservation in `checkPanel`.
- **Reopen when**: never: expert-panel independence invariant (`openspec/specs/artifacts/expert-panel/spec.md`).
- **Origin**: `2026-10-22-panel-gate-content`, `2026-12-04-fix-panel-gate-consistency`

### <a id="r-036"></a>R-036 — Adding hidden advisory/retro modes or a second terminal deliverable class
- **Seam**: `protocol`
- **Rejected**: Adding an ungoverned hidden advisory shortcut mode, faking post-adoption execution/retro tracking with a status field on `FINAL.md`, or accepting non-BP inputs silently without an explicit consumer contract.
- **Why**: Undermines the governed run boundary (`FINAL.md` as sole terminal deliverable) and fabricates execution/adoption state the system does not own.
- **Instead**: Keep `FINAL.md` as the sole terminal deliverable class and gate advisory, execution/retro, non-BP input, and cross-run preference profiles strictly behind observable triggers (`T-007`, `T-008`, `T-009`, `T-010`).
- **Reopen when**: `T-007`, `T-008`, `T-009`, or `T-010` fires in `openspec/triggers.md`.
- **Origin**: `openspec/triggers.md`, `openspec/specs/artifacts/decision-brief/spec.md` (Legacy: D19)

### <a id="r-064"></a>R-064 — Elevating vertical SMB calculators or fixed-template models into top-level peer engines
- **Seam**: `protocol | gate | skill`
- **Rejected**: Adding vertical daily-operations calculators (ad funnel, seasonal inventory, promo mix) or fixed financial-statement templates (`multi-period-cashflow`) as top-level peer simulation engines alongside `what-if`.
- **Why**: Fragments UX and agent routing into rigid single-industry templates, bloats prompt/UI surfaces, and drifts BizSim away from assisting high-uncertainty exploratory Business Plans with transparent causality.
- **Instead**: Keep unified causal `what-if` (`bizsim-causal-what-if/2`) as the sole default core engine and nest domain blueprints/checklists as reusable sub-supports under `what-if`.
- **Reopen when**: `T-039` (`decision-tree`) or `T-040` (`wargame`) fires in `openspec/triggers.md` with structural mathematical orthogonality that a causal stock-flow DAG cannot express.
- **Origin**: `bp-lock-engine-and-skills`, `openspec/policies/exploratory-bp-simulation.md`

## Superseded

- none
