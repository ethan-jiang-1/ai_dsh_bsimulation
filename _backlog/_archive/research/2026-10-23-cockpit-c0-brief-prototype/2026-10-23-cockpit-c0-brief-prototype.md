---
topic: cockpit c0 decision brief prototype
intent: Hand-write the five-block decision brief from the best existing run and cold-read it, to test whether a credible brief is producible before building the contract.
---

# C0 — decision brief prototype from `runs/sample-1`

- date: 2026-10-23
- kind: **prototype**, not authority; the brief below is hand-written from a closed
  run, not rendered by `bsim`
- source: `runs/sample-1` (stress_test, closed, 231-line FINAL)
- purpose: answer the parent issue's C0 question — can our best run produce a
  brief a decider can act on? — before C1 builds the schema and gates.
- method: one writer (the reviewer); two cold readers with the brief as their
  only source, no tools, no file access; the pre-decision version is the
  stimulus; the actual recorded decision (DEC-011, C2) is withheld until after
  the read.

The brief below is the tested stimulus and is deliberately **not revised** after
the reads; the findings describe what C1 must change, and editing the stimulus
now would invalidate the transcript. It is written in the shape proposed in the
the contract card §3: the call, the
criteria it is conditional on, the crux, what would change the answer, the case
against, what we don't know, how the run was made, and the ask. It is a
pre-decision reconstruction: the run is closed, but the reader sees the brief as
it would have appeared at `reviewed`, before H2.

<!-- BEGIN BRIEF -->

# Decision brief — should Nordic Desk enter DACH in the next 12 months?

- run: `sample-1` · `stress_test` · iteration 0
- readiness: complete · 3 decision-critical gaps, all owned → `ready_with_gaps`
- as of: 2026-10-21 · pre-decision (H2 not yet recorded)

## The call

**Defer DACH for 12 months (C2) and double down on the Nordic base.** C1 — a
capped DACH pilot — is a dated trigger, not a plan: it may start only if, by
month 3, you have (a) EUR 60,000 committed and unpledged outside the
EUR 600,000 plan and (b) observed DACH willingness-to-pay of at least
EUR 25/seat.

- confidence: **medium** — the cash arithmetic is computed from the Basis; DACH
  demand, cycle, and localization cost are missing, so this protects the base
  rather than proving DACH.
- owner: founder · clock: 12 months from the decision; trigger check at m3.
- reversibility: two-way for the deferral; the full launch it avoids is one-way.

## Why this answer, for you

- **declared criteria: none.** This is a pre-v8 run with no `DP-*` block, so the
  brief cannot quote your own decision preferences. The closest evidence is the
  stated risk appetite: medium, with a reversible pilot preferred over a launch
  (B-022).
- If you would accept a one-way launch, C1's case strengthens: it buys an
  observed DACH cycle inside the window. If "reversible pilot first" is real,
  C2 is the only consistent call.
- If the EUR 600,000 is not committed and unpledged, C2 stays the default but the
  whole plan needs a re-frame (B-009).

## The crux (3)

1. **The base plan is cash-tight before DACH is added.** 120 studios at m12
   consumes EUR 480,736 of the EUR 600,000, ends at EUR 119,264, and still burns
   EUR 30,171/month (~3.95 months of runway); break-even is about 279 studios.
   Computed from B-* and the scenario model. (D-002, D-003)
2. **DACH economics are missing, not merely uncertain.** B-017 (DACH studio
   count), B-018 (sales cycle), and B-021 (German UI/support/content/entity
   cost) are gaps. No DACH TAM, payback, or observed-cycle claim can be made
   from this run. (D-006)
3. **The C1 trigger is unevidenced today.** No committed EUR 60k and no
   EUR 25/seat WTP test. A pilot without both is a cash bet, not an experiment.
   (DEC-009/011; B-009, B-002)

## What would change the answer

