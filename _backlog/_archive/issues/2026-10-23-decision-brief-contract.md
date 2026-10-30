# Issue: Decision brief contract — one machine source, rendered

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

This is the **artifact contract** card of the cockpit v2 program (C1). It owns
the brief's machine source, the required-depth matrix, readiness, the gate, and
the Lead's skills. The user-facing shape is the
[decision experience](2026-10-23-decision-experience.md) card; the surfaces are
the [projection/UI](2026-10-23-cockpit-projection-ui.md) card.

The change is **L2**: human approval of this scope and of the one-change map is
required before `pnpm openspec:new`, and is recorded in the proposal's
`## Approval`.

## 1. Problem

A hollow artifact passes. Probed on a `/tmp` copy of `runs/sample-3` on
2026-10-23:

| Probe | Result |
|---|---|
| `--gate assessment` on a 2-section ASSESSMENT | PASS |
| `--gate panel` with `cfo risk` / `cfo kill` placeholder verdicts | PASS |
| `--gate scenario` with `sensitivity: none` on every row | PASS |
| `--gate final` on `Cited B-001.` in all nine body sections | PASS |

The gates check headings and a few regulatory fields, not judgment. The
projection then faithfully mirrors the hollow artifact. The fix is not a
prettier page; it is an artifact contract with a machine source and a gate that
can tell a filled brief from a filled-looking one.

Expected: a v9 run with a complete `DECISION.json` renders a brief that a fresh
reader can answer the six decision questions from, and a hollow or placeholder
brief fails with the missing field named. Readiness is one derived state, shared
by the gate and the projection; no run is graded on prose style.

## 2. The machine source

`assessment/DECISION.json` is the only authored brief. `bsim brief <run>
--write` renders a managed `## Decision brief` region into `ASSESSMENT.md` and,
for v9+, into `FINAL.md` when it exists; the projection and the gates read the
JSON, never Markdown tables.

- Schema `decision-brief/1`. Top-level: `call`, `criteria`, `crux`, `change`,
  `against`, `gaps`, `instrument`, `ask`, `provenance`.

  The C0 field paths are relative to these blocks: `panel.confidence`,
  `panel.scale`, and `validation.conditions[]` are members of `instrument`
  (`instrument.panel`, `instrument.validation`), not new top-level blocks.
  `readiness` is derived, never authored. The change's delta spec fixes exact
  key spelling and types; this card fixes the blocks and the fields C0 proved
  are required.
- `call`: `recommendation` (`go | conditional_go | no_go |
  insufficient_evidence`), `confidence` (`low | medium | high`),
  `confidence_reason`, `owner`, `clock`, `reversibility`, `review_date`,
  `trigger` (for a `no_go` with a reopen condition).
- `criteria`: `used[]` (the `DP-*` / `FC-*` / risk posture actually used),
  `risk_posture`, and `opposite_branch` (the call under the opposite preference,
  or `not_declared` where §3 allows).
- `crux[]`: `id`, `claim`, `why`, `status` (`verified | not_verified |
  rejected`), `refs[]`, `formula_ref`, `inputs[]`, `falsifier`, `owner`,
  `route`.
- `change[]`: `variable`, `current`, `unit`, `period`, `threshold`, `effect`,
  `effect_kind` (`delta | ending_cash` plus the closed enum members the delta
  spec fixes — no open ellipsis), `rank`, `source` or `not_computed` + `reason`.
- `against`: `dissent[]` (lens, claim, what would resolve) and `red_team[]`
  (failure mode, kill criterion).
- `gaps[]`: `gap`, `critical`, `impact`, `owner`, `route`, `route_kind`
  (`evidence | decision`), `due`.
- `instrument`: `inputs`, `analysis`, `panel` (`nature`, `personas[]`,
  `confidence`, `scale`), `validation` (`assessment`, `candidate`, and
  `conditions[]` with id, severity, status, text, amount, period, binds),
  `decisions`, `not_done`.
- `ask`: `question`, `options[]` (user-facing label, consequence, and the
  protocol option it maps to), and `recommended` (the option the Lead's call
  points to; the UI does not render a `(Recommended)` tag).
- `provenance`: `as_of` (ISO instant), `decisions_recorded[]`,
  `source_iteration`, `source_basis_digest`, and `brief_digest` (derived by the
  renderer over the JSON with `brief_digest` omitted plus the recorded decision
  row — never authored, so it cannot be circular).

