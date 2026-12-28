# Run state and `bsim`

> Read when: you are changing phases, gates, or `bsim` state.

`<workspace>/runs/case-<slug>/state.json` is the only mutable product state.
Only `bsim` writes it. `CURRENT.md` is derived; `decisions/DECISIONS.md` is
append-only. The workspace is the user's project; the run bundle is the bound
session's effective working directory.

## Phases

```text
intake -> framed -> basis -> simulated -> reviewed -> closed
                        \-> candidates -> validated -> reviewed/closed
```

| Phase | Meaning | Human? |
|---|---|---|
| `intake` | BP copied, digest, run initialized | no |
| `framed` | H0 confirmed question/type/scope | H0 |
| `basis` | B-* ledger and gaps | no |
| `simulated` | analysis + red team + panel + PEV-A | no |
| `reviewed` | H1 reviewed the assessment; FINAL may be written from here | H1 (and H2 for a `quick_review`) |
| `candidates` | optional candidate plans | no |
| `validated` | PEV-C complete; H2 disposition for a candidate run | H2 for a candidate run |
| `closed` | FINAL written and accepted; publish pending or done | no (terminal) |

H2 is the `candidate_disposition` row: record it at the review route
(`validated` for a candidate run, `reviewed` for a `quick_review`). FINAL may
exist from `reviewed` onward once that row exists; `closed` is terminal and adds
no checkpoint.

## Human control (v3+)

- H0: fill `frame/GOAL.md` and record `frame_run confirm` at `intake`; the
  `frame` gate guards `framed`.
- Basis: record `basis_authorize approve --digest <bsim digest>`; the
  `authorize` gate guards `simulated` and compares the digest.
- H1: record `review_route finalize|candidates|stop` at `reviewed`; the `review`
  gate and the target check guard `candidates`/`closed`; `stop` stays reviewed;
  `candidates` is `decision_review`-only.
- H2: `candidate_disposition`.
A legacy run (no `run_schema_version` or below v3) skips these gates.

## Evidence currency and PEV selection (v4+)

ASSESSMENT and the active candidate `PLAN.md` carry `source_iteration` and
`source_basis_digest`; PEV-A PLAN/VALIDATE carry the same; PEV-C carries
`source_iteration` and `plan_digest`. A mismatch fails the assessment/PEV gate.
The PEV gate checks `pev/a` plus every member in the confirmed comparison set
when `comparison_round >= 1` (leaving `active_candidate` null for multi-member
sets); only legacy single-candidate runs check `candidates/<state.active_candidate>/pev/c`
alone. A non-active lane is superseded and cannot block or satisfy. At
`candidates`, no confirmed candidate selection fails. `candidate_selection` is
`select|build_alternatives|revise`; `candidate_disposition` is
`adopt|revise|alternative|reject`; `select` needs a candidate directory, and a
`decision_review` disposition applies to the active candidate (a non-candidate
run records `none`).

For v5+, the D-ID register requires status, reviewer, and ready evidence;
accepted/revised rows support settled conclusions. FINAL carries an
`outcome_kind` matching the disposition and a source-map table
(`claim|basis|judgment|decision|evidence`); key judgments and the source map
cite only settled D-IDs.

For v6+, Derived Metrics name a registered `formula_ref` and a matching
`scenarios/model.json` entry; `bsim calc` writes the computed outputs. The
scenario gate recomputes from `B-*` values and compares the JSON/Markdown output
and unit. The calculator never writes `state.json`.

For v7+, a `decision_review` candidate names `plan_level`
(`sketch|draft|candidate`), has the sections/rows for that level, and passes
`--gate plan` before `validated`; PEV-C `VALIDATE.md` names `PLAN.md`. A
`quick_review`/`stress_test` reports `plan` as not-applicable.

Public research is opt-in: `research/plan.json` lists exact https URLs; a
`research_approve approve` row at `intake`/`framed`/`basis` is human; the host guard
allows only those URLs before `reviewed`, denies `web_search`, and fails closed
without an approved plan. `research record` is pre-simulation and adds a
reference-only `SRC-*`; `research accept` at `reviewed` with a `DEC-*` makes it
evidence-ready. The plan/results schemas are independent of the run schema.

## Phase and status

`bsim` writes status mechanically; an agent never sets it:

| Event | Status written |
|---|---|
| `init` | `draft_by_agent` |
| `advance --to reviewed` | `human_review_needed` |
| `decide` | `human_review_needed` |
| `advance --to closed` | `closed_unpublished` |
| any other `advance` | `draft_by_agent` |
| `publish` | `accepted_working_view` |

`blocked` and `superseded` are reached only through `block_disposition` by a
human: `bsim block` records a request without changing status; `block` sets
`blocked`, `resume` clears it, and `supersede` is terminal. While blocked,
`advance` and every other decision type fail; only `block_disposition` is
accepted. An agent never self-declares either status.

A `closed` run rejects every new decision: `publish` is the terminal status
write for the decision ledger. A closed run is `closed_unpublished` until
`publish` observes the FINAL present record; `accepted_working_view` means
published, not merely closed. H2 is recorded only at `reviewed` or `validated`;
a row written at `intake`, `framed`, `basis`, `simulated`, or `candidates` does
not satisfy the final gate.

## The case compass

`CURRENT.md` is the derived compass and cover. It carries the question from
`RUN.md` `## Decision question`, the phase, the delivery language, the run
posture (`family=…, evidence=…, output=…`, or `none`), a plain-language status
label, the next action, one entry skill or `none`, the next gate, and the FINAL
path.
`bsim` writes it on init/status/advance/decide/publish; a rewrite from the same
state and files is byte-identical. Machine-only fields (`revision`,
`basis_digest`, `session_id`, `updated_at`) stay in `state.json`.

A v11 run declares `## Run posture` in `frame/GOAL.md`: `family`, `evidence` and
`output`, each with a `source` (`declared|derived|default`); a `derived` row
needs a note. The frame gate checks the shape, not the judgment. v10 and earlier
runs skip the rule; no backfill.

The entry skill is resolved from phase, status, the latest `review_route`,
`active_candidate`, and `candidate_disposition`: `simulated` selects `simulate`
and hands off to `synthesize`; `reviewed` branches on the route and the H2 row;
`validated` selects `deliver`; `closed` selects `deliver` until publish; blocked
and superseded select none. The manual is a router; `reference/PHASES.md` owns
the table.

## State schema

```json
{
  "run_id": "string",
  "run_type": "quick_review | stress_test | decision_review",
  "language": "zh | en (absent = zh)",
  "run_schema_version": "7..14 (current: 14)",
  "simulation": "{ method, method_version } (absent on v7..v11 -> what-if v1)",
  "basis_digest_version": "1 | 2 (absent = 1)",
  "created_with": "dsh-bizsim-pack@0.1.0",
  "agent_pack": { "name": "dsh-bizsim-pack", "version": "0.1.0", "digest": "64-hex", "behaviorDigest": "64-hex", "assetsDigest": "64-hex" },
  "pack_accept": "null | { digest, behavior_digest, assets_digest, version, schema, at, previous_digest, previous_version }",
  "migrated_from": "null | { run_id, schema, digest, session_id, at }",
  "phase": "intake",
  "status": "draft_by_agent | human_review_needed | closed_unpublished | accepted_working_view | blocked | superseded",
  "iteration": 0,
  "bp_sha256": "64-hex",
  "basis_digest": "64-hex | null",
  "active_decision": "string | null",
  "active_candidate": "string | null",
  "comparison_round": "integer >= 0 (optional; 0 or absent = no round yet; set on multi-candidate selection)",
  "session_id": "session-… | null",
  "created_at": "ISO-8601",
  "updated_at": "ISO-8601",
  "revision": 0
}
```

## Commands

The complete verb-to-module index lives in
[scripts/bsim/README.md](../../packages/bizsim-pack/scripts/bsim/README.md)
(`pnpm bsim --help` prints usage for every verb). Key state-transition and gate
invocations:

```sh
bsim init --workspace <dir> [--slug <s>] --bp <path> --type <type> [--method <id>] [--language <zh|en>] [--question <text>]
bsim check <runDir> --gate <structure|pack|record|frame|basis|sources|authorize|assessment|brief|scenario|panel|pev|plan|final|review|trace|all|full>   # required
bsim advance <runDir> --to <phase>
bsim decide <runDir> --type <frame_run|basis_authorize|review_route|candidate_selection|candidate_disposition|block_disposition> --option <...> [--owner human|operator] [--candidate <id>] [--candidates <id,id,id>] [--digest <64-hex>] [--authorize-candidates] [--note <text>]
bsim publish <runDir>
```