| variable | current | threshold / test | effect | source |
|---|---|---|---|---|
| external committed cash | unknown | ≥ EUR 60k, outside the EUR 600k plan | makes C1 fundable without breaching the cash floor | B-009; CFO |
| DACH willingness-to-pay | unobserved | ≥ EUR 25/seat | C1 trigger passes | B-002; CMO |
| DACH sales cycle | missing | no threshold computed | a cycle longer than the pilot window kills C1 | B-018; FM-4 |
| German localization cost | missing | > EUR 11,926/month → H2 funding call | at EUR 12.5k/month base cash turns to −EUR 5,736 | B-021; FM-8 |
| churn | 2.5%/month (BP) | 4% breaches the EUR 53k cash floor under C1 | C1's cap no longer holds | B-005; FM-2 |

## The case against

Panel: three independent **model personas** (CFO, CMO, customer/ops), all
`conditional`; confidence 4, 3, 4. Evidence, not a vote or an adoption.

- **CFO:** C1 is fundable only with the external EUR 60k or a cap of about
  EUR 13.3k against a EUR 106k floor; would move to oppose C1, and to C2 by
  default. The m6/m9 absolute cash gates are mis-stated (FM-1).
- **CMO:** two design partners is not demand; run the EUR 25/seat WTP test
  before partner spend; DACH CAC is not computable without a tagged spend line;
  incumbent bundling has no Basis row or owner.
- **Customer/ops:** support is not the binding limit; founder selling time plus
  the unmapped German contract/invoice/ticket edge is. C2 is not free: 10
  interviews plus registry work consume founder hours.

Red team's sharpest: **FM-7, "deferral becomes a disguised no"** — if there is no
DACH owner, interviews, or dates by m3, C2 has failed as an evidence plan. Also
FM-3 (English-first may not sell), FM-8 (localization creep), FM-6 (founder split
contaminates both markets). What would resolve them: the m3 evidence pack —
registry count, 10 interviews, WTP protocol, localization quotes, committed cash.

## What we don't know

| gap | why it matters | owner | route / by when |
|---|---|---|---|
| B-017 DACH studio count | no TAM or penetration claim | founder | registry request, days 30-60 |
| B-018 DACH sales cycle | C1 may not fit the window | founder | 10 interviews + paid pilot, m3 |
| B-021 localization cost | the downside cash death is driven by it | founder | quotes, days 30-60 |
| B-009 EUR 600k committed/unpledged | every cash path starts here | founder | bank confirmation, days 0-30 |
| C1 trigger (EUR 60k + WTP ≥ 25) | C1 is a bet without both | founder | m3 checkpoint |
| German-language responder | contract/invoice/support edge is unmapped | founder | name one, or label English-first |

## How this run was made

- **input:** your BP + 24 `B-*` rows (12 usable, 7 conditional, 5 missing). No
  external market source was used.
- **analysis:** `stress_test`; three analyst lenses; independent critic; one
  red-team pass.
- **panel:** three model personas, not human experts; all `conditional`.
- **validation:** PEV-A was **not** run on the assessment lane; PEV-C passed
  round 2 with 1 MAJOR + 4 MINOR conditions. All D-IDs remain `draft`: H1/H2
  adopted the candidate route, not each judgment.
- **decisions:** H0, H1, and H2 were operator-supplied for this fixture; this is
  **not** a real human review.
- **means:** "medium" is a judgement, not a probability. The cash math is
  computed; the DACH economics are not.
- **authority:** the Lead recommends; you decide; nothing is committed by this
  run.

## Your call

Should Nordic Desk enter DACH in the next 12 months?

1. **Defer DACH for 12 months (C2).** Protect cash; run the m3 evidence plan;
   C1 stays a dated trigger. (Recommended)
2. **Cap a 3-month DACH pilot (C1).** Only with the external EUR 60k and the
   WTP test; cap about EUR 13.3k against a EUR 106k floor.
3. **Close the DACH question.** No evidence plan; revisit only on a new BP.
4. **Decide later.** Keep the run open; the m3 checkpoint decides.