The decision outcome is **not** duplicated in the JSON: the renderer reads the
latest `candidate_disposition` and its note from `decisions/DECISIONS.md`
(`bsim decide --note` already exists).

Renderer rules:

- Deterministic; no model call. Validate first; refuse to write on an invalid
  brief.
- Replace only the marked `## Decision brief` region; the rest of each document
  is byte-identical. The region carries a digest of the inputs actually rendered
  — the brief JSON **and** the latest `candidate_disposition` row — so a missed
  re-render after H2 fails the gate instead of leaving a stale call line. A
  document without the marker is refused, not silently appended to: the v9 FINAL
  template carries the region, `synthesize` writes it into ASSESSMENT, and
  `deliver` writes FINAL from the v9 template **before** re-rendering, so the
  region exists when `--write` runs.
- Derive counts (`3 critical gaps`, not hand-written), `as_of`, and
  `decisions_recorded[]`; translate codes to user language in the hero.
- Print computed numbers as `formula = result` with units.
- `run_schema_version` 9 for new runs. For v9+, `## Decision brief` replaces
  `## One-minute summary` in FINAL; v8 and earlier keep the old section list and
  are `legacy` in the brief projection.

  > Schema note (2026-10-23): **v8 is already taken** by the landed on-demand
  > artifact boundary (`2026-10-23-on-demand-artifacts`). This change uses
  > **v9** for the decision brief; a v8 run is current but has no
  > `DECISION.json`, so it is `legacy` for the brief.
- `legacy` is a **schema** fact, not a file-presence fact: a run with
  `run_schema_version < 9` (or no version) is brief-legacy, and `--write`
  refuses it (no migration). A v9 run whose `DECISION.json` is not written yet
  is current but `not_ready` with `missing: ["brief"]`; it is never labelled
  `legacy`.
- No `decision/brief.json`, no second terminal deliverable, no fenced JSON
  duplication between ASSESSMENT and FINAL.
- No second writer, no second HITL path, no prose-quality grading, no trust
  score; the surfaces are C2, not this change.

## 3. Required depth by run type

The same brief is always present — the five content blocks plus criteria, gaps,
instrument, and provenance — and the run type decides how deep each part must
be. It is not a different document per type.

| Block / field | `quick_review` | `stress_test` | `decision_review` |
|---|---|---|---|
| `call`: recommendation, confidence, confidence_reason, owner | required | required | required |
| `call`: clock, reversibility | may be `not_declared` | required | required |
| `call`: conditions / reopen trigger | optional | required if `conditional_go` / `no_go` | required |
| `criteria`: `DP-*`/risk used, and the opposite-preference branch | required (`not_declared` allowed) | required | required |
| `crux` | ≥1; `not_verified` needs owner+route | ≥1; at least one has a falsifier | ≥1; every crux has refs or owner+route |
| `change` | ≥1 row; `not_computed` + reason allowed | ≥1 with a threshold or a named verification step | ≥1 with a computed threshold/formula or an owned route |
| `against` | one known unknown; panel N/A | ≥1 dissent or red-team kill criterion | per-lens dissent + red-team kill criteria |
| `gaps` with owner+route | required when a decision-critical gap exists | required | required |
| `instrument` | required | required | required |
| `ask` | required | required | required, plus candidate comparison when alternatives exist |
| recorded decision + rationale | required after H2 | required after H2 | required after H2 |
| review date | optional | optional | required |

Readiness is derived, never authored:

```text
completeness  complete | missing:<fields>
evidence      supported | gaps:<ids> | not_verified:<ids>
judgments     settled | draft
readiness     not_ready | ready_with_gaps | ready | legacy
```

- `not_ready`: a required-for-type field is missing, or a `ready` claim has an
  unowned decision-critical gap.
- `ready_with_gaps`: required fields present; at least one owned `not_verified`
  crux, decision-critical gap, or unresolved dissent. For a `decision_review`
  with a plain `go`, every decision-critical gap needs an owner+route.
- `ready`: all required depth, no unowned critical gap, dissent resolved or
  explicitly owned, and the process evidence required by the run type actually
  ran.
- `legacy`: `run_schema_version < 9` or absent (v8 is still a current on-demand
  run). Never show a readiness word. A v9 run whose `DECISION.json` is not yet
  written is `not_ready` with `missing: ["brief"]`, not `legacy`.

Placeholder rules the gate enforces: `TBD`/`TODO`/`...`/`<...>`; a body that is
only `Cited <ID>.`; a body repeated from another row; a cell equal to its column
name; a `not_verified` crux with no owner or route; a `not_computed` row with no
reason; for v9+, every required FINAL section has a non-empty body. The gate
checks this shape only; substance stays with the validator, PEV, and the human.

