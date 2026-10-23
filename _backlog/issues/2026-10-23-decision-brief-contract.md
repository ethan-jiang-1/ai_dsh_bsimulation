# Issue: Decision brief contract — one machine source, rendered

> 立卡: 2026-10-23 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

This is the **artifact contract** card of the cockpit v2 program (C1). It owns
the brief's machine source, the required-depth matrix, readiness, the gate, and
the Lead's skills. The user-facing shape is the
[decision experience](2026-10-23-decision-experience.md) card; the surfaces are
the [projection/UI](2026-10-23-cockpit-projection-ui.md) card.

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

## 2. The machine source

`assessment/DECISION.json` is the only authored brief. `bsim brief <run>
--write` renders a managed `## Decision brief` region into `ASSESSMENT.md` and,
for v9+, into `FINAL.md`; the projection and the gates read the JSON, never
Markdown tables.

- Schema `decision-brief/1`. Top-level: `call`, `criteria`, `crux`, `change`,
  `against`, `gaps`, `instrument`, `ask`, `provenance`.
- `call`: `recommendation` (`go | conditional_go | no_go |
  insufficient_evidence`), `confidence` (`low | medium | high`),
  `confidence_reason`, `owner`, `clock`, `reversibility`, `review_date`,
  `trigger` (for a `no_go` with a reopen condition).
- `criteria`: the `DP-*` / risk posture used, and the opposite-preference branch.
- `crux[]`: `id`, `claim`, `why`, `status` (`verified | not_verified |
  rejected`), `refs[]`, `formula_ref`, `inputs[]`, `falsifier`, `owner`,
  `route`.
- `change[]`: `variable`, `current`, `unit`, `period`, `threshold`, `effect`,
  `effect_kind` (`delta | ending_cash | ratio | …`), `rank`, `source` or
  `not_computed` + `reason`.
- `against`: `dissent[]` (lens, claim, what would resolve) and `red_team[]`
  (failure mode, kill criterion).
- `gaps[]`: `gap`, `critical`, `impact`, `owner`, `route`, `route_kind`
  (`evidence | decision`), `due`.
- `instrument`: inputs, analysis run, panel nature, validation, decisions
  recorded, what was not done.
- `ask.options[]`: user-facing label, consequence, and the protocol option it
  maps to.
- `provenance`: `as_of` (ISO instant), `decisions_recorded[]`,
  `source_iteration`, `source_basis_digest`, `brief_digest`.

The decision outcome is **not** duplicated in the JSON: the renderer reads the
latest `candidate_disposition` and its note from `decisions/DECISIONS.md`
(`bsim decide --note` already exists).

Renderer rules:

- Deterministic; no model call. Validate first; refuse to write on an invalid
  brief.
- Replace only the marked region; the rest of each document is byte-identical.
  The region carries the JSON digest; the gate recomputes it.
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
- No `decision/brief.json`, no second terminal deliverable, no fenced JSON
  duplication between ASSESSMENT and FINAL.

Why not Markdown tables: a regex parser is a second machine view without a
schema; a malformed pipe becomes a silently absent field the UI renders as a
gap. Why not a fenced block in both docs: the same block would be authored twice
and the projection would still parse Markdown.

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
- `legacy`: no `DECISION.json` (v8 and earlier for the brief; v8 is still a current on-demand run). Never show a readiness word.

Placeholder rules the gate enforces: `TBD`/`TODO`/`...`/`<...>`; a body that is
only `Cited <ID>.`; a body repeated from another row; a cell equal to its column
name; a `not_verified` crux with no owner or route; a `not_computed` row with no
reason; for v9+, every required FINAL section has a non-empty body. The gate
checks this shape only; substance stays with the validator, PEV, and the human.

`confidence_reason` must name a dependency (`B-*`/`D-*`/`SRC-*`) or say
`not_verified` with an owner. That is a structural check, not prose grading.

## 4. C0 findings that become requirements

C0 ([prototype and transcripts](../research/reviews/2026-10-23-cockpit-c0-brief-prototype.md))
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
from arrays; `not_declared` criteria are legacy-only.

## 5. The Lead's contract

The gate is a floor, not the teacher. C1 must also edit:

- `presets/lead/skills/synthesize/SKILL.md`: write `DECISION.json`, run
  `bsim brief --write`, and only then record/ask H1.
- `presets/lead/skills/deliver/SKILL.md`: after H2, re-render the brief, write
  FINAL (which embeds it), gate, present, publish.
- `presets/lead/agent.cordis.yml` (persona): H1 and H2 are one card for a run
  without candidates; the decision card is untimed; no `(Recommended)` tag on the
  decision options.
- `workspace/templates/run/reference/OPERATIONS.md` (A1 moved run-wide HITL
  detail out of the 54-line router) and the `synthesize`/`deliver` skills: what
  the H1/H2 card must contain; the decision note. Do not grow the router.
- `src/lib/gates/structure.mjs` / `src/lib/state.mjs`: v9 and the phase-aware
  required set. A2 (v8) landed the on-demand `structure` gate; C1 must add
  `assessment/DECISION.json` to the `simulated`/`closed` required set and keep
  the v8 gate for v8 runs. The brief gate and projection read the JSON, not a
  Markdown table.
- The ledger template header: the last column is `note`, not `evidence_ref`.

## 验收标准

- The four hollow fixtures from §1 fail with a named field; `runs/sample-1`'s
  FINAL shape passes after the brief is added.
- A FINAL/ASSESSMENT with only `Cited B-001.`/placeholder cells is `not_ready`
  and fails the decision-readiness check.
- A brief with recommendation/confidence/conditions/crux/falsifier/dissent/ask
  passes; a missing field names the field.
- Every crux resolves to a D-ID/source or carries `not_verified` + owner/route;
  every computed number has a formula ref and inputs.
- A quick review can be `ready_with_gaps`; a decision review cannot claim `ready`
  without its process evidence; a legacy run is `legacy`.
- The cold-read test from C0 passes: a fresh reader answers the six questions
  from the brief alone, and names one top item from `change`.
- The renderer is deterministic; the managed region digest matches; outside the
  region the documents are byte-identical; no second terminal deliverable.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: `2026-10-23-decision-brief-minimum`
- why_this_many: the brief source, the gates, the skills, and the fixtures are
  one contract; splitting them would let a gate land without a producer.
- not_split_because: the renderer, gate, and projection must share one schema;
  the UI is a view and stays in C2.
- landing_order: 1 (before C2)

## 落地关联

- change: none yet (planned: `2026-10-23-decision-brief-minimum`)
