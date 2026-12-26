# Run playbook (P1/P2)

> Read when: you are operating a run from intake to publish.

This is the operator path for a fixture or real BP run. The framework is runnable,
but H1/H2 remain human decisions.

```sh
source tools/dev/env.sh
pnpm bsim init --workspace . --slug example --bp tests/fixtures/bp/sample.md --type stress_test
pnpm bsim status runs/case-example
```

A v8+ init (current schema: v12) contains L0, the intake frame (including
`## Run posture` in `frame/GOAL.md` for v11+ and `simulation` in v12), the run-wide ledgers, and
scaffolds; the Basis, scenarios, assessment (`ASSESSMENT.md` +
`DECISION.json`), and panel artifacts are written by the phase skill when the
phase starts. `structure` checks the current phase's set; v7 runs keep the old
list.

Start the dev Web GUI with `pnpm dev:gui` (one command; see
[dev-environment](../engineering/dev-environment.md#start-the-isolated-dev-gui)), select the project
directory as the workspace (or pass `--workspace <project>`), open
`runs/case-example` from the Cases view, and select `BizSim Lead`. The Lead
session is created on the project workspace and bound to the run. It reads the
injected `AGENTS.md` and `CURRENT.md`, then loads the entry
skill that `CURRENT.md` names; `state.json` is for machine fields only. The run
map is `README.md`; the phase contract is `reference/PHASES.md`.

Flow:

1. H0: fill `frame/GOAL.md` (including `## Run posture`) and `RUN.md`
   `## Decision question`, record `frame_run confirm`, → `framed`
2. Basis + source ledger → record `basis_authorize approve` with
   `./bin/bsim digest .` → `simulated`
3. simulation + red team + panel + PEV-A + `assessment/DECISION.json` → `reviewed`
4. H1: record `review_route finalize / candidates / stop`
5. `candidate_selection` (`--candidate <id>` or `--candidates <id,id,...>`) +
   candidates + PEV-C → `validated`
6. H2 adopt / revise / alternative / reject at the review route (`validated`
   for a candidate run; `reviewed` for a finalize/quick_review route); author
   `FINAL.md` + `./bin/bsim brief . --write` → `advance --to closed` →
   `present` → `publish` (publish verifies the present record)

For headless runs, H0 can be answered from `human/ANSWERS.json` (H0-only; copy
`human/ANSWERS.example.json`, set `operatorSupplied: true`). The `selected`
label must match the option the card actually shows; the example's `Confirm` is
a placeholder; the Chinese H0 card uses `确认（Recommended）`, an English case uses
`Confirm (Recommended)`. H1/H2 remain human and are not answered by the file. Record an operator-supplied checkpoint
with `bsim decide --owner operator` so the ledger does not read as a human
review. Do not claim a product run until a real Web session has produced
`FINAL.md`, called `present`, and passed `bsim publish`; do not treat an
operator-supplied decision as a real human review.

Basis sources: every `B-*` row’s `source_ref` is a `SRC-*` id from
`basis/sources.json`; fill the `## Sources` and `## Coverage` tables. The BP is
`SRC-1`. A `restricted` source blocks web for the whole run; a `secret` source
is refused. The analyst and critic have no web face; the Lead owns the approved
batch. The v2+ Basis digest includes the ledger.

Before simulation, the human records
`bsim decide <run> --type basis_authorize --option approve --digest "$(bsim digest <run>)"`.
The `authorize` gate compares that row to the current digest. At `reviewed`, the
H1 route is a `review_route` row (`finalize`, `candidates`, or `stop`); `stop`
keeps the run at `reviewed`.

Evidence currency: ASSESSMENT and the active candidate `PLAN.md` carry
`source_iteration` and `source_basis_digest`; PEV-A carries the same, PEV-C
carries `source_iteration` and `plan_digest`. The PEV gate checks `pev/a` plus
only the active candidate lane; a non-active lane is superseded. `candidate_selection`
needs the candidate directory; a `decision_review` disposition applies to the
active candidate, and a non-candidate run records `none`.

Settlement: a D-* row carries `status` (`draft|accepted|revised|rejected`),
`reviewer`, and `plan_effect`; accepted/revised rows cite a `DEC-*`/`human:<name>`
reviewer and at least one `evidence_ready` `SRC-*`. FINAL carries
`outcome_kind` matching H2 and a `claim | basis | judgment | decision | evidence`
source map; key judgments and the map cite only settled D-IDs. FINAL may be
written from `reviewed` once H2 exists.

Derived metrics: a `## Derived Metrics` row names a closed `formula_ref`
(`calc.revenue.v1`, `calc.cac.v1`, `calc.ltv.v1`, `calc.runway.v1`,
`calc.human_efficiency.v1`, `calc.unit_contribution_after_fixed.v1`,
`calc.static_payback_months.v1`, `calc.breakeven_daily_units.v1`,
`calc.target_payback_daily_units.v1`) and a
matching `scenarios/model.json` entry whose `inputs` map each parameter to a
`B-*`. Run `bsim calc <run>`; the scenario gate recomputes and compares the
JSON/Markdown output and unit. Do not hand-write a derived number.

Candidate plans: `plan_level` is `sketch|draft|candidate`; the plan gate checks
the sections/rows for that level and rejects `TBD`/`TODO`/empty cells (use
`unknown — owner: ...; route: ...` only with a real owner and route). A
`decision_review` needs `--gate plan` before `validated`; PEV-C `VALIDATE.md`
names `PLAN.md`.

One run answers one question. A new decision question or a corrected BP is a new
run (`bsim init --workspace <project>`), not an edit of an existing bundle. The
flat model is deliberate ([R-009](../../openspec/rejected/platform.md#r-009), [R-020](../../openspec/rejected/run.md#r-020)); project-level immutable input baselines remain deferred behind active trigger [T-006](../../openspec/triggers.md). A material rerun on the same question is not a new question.

## Continue an existing run

From the repo root:

```sh
pnpm bsim list --workspace .   # every case; it never picks a "latest"
pnpm bsim list --workspace . --json
pnpm bsim index --workspace .  # writes runs/INDEX.md (derived, not state)
```

Read `RUN_RECORD.md` for identity, `state.json` for machine fields, and
`CURRENT.md` for the question, entry skill, and next action. Choose the case by
its question and BP hash, not by mtime. A fresh case's list question is
`(H0 pending)` until H0 writes `RUN.md` `## Decision question`. From inside a
run, `./bin/bsim list` walks to the enclosing workspace's `runs/`;
`--workspace <project>` names it explicitly.

An old case root is not a discovery source. Copy one run into the workspace
with `bsim adopt /old/cases/case-x --workspace .`; the source is unchanged
unless `--move` is passed, and the copied run records `logs/migration.json`.

A renamed directory is warned by `bsim status`; `run_id` stays the init slug. A
run without `run_schema_version` is **legacy**: the record and any newer gate are
reported as `LEGACY`/`legacy: skipped`, never PASS, and the old gates decide its
advances. There is no migration; a run that needs the new contract starts a new
run.

## Failure, block, and rerun

A failed gate names the owning artifact; fix it, then re-run the gate. The
standard repair order:

| failed gate | owning artifact | command |
|---|---|---|
| `frame` | `frame/GOAL.md` | fill the frame; `frame_run confirm` |
| `basis` / `sources` | `basis/BASIS.md`, `basis/sources.json` | fix the rows; `bsim check --gate basis/sources` |
| `authorize` | `decisions/DECISIONS.md` | `basis_authorize approve --digest "$(bsim digest)"` |
| `assessment` | `assessment/DECISIONS.md` | settle D-IDs/evidence; `bsim check --gate assessment` |
| `scenario` | `scenarios/SCENARIOS.md`, `model.json` | fix inputs/rows; `bsim calc .`; recheck |
| `pev` / `plan` | `pev/**`, `candidates/C*/PLAN.md` | fix the lane/plan; recheck |
| `final` | `deliverables/FINAL.md` | fix sections/outcome/source map; recheck |

H routes:

| H | options | phase | cost |
|---|---|---|---|
| H0 | confirm / revise / stop | intake | redo the frame before any Basis |
| H1 | finalize / candidates / stop | reviewed | finalize closes; candidates adds PEV-C; stop stays |
| H2 | adopt / revise / alternative / reject | reviewed/validated | sets FINAL’s outcome; reject cannot be adopted |

A blocker is a **request**, not a self-declared status:
`bsim block <run> --reason ...` appends a human-decision feedback row. A human
records `bsim decide --type block_disposition --option block|resume|supersede`.
While blocked, `advance` and other decisions fail; `supersede` is terminal.

A rerun is material: `bsim rerun <run> --reason ...` at
`simulated|reviewed|validated` archives the evidence under `history/iter-<old>/`,
increments the iteration, and returns to `basis` for a new authorization. A
changed question/context is a new run, not a rerun.

## Bounded public research

Research is opt-in, fetch-only, and exact-URL. At H0 the Lead prepares a plan
file outside the case (https URLs, purpose, limits, output handling) and writes
it with `bsim research plan <run> --file <file>`; the H0 card shows it.
`research/plan.json` itself is human-owned, so an agent write to that path is
fenced. A human approves with `bsim research approve <run> --plan <id>`
(`research_approve`), which records the `DEC-*` and marks the plan approved. The
host guard then allows `web_fetch` only for an exact approved URL before
`reviewed`; `web_search` is denied; a restricted/secret run denies all web.

`bsim research record` runs before simulation and adds a `SRC-*` with
`readiness:reference_only`, hash, license, freshness, quality, and a `## Sources`
row. At `reviewed`, `bsim research accept --source SRC-n --reviewer DEC-n` makes
it `evidence_ready`; only then can a settled D-ID cite it. A plan is frozen at
H1; after a rerun, write a new plan. A redirect within public hosts is a residual
risk, not a product promise.

## See also

- Gate matrix and status: [run-state](../architecture/run-state.md)
- The phase I/O contract: [PHASES](../../packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md) (pack `scaffold/`)
- The run manual: [AGENTS](../../packages/bizsim-pack/scaffold/AGENTS.md) (pack `scaffold/`)
- Acceptance faces: [evaluation](../engineering/evaluation.md)