Consequences. **1:** founder hours go to the evidence plan, not DACH sales; if
the m3 trigger passes, C1 is still available. **2:** you buy an observed cycle,
but add burn before the base is proven; the downside path reaches cash zero in
m11. **3:** no DACH option; the base continues. **4:** no decision; the same
question returns at m3.

<!-- END BRIEF -->

## Cold-read protocol

Two readers, independently, with no tools and no file access:

- **Reader A — decider, 30 seconds.** Read for about 30 seconds, then answer the
  six questions from the issue §1 (the sixth replaced by "what is the biggest
  gap?"), and choose one of the four options.
- **Reader B — reviewer, 5 minutes.** Read for about 5 minutes, answer the same,
  name the two evidence items they would check first, and say whether they would
  sign.

Scoring: each of the five applicable questions is a pass when the reader can
answer it correctly from the brief alone; the sixth (changed-since-last-look) is
not applicable on a first read and is replaced. Pass threshold: 5/6, as the
issue's acceptance says.

## Results

### Reader A — decider, 30 seconds

- **Score: 6/6.** Answered every item from the brief alone; no outside source.
- **Choice: option 1, defer (C2).** Same as the recorded decision (DEC-011). The
  reason given: two-way, protects ~3.95 months of runway, C1 remains available
  if the m3 trigger passes.
- **What worked:** the conditions were repeated correctly (EUR 60k committed and
  unpledged outside the plan + WTP >= EUR 25/seat by m3); the reader separated
  the panel ("model personas, not human experts", all conditional) from a vote;
  the "refused" list was read back (no DACH TAM/payback/observed cycle, PEV-A not
  run, all D-IDs draft, fixture decisions); the four options and their
  consequences were restated accurately.
- **What the reader flagged:**
  - "3 decision-critical gaps" but the gap table lists six rows — which three?
  - "pre-decision (H2 not yet recorded)" contradicts "H0, H1, and H2 were
    operator-supplied".
  - Panel confidence "4/3/4" has no scale.
  - The C1 cap "about EUR 13.3k" has no period (total? per month?).
  - The EUR 600k is undefined: is it external, and what does "outside it" mean
    for the EUR 60k?
  - No Basis row or formula is cited for the 279-studio break-even.
  - "PEV-A not run and all D-IDs draft: this is a draft assessment, not a signed
    one."
- **Q2 answer:** the reader named B-009 (the EUR 600k committed/unpledged) as the
  one thing most likely to change the answer — a row in the gap table, not in
  "What would change the answer". The table's five variables were not where the
  reader went.

### Reader B — reviewer, 5 minutes

- **Score: 6/6.** Answered every item; item 3 only in outline because the
  validation conditions and internal codes are not given.
- **Choice: option 1, defer (C2).** Same as Reader A and the recorded decision
  (DEC-011).
- **Would sign: yes, conditionally** — the C2 deferral and the m3 evidence plan,
  not a DACH launch, subject to the B-009 bank confirmation by day 30 and a named
  owner with dated m3 deliverables. "It is the only option that protects a
  cash-tight base while keeping the DACH option alive, and the brief discloses
  its own limits rather than hiding them."
- **What worked:** the refusal list (no external market data, no DACH TAM/
  payback/observed cycle, PEV-A absent, all D-IDs draft, fixture decisions, no
  probability reading of "medium"); the instrument block; the per-lens dissent;
  FM-7; the four options and their consequences.
- **What the reader flagged:**
  - Two cash floors, EUR 106k (CFO) and EUR 53k (churn row), unreconciled —
    which binds?
  - The EUR 13.3k cap is monthly or total? Against a EUR 106k floor the horizon
    matters.
  - The EUR 12.5k/month localization sentence is ambiguous: the EUR -5,736 is
    the **ending cash at m12** after ten months of EUR 125k, not a monthly delta.
    The number is right; the sentence does not say what it is.
  - The 3.95-month runway applies the m12 burn as if flat; the 12-month average
    net burn is ~EUR 40.1k/month, and no cash curve is shown.
  - "About 279 studios" is asserted, not derived: the formula exists
    (`(45,000 + 8,000) / 190.24 = 278.6`), the brief does not cite it.
  - The PEV-C pass is conditional, and the 1 MAJOR (F-101, the 11.45/month pause
    under 2.5% churn) is undisclosed, so the pass cannot be audited.
  - B-018's route is circular: "10 interviews + paid pilot, m3", while C1 (the
    paid pilot) may start only after the m3 trigger. Is the pilot a pre-trigger
    experiment or C1 itself?
  - `H2`, `FM-*`, `B-*`, `D-*`, `DEC-*`, `PEV-*`, `DP-*`, `v8`, "conditional",
    and the 4/3/4 panel confidence scale are all undefined.