`list` and `index` resolve a workspace from `--workspace`, then
`BSIM_WORKSPACE`, then the selected setup record (when `DSH_HOME` or
`BSIM_HOME` is set), then the nearest ancestor whose `runs/` qualifies, and fail
with the next commands when none resolves. `start` uses the same order to set
`BSIM_WORKSPACE` when available and still launches `dsh` when none resolves;
`doctor` checks `--workspace` → `BSIM_WORKSPACE` → `setup.json` without an
ancestor walk and warns when no workspace is configured. `init` requires
`--workspace`, and `setup` records an existing project.
`BSIM_CASES`, the setup/data-root `--data`, and `casesRoot` were removed in
0.3.0; a legacy run enters a workspace only through `bsim adopt` (copy by
default, `--move` explicit).

`--gate` is required. `all` and `full` evaluate every gate (a maximal audit), not
the phase set; a `quick_review` therefore reports `panel` as not met by design
(`pev` and `plan` report not-applicable, while `trace` enforces the
`quick_review` `analyst` + `critic` child set once linked). `check` never writes `state.json` or `CURRENT.md`; a failing `check`
appends one FAIL row to `logs/checks.md` under `check:<gate>` while holding the run lock (a pass stays lock-free and appends
nothing). `logs/checks.md` is append-only and is written by `init`, `advance`, `rerun`,
`archive`/`restore`, `accept-pack`, `migrate-case`,
`publish`, and a failing `check`. `advance` validates the transition and rewrites
`state.json` atomically + `CURRENT.md`. `decide` appends a decision row with its
owner. `publish` verifies FINAL + the session log's `deliverables/presented`
record, then marks `accepted_working_view`; a failure leaves status unchanged and
appends a FAIL row.

## Advance gates

`bsim advance` evaluates the gate set for the target phase; a failure leaves
`state.json` unchanged and names the failed gates.

| Target | `quick_review` | `stress_test` / `decision_review` |
|---|---|---|
| `framed` | `frame` | `frame` |
| `simulated` | `basis` + `sources` + `authorize` | `basis` + `sources` + `authorize` |
| `reviewed` | `authorize` + `structure` + `brief` + `assessment` + `scenario` | `authorize` + `structure` + `brief` + `assessment` + `scenario` + `panel` + `pev` |
| `candidates` | `review` | `review` |
| `validated` | `structure` + `pev` + `plan` | `structure` + `pev` + `plan` |
| `closed` | `authorize` + `structure` + `brief` + `record` + `final` + `review` | `authorize` + `structure` + `brief` + `record` + `final` + `review` + `panel` + `pev` |

A `quick_review` has no PEV lane, so its `pev` gate reports not-applicable rather
than failing; `--gate all` still lists it, because `all` is the maximal audit.

A v3+ run also needs the H0 `frame_run confirm`, the `basis_authorize approve`
with the current digest, and the H1 `review_route`; a legacy run skips the new
gates. `candidates` is `decision_review`-only; `review_route: stop` stays at
`reviewed`.

For v8+, `init` creates L0, the intake `frame/GOAL.md`, the run-wide ledgers, and
the scaffolds; a later-phase real artifact is written by the phase skill, not at
init. `structure` requires the current phase's set (with `quick_review` /
long-run exceptions) and keeps its state/record/freeze/FINAL checks. A v7 run
keeps the old 19-file list; there is no migration.

For v9+, the same on-demand init applies; `RUN_SCHEMA_VERSION` is now `14` (v11 adds `## Run posture` in `frame/GOAL.md`, v12 adds `simulation: { method, method_version }` while reading v7..v11 omissions as `what-if` v1 without migration, v13 enforces four-way brief cross-check links such as `gaps[].basis_ref` and `change[].metric_id`, and v14 adds anti-anchoring, human ask-receipt, and present-work guards). A v9
to v14 case authors `assessment/DECISION.json`; `structure` requires it at `simulated`+ (the
same set as ASSESSMENT), and the `brief` gate checks it at `reviewed`/`closed`.
`bsim brief <run> [--write]` renders the marked `## Decision brief` region and
records its digest; the v9+ FINAL replaces `## One-minute summary` with that
region, while v8 keeps the twelve sections. A run with schema < 9 is
brief-legacy: the gate reports `legacy` and `--write` refuses it. v10 adds the
agent-pack identity and the `closed_unpublished` status; the brief contract is
unchanged. No migration.