`confidence_reason` must name a dependency (`B-*`/`D-*`/`SRC-*`) or say
`not_verified` with an owner. That is a structural check, not prose grading.

## 4. C0 findings that become requirements

C0 ([prototype and transcripts](../research/2026-10-23-cockpit-c0-brief-prototype/2026-10-23-cockpit-c0-brief-prototype.md))
hand-wrote the brief from `runs/sample-1` and cold-read it with two independent
readers: both scored 6/6 and both chose C2, the recorded decision. The failures
were precision, and each one is a field:

| C0 finding | Requirement |
|---|---|
| "3 critical gaps" vs 6 rows | `gaps[].critical`; the renderer derives the count |
| `H2` pre-decision vs H0/H1/H2 supplied | `provenance.decisions_recorded[]`, `as_of` as an ISO instant |
| panel 4/3/4 with no scale | `panel.confidence` + `panel.scale` |
| €13.3k cap with no period | `change[].unit`, `change[].period` |
| €106k vs €53k floors unreconciled | `validation.conditions[]` with amount, period, and what it binds |
| 279 break-even asserted, not derived | `crux[].formula_ref`, `crux[].inputs[]` |
| −€5,736 ambiguous | `change[].effect_kind` (`ending_cash`, not `delta`) |
| PEV-C MAJOR undisclosed | `validation.conditions[]` with id, severity, status |
| B-018 evidence route circular | `gaps[].route_kind`: an evidence route cannot be the candidate decision |
| "defer" vs the enum | `call.recommendation` + `call.trigger` (no_go with a reopen trigger) |
| codes in the hero | a copy rule: the hero translates; the audit links |

Rules: every number has a unit and a period; every computed number has a formula
and inputs; a conditional gate pass names its conditions; counts are derived
from arrays; `not_declared` criteria are allowed only where §3 allows them
(`quick_review`) and the copy must say so — a `stress_test`/`decision_review`
without declared criteria is `not_ready`, not "not declared".

## 5. The Lead's contract

The gate is a floor, not the teacher. C1 must also edit:

- `presets/lead/skills/synthesize/SKILL.md`: write ASSESSMENT, write
  `DECISION.json`, run `bsim brief --write`, and gate **before**
  `bsim advance --to reviewed`; only then record/ask H1. The v9 `structure` gate
  at that advance requires the brief.
- `presets/lead/skills/deliver/SKILL.md`: after H2, write FINAL from the v9
  template, re-render the brief into it, gate, present, publish.
- `presets/lead/agent.cordis.yml` (persona): H1 and H2 are one card for a run
  without candidates; the decision card is untimed; no `(Recommended)` tag on the
  decision options.
- `workspace/templates/run/reference/OPERATIONS.md` (A1 moved run-wide HITL
  detail out of the 54-line router) and the `synthesize`/`deliver` skills: what
  the H1/H2 card must contain; the decision note. Do not grow the router.
- `src/lib/gates/structure.mjs` / `src/lib/state.mjs`: v9 and the phase-aware
  required set. A2 (v8) landed the on-demand `structure` gate; C1 must add
  `assessment/DECISION.json` to the same phase set that already requires
  ASSESSMENT (`simulated`+), and keep the v8 gate for v8 runs. `state.mjs` bumps
  `RUN_SCHEMA_VERSION` to 9; v7/v8 are not migrated.
- `src/lib/gates/final.mjs`: a v9 FINAL requires `## Decision brief` and drops
  `## One-minute summary`; v8 and earlier keep the current 12-section list.
- `src/lib/check.mjs`: register the `brief` gate with a minimum schema of 9 so
  `bsim check <run> --gate brief` and `--gate all` work; the gate and the
  projection call one readiness function.
- One shared brief module (the change fixes its path, e.g. `src/lib/brief.mjs`)
  owns parse, validate, digest, readiness, and render; the gate, CLI, and
  projection import it. No second parser and no client-side re-derivation.
- `packages/bizsim-pack/scripts/bsim/commands/brief.mjs` and `cli.mjs`: the
  `brief <run> [--write]` command.
- `workspace/templates/run/deliverables/FINAL.template.md`: the v9 managed
  region; `synthesize` adds the same region to the ASSESSMENT shape (there is no
  v8 ASSESSMENT template — the skill owns that shape).