### Cross-reader result

- Both readers scored **6/6** from the brief alone.
- Both chose **C2**, the recorded decision (DEC-011), independently.
- For "the one thing most likely to change the answer", both named **B-009**
  (the EUR 600k committed/unpledged) — a gap-table row, not one of the five
  variables in "What would change the answer". For "the biggest gap", Reader A
  also chose B-009 and Reader B chose B-018.
- Both flagged the same four defects: 3 critical gaps vs 6 rows, the H2
  contradiction, the panel confidence scale, and the cap period.
- Reader A called it a draft assessment; Reader B would sign conditionally. The
  difference is the reviewer's willingness to accept owned gaps, not a
  disagreement about the content.

## Findings

### F1. C0 passes readability, not decision-readiness

Both readers could answer all six questions and both reached the recorded call
from the brief alone. The five-block shape plus the instrument block is viable.
What they did **not** get is a brief that is credible as a v8 `ready` case: all
D-IDs are draft, PEV-A did not run, and the decisions are fixture-supplied. The
prototype behaves like a legacy `ready_with_gaps`; under the contract card §3 a v8
`decision_review` would be `not_ready`, and even a v8 `stress_test` would carry a
process caveat because PEV-A is a required gate for that type. That is the matrix
working, not failing.

### F2. The instrument block is load-bearing

Both readers quoted it back: "three model personas, not human experts", "PEV-A
not run", "all D-IDs draft", "H0/H1/H2 operator-supplied, not a real human
review", "medium is a judgement, not a probability". Without that block the
brief would over-trust itself. Keep it required for every run type.

### F3. The schema must carry what the writer forgot

Every reader complaint is a field, not a prose problem:

| Complaint | Field the schema needs |
|---|---|
| 3 critical gaps vs 6 rows | `gaps[].critical` (count derived in the renderer) |
| "pre-decision" vs H0/H1/H2 supplied | `provenance.decisions_recorded[]`, `provenance.as_of` as an ISO instant |
| Panel 4/3/4 with no scale | `panel.confidence` + `panel.scale` (or a 3-level label) |
| EUR 13.3k cap with no period | `change[].unit`, `change[].period` |
| EUR 106k vs EUR 53k floors | `validation.conditions[]` with amount, period, and what it binds |
| 279 asserted, not derived | `crux[].formula_ref`, `crux[].inputs[]` |
| "-5,736" ambiguous | `change[].effect` as a typed value: `ending_cash` vs `delta` |
| PEV-C MAJOR undisclosed | `validation.conditions[]` with id, severity, status |
| B-018 route circular | `gaps[].route` must be a pre-trigger action, not the candidate itself |
| "defer" vs the enum | `call.recommendation` + `call.trigger` (no_go with a reopen trigger) |
| codes everywhere | a copy rule, not a field: the hero translates, the audit links |

### F4. "What would change the answer" was not where the readers went

Both readers answered "the one thing most likely to change the answer" with
B-009 — a gap-table row, not the five variables in the change table. The table
omitted the plan's own starting-cash commitment (B-009) and was unranked. The
brief needs one named top item (a `rank` or `most_likely` pointer), and B-009
belongs in the table, not only in the gaps.