## Run record, list, and legacy

`RUN_RECORD.md` is the write-once identity page written by `init` (`run_id`,
`run_schema_version`, `created_with`,
`agent_pack_name/version/digest/behavior_digest/assets_digest`,
`created_at`, `run_type`, `bp_sha256`);
`bsim` never rewrites it, and the structure gate fails a record that disagrees
with `state.json`. `bsim list` reports every case in the resolved workspace
without choosing a latest; the human table and `INDEX.md` label the directory
`case` and keep `run_id` in `--json`. `bsim index` regenerates
`<workspace>/runs/INDEX.md` as derived data. Neither writes state. A legacy run
copied in with `bsim adopt` is listed like any other; the old case root is not
a discovery source.
A list row's question is `RUN.md` `## Decision question`; a fresh case shows
`(H0 pending)` until H0 writes it. `CURRENT.md` is the compass for the same
question and next action.

A run without `run_schema_version` is **legacy**. Runs on `v7..v10` are
retired below `SUPPORTED_SCHEMA_MIN = 11` (read-only `incompatible` in Cockpit;
mutators and compatibility gates fail closed). The pack gate supports `v11..v14`; a same-schema
digest difference is refused until `bsim accept-pack <case>` records the current
identity in `state.pack_accept`, and an unsupported schema stays fail-closed.
`bsim migrate-case <old> <new>` copies a case forward; the old directory is
never rewritten. A gate declares the minimum version it needs; a gate above the
run’s version is reported as `legacy: skipped <gate> (requires vN)` and is never
PASS. `advance` uses only the applicable gates. A renamed directory is warned by
`bsim status`; `run_id` stays the init slug.

## Invariants

- FINAL may exist from `reviewed` onward and requires a `candidate_disposition` row; it is published only after `present`.
- BP digest is frozen at `framed`.
- Basis digest is frozen before `simulated`.
- No phase skips; no `reviewed -> validated`.
- `bsim publish` requires `deliverables/FINAL.md` and present evidence naming
  it: a `deliverables/presented` record in a readable session log, or a matching
  receipt when no log is reachable; a receipt that does not reconcile fails
  closed. Only publish writes `accepted_working_view`.
- A run records the agent pack; `status` names a same-schema drift and the
  write asks for `bsim accept-pack` or `bsim migrate-case`. The behavior digest
  covers code/skills/presets, not the pack's run scaffold assets (`scaffold/`;
  later rename) or run data.
- Every decision row names its owner: `user` for a human checkpoint, `operator`
  for a prepared operator answer. Operator-supplied is not a human review.
- H2 (`candidate_disposition`) is recorded at `reviewed` or `validated`; a
  closed run rejects new decisions.
- Agent never hand-edits `state.json`.
- `advance -> simulated` computes `basis_digest` from `basis/BASIS.md` + `basis/basis.json` (+ `basis/sources.json` when present); later material changes require a rerun.
- New runs write `basis_digest_version: 2`; v2 locates the `readiness` column by the `## Sources` header and canonicalizes that cell, so a readiness-only promotion does not move the digest. A state without the field is version 1 and keeps the legacy positional digest, so historical authorized digests do not change.
- Trace artifacts (`FEEDBACK.md`, `logs/checks.md`, `TRACE.md`) and their owners: [traces-and-feedback](traces-and-feedback.md).

## See also

- The normative protocol: [run/protocol spec](../../openspec/specs/run/protocol/spec.md)
- Case lifecycle and evidence contracts: [run/lifecycle](../../openspec/specs/run/lifecycle/spec.md), [run/evidence](../../openspec/specs/run/evidence/spec.md)
- The CLI verb map: [scripts/bsim/README](../../packages/bizsim-pack/scripts/bsim/README.md)
- The run-facing contract: [PHASES](../../packages/bizsim-pack/scaffold/templates/run/reference/PHASES.md) (pack `scaffold/`)
- The run manual: [AGENTS](../../packages/bizsim-pack/scaffold/AGENTS.md) (pack `scaffold/`)