- The ledger template header is a doc fix only: `bsim decide --note` already
  writes the eighth cell and `decisions.mjs` already reads it as `note`; rename
  the template header from `evidence_ref` to `note`. No parser or spec delta.
- Tests: a committed negative corpus reproducing the four §1 probes, a positive
  v9 fixture, and the renderer/gate tests. The fixture is the deliverable — a
  gate without it ships another heading check.

## 未决问题

- Human approval of the L2 scope and the one-change map (method requirement;
  record it in the proposal's `## Approval`). Everything else is settled: the
  fixture boundary, the gate id, the phase set, and the legacy switch. The card
  is `已完备` in content; `毕业门` stays `未过` until the change exists, because
  the card gate requires a graduated card to name an existing change.

## 下一步

Open `2026-10-23-decision-brief-minimum` with
`pnpm openspec:new 2026-10-23-decision-brief-minimum --issue 2026-10-23-decision-brief-contract --count 1`,
flip `毕业门: 已过` in that creation commit, fill `## Capabilities` with
`decision-brief` as primary and `run-protocol` / `assessment` as adjacent,
implement task by task, archive, then record `## 落地关联` and close this card.

## 方案与取舍

| Option | Verdict | Why |
|---|---|---|
| Markdown tables as the machine source | rejected | a regex parser is a second machine view without a schema; a malformed pipe becomes a silently absent field the UI renders as a gap |
| One fenced JSON block authored inside both ASSESSMENT and FINAL | rejected | the same block would be authored twice and the projection would still parse Markdown |
| One authored `DECISION.json`, rendered into a managed region | chosen | one schema, one validator, one readiness function; prose and JSON cannot drift silently |
| Reuse v8 as the brief schema | rejected | v8 is the landed on-demand boundary; a v8 run is current but has no brief. v9 is the brief boundary, and no v7/v8 migration. |

The exact JSON keys/types and the region marker are fixed by the change's delta
spec and design; this card fixes the blocks and the C0-required fields.

## 验收标准

- The committed negative corpus reproduces the four §1 probes plus a circular
  `gaps[].route`; each fails with the named field. The positive fixture is a
  **v9** run built from `runs/sample-1`'s content (new run id,
  `run_schema_version: 9`, `DECISION.json`); `runs/sample-1` itself stays the
  legacy fixture (`brief: null`, `legacy`, no readiness word) and is not
  rewritten or migrated.
- `bsim check <run> --gate brief` returns `not_ready` with a named field for
  `Cited B-001.`/placeholder cells, and passes the positive v9 fixture; the same
  readiness function drives the projection.
- A brief with recommendation/confidence/conditions/crux/falsifier/dissent/ask
  passes; a missing field names the field.
- Every crux resolves to a D-ID/source or carries `not_verified` + owner/route;
  every computed number has a formula ref and inputs.
- A quick review can be `ready_with_gaps`; a decision review cannot claim `ready`
  without its process evidence; a v8 run is `legacy`; a v9 run without
  `DECISION.json` is `not_ready`, never `legacy`.
- Cold read: dump only the rendered `## Decision brief` region to text; a fresh
  subagent with no file access answers the six experience questions and names
  one top item from `change`; ≥5/6 plus the named item is the pass, and the
  transcript is recorded.
- The renderer is deterministic; the managed region digest matches; outside the
  region the documents are byte-identical; a document without the marker is
  refused; no second terminal deliverable.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: `2026-10-23-decision-brief-minimum`
- capabilities: `decision-brief` (primary: `DECISION.json`, the FINAL brief
  section, readiness, the brief/final gates); `run-protocol` (v9 run schema and
  the phase-aware `structure` set); `assessment` (placeholder/readiness rules
  over ASSESSMENT). The proposal's `## Capabilities` marks which are MODIFIED.
- why_this_many: the brief source, the gates, the skills, and the fixtures are
  one contract; splitting them would let a gate land without a producer.
- not_split_because: the renderer, gate, and projection must share one schema;
  the UI is a view and stays in C2.
- landing_order: 1 (before C2)

## 落地关联

- change: `2026-10-23-decision-brief-minimum` (archived 2026-10-23)
- verification: `pnpm test` 318/318; `pnpm verify` 9/9; `pnpm openspec:check`
  PASS; the cold read scored 6/6 and named `starting cash`; the v9 fixture
  corpus is committed under `tests/fixtures/brief/`.
- triggers: T-004 still waits for a real BP + human reviewer; T-013 waits for
  C2. T-002 is fired and T-015 resolved; no other trigger fired.