### F5. The evidence plan must not depend on C1

The B-018 route ("10 interviews + paid pilot, m3") is circular: C1 is the paid
pilot, and C1 may start only after the m3 trigger. The evidence plan is the
interviews, the WTP protocol, the registry request, the localization quotes, and
the bank confirmation. The paid pilot is the decision, not the evidence. C1's
skill and the brief's `gaps[].route` must separate the two.

### F6. Readiness needs a judgment axis

"Complete · 3 known gaps · ready_with_gaps" read to Reader A as "a draft
assessment, not a signed one", because every D-ID is draft and PEV-A did not run.
Completeness and evidence gaps were not enough. Add `judgments: settled | draft`
to the readiness pair, and say "judgments draft" in the user-facing header.

### F7. Internal codes leak

`H2`, `FM-4`, `FM-7`, `B-009`, `D-002`, `DEC-011`, `PEV-C`, `DP-*`, `v8`,
`ready_with_gaps`, and `iteration 0` all appeared in a user-facing brief. Reader
B listed them as undefined. The hero must use user language ("decision not yet
made", "red-team failure mode 7"); the raw ids belong in the evidence links and
the audit. The issue's own "no internal vocabulary" rule applies to the whole
Layer 1, not just the metrics.

### F8. The numbers are right; the units are missing

The cash math checks out: 600,000 − 480,736 = 119,264; 119,264 / 30,171 ≈ 3.95;
the 279 break-even is `(45,000 + 8,000) / 190.24 = 278.6`; the −5,736 is ending
cash after 125,000 of localization. None of these were wrong. Every complaint was
a unit, a period, a scale, or a basis. A brief that carries typed numbers makes
the reader's checks cheap; prose forces the reader to re-derive.

### F9. The brief is ~1,100 words; the two-surface split is validated

The 30-second reader used the call and the first crux, not the tables; the
5-minute reader used the whole thing. That is exactly the sidebar/view-tab split:
the sidebar carries the call and one crux, the view tab carries the rest.

## What C1 must add (from C0)

- **Schema:** `provenance.as_of` (ISO instant), `provenance.decisions_recorded[]`,
  `gaps[].critical`, `gaps[].route_kind` (`evidence` | `decision`),
  `change[].unit/period/rank/effect_kind`, `crux[].formula_ref/inputs`,
  `panel.confidence` + `panel.scale`, `validation.conditions[]` (id, severity,
  status, text), `readiness.judgments`, `call.trigger`.
- **Renderer:** derive counts, as-of, and decisions-recorded; translate codes to
  user language in the hero; print computed numbers as `formula = result` with
  units.
- **Rules:** every number has a unit and a period; every computed number has a
  formula and inputs; a conditional gate pass names its conditions; an evidence
  route cannot be the candidate decision; `not_declared` criteria are
  legacy-only.
- **Tests:** the cold read must name one top item from the change table; if both
  readers go to the gap table instead, the brief fails the read even when the
  gate passes. A fixture with two unreconciled cash floors fails; a circular
  evidence route fails.

## Limitations

- Two agent readers, not real deciders; both are strong readers and may be more
  tolerant of codes than a founder.
- One run, hand-written, legacy (no `DP-*`, no PEV-A, draft D-IDs, fixture
  decisions). It tests the shape, not the v8 pipeline.
- The prototype is not rendered from `DECISION.json`; C1 must reproduce it from
  the schema.

## Verdict

**C0 passes with conditions.** The five-block brief is producible and readable;
two independent readers reached the recorded call from it. The failures are
precision failures — units, scales, derived counts, provenance, and codes — and
they are exactly what the `DECISION.json` schema and renderer exist to remove.
Proceed to C1, adding F3/F4/F5/F6 to the schema and gate, and F7 to the copy
rules. Do not add a new surface for any of them.
