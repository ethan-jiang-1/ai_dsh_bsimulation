---
topic: cockpit v2 decision surface
intent: Review the cockpit-v2 issue as a decision experience, not as a report layout; name the UX gaps, the DSH surfaces to reuse, and the missing learning loop.
---

# Cockpit v2 — decision-surface review

- date: 2026-10-23 (Asia/Shanghai)
- kind: **review snapshot**, not authority; gate claims were run, the rest cite file:line
- reviewed: [`2026-10-23-cockpit-v2-decision-surface`](../../_archive/issues/2026-10-23-cockpit-v2-decision-surface.md)
- also read: projection, client bundle, cockpit spec/design, brief/assessment/panel
  specs, Lead skills, frame template, demo runs, DSH slot packages
- verdict: **revise, do not graduate.** The problem framing is right; the
  *experience* is still a report. Five gaps, all UX, none requiring a new
  authority.

**Decisions taken after this review (2026-10-23):** the issue's three cards — two surfaces over
one projection, one machine brief source, no cross-run preference, one human
decision ask, and a required-depth matrix; D29–D31 in [`docs/decisions.md`](../../../docs/decisions.md).
This snapshot predates them; the open questions below are kept as the record.

## 0. Verdict in one page

The issue answers **"what should the page say"** well. It does not yet answer:

1. **When** the user sees it. It defines three reading speeds (30s/5m/30m) but
   not the moments a decider actually has (before the ask, at the ask, after the
   call, when they come back).
2. **What it is relative to.** The user's own criteria — `DP-*` decision
   preferences, risk posture, fixed constraints — are captured and
   human-confirmed at H0 and then never used. The recommendation reads generic
   because it is not conditioned on the decider.
3. **Why it gets better next time.** "Learning" is deferred to a journal outside
   v2. But preference is already in the run; what is missing is *use*, not
   *capture*.
4. **What it is made of.** The credibility model grades the analysis; it never
   says the instrument: BP-only inputs, model personas rather than human
   experts, a judgement label rather than a probability, one question per run.
5. **Where it lives.** A six-table memo is specified for a ~390px sidebar.

| Dimension | Grade | One-line verdict |
|---|---|---|
| Problem framing | A− | Decision-first is the right correction; still missing decision physics |
| User model | B | Five personas, good jobs; no moments, no cross-run returning user |
| Information architecture | B− | Right content, wrong form for the surface it is assigned to |
| DSH surface reuse | B | The list is good; the dock and the audit drawer are overbuilt |
| Content contract | B | Good fields, too many of them, no machine form, skills omitted |
| Credibility model | A− | Six inspectable properties + ICD 203 is the strongest part |
| Learning and control | C | The only deferred item is the mechanism that compounds |
| Testability | B | Criteria are mostly observable; no cold-read test, no fixtures |
| Decomposition | B+ | Two changes is right; a zero-change prototype is missing |

**Blocking findings** (decide before any change): §6 surface assignment,
§7 machine form of the brief, §10 preference carrier. §11 is a scope
requirement for C1, not an open question.

## 1. What holds — do not re-litigate

- The root cause ordering (hollow artifact → flattened projection → internal
  vocabulary) is correct and is the reason a restyle would fail.
- "No trust score", "no second writer", "no second HITL path", "no prose judge
  in the gate" are the right refusals; keep them verbatim.
- The six credibility properties and the ICD 203 anchor are better than any
  confidence number the product could compute.
- Honest refusal as a design principle is the product's differentiator. A
  screen that names the one unknown that can flip the call is more credible than
  a green dashboard.
- Two changes, content before UI, is the right landing order.

The rest of this review is about what the issue does not yet see.

## 2. Evidence re-check — what I actually ran

The issue's central claim is that a hollow artifact passes. I probed the gates
on a `/tmp` copy of `runs/sample-3`; the repo bundle was not modified.

| Probe | Result | Meaning |
|---|---|---|
| `bsim check . --gate assessment` on a 2-section ASSESSMENT | **PASS** | 7 of 9 required sections absent; the gate checks headings, not judgment |
| `bsim check . --gate panel` with `cfo risk` / `cfo kill` placeholder verdicts | **PASS** | panel gate accepts filler |
| `bsim check . --gate scenario` with `sensitivity: none` on every row | **PASS** | "what would change the answer" is uncomputable in this fixture |
| `bsim check . --gate final` on a FINAL with `Cited B-001.` in all nine body sections | **PASS** | the issue's claim reproduces |

One correction: the committed `runs/sample-3/deliverables/FINAL.md` (mtime
09:38, screenshot 10:02) is **not** hollow — it has a conditional-go summary, a
scenario table, a decision record and an open gap. If an older hollow copy
existed, it is not in the evidence folder. The claim is true for purpose-built
input, not for that file; the stronger, reproducible cases are the assessment and
panel probes.

Implication for C1: the negative fixtures *are* the deliverable. "Add a gate"
without a fixture corpus will ship another heading check.

Second implication: **`runs/sample-3` is a bad fixture.** Its panel
verdicts, scenario sensitivity, and assessment are placeholders. The golden run
is `runs/sample-1`: a 231-line FINAL with a recommendation, dated triggers,
per-lens dissent, red-team failure modes, 90-day owners, and an honest note that
its H0/H1/H2 were operator-supplied (`runs/sample-1/deliverables/FINAL.md:1-42`).
Design the contract against the best artifact, not the smoke bundle.

## 3. The decisive finding: the user's criteria are in the run and unused

`runs/sample-3/frame/GOAL.md` declares:

```text
| DP-1 | speed | cost |
## Risk posture
balanced
```

Its recommendation is **conditional go**: wait for B-002 cost before signing.
That is the *certainty* branch. The user said speed over cost; the brief never
notices the tension, and the cockpit never shows it.

This is not a copy problem. It is the difference between "an analyst's opinion"
and "your criteria applied to the evidence":

```text
CONDITIONAL GO — because of your DP-1
You said speed over cost at H0. This call buys certainty: it waits for B-002.
The speed branch is available: launch 3 seats now, cap exposure at EUR X,
revisit cost at week 6. Recommendation would flip to GO if B-002 <= 90.
```

Recommendation: **the brief is decision-relative.** Every recommendation names
the `DP-*` / risk posture / constraint it is conditional on, and shows the branch
under the opposite preference. If the run has no `DP-*`, say `not_declared` —
that is also a finding about the run, and it teaches the user to fill H0.

Why this is the cheapest high-value change: the data already exists, the gate
already validates `frame/GOAL.md`, and it turns a generic analysis into a
personal one. It also creates the learning loop in §10: the user sees which lever
they pulled, so next time they pull it deliberately.

## 4. Decision physics — three fields that make it a business decision

Business decisions differ from analysis in ways the brief does not encode:

| Field | Why it changes the answer | Evidence it is already half-present |
|---|---|---|
| **Reversibility** (`one_way \| two_way`) | One-way doors need more evidence; two-way doors need less. It is the honest answer to "how much analysis is enough" without a confidence score | `sample-1` FINAL: "a reversible pilot preferred over a launch" |
| **Do-nothing option and its cost** | Deferral is a decision with a price; every ask must include it with consequences | None today |
| **Clock** (date *or* trigger) | "Before signing", "before the March board" — not only an ISO date | `sample-1` FINAL has dated triggers (`m3`) |

Add `reversibility` and `cost_of_error` (qualitative + range), require the
do-nothing option in the ask, and make the clock a first-class line in Layer 1.
These four lines do more for a founder than a dissent table.

## 5. Moments, not layers

The 30s/5m/30m model describes *reading depth*. A decider's real sequence is
moments, and each has a different question:

| Moment | The user's question | Surface | Content |
|---|---|---|---|
| Opens a run with nothing yet | "What is this and what will it do?" | Start capsule / empty tab | What a run is, what it needs, no fake data |
| H0 | "Is this the right question?" | `ask_user_question` card | Frame, run type, preferences, recommended first |
| H1 route | "Is this good enough to finalize?" | **ask card + the brief** | Brief from ASSESSMENT, route options + consequences |
| H2 disposition | "What do I choose, and why?" | **ask card + the brief** | Options, consequences, rationale, do-nothing |
| After close | "What did I decide and when do I revisit?" | Deliverable card | FINAL, decision record, clock, reopen condition |
| Returns later | "What changed since I looked?" | Tab / new run | Diff since last seen, prior decision status |

Two corrections follow:

- **The brief must exist before H1, not only H2.** Today `synthesize` writes
  ASSESSMENT and immediately records `review_route`
  (`presets/lead/skills/synthesize/SKILL.md`); H1 is decided *before* the user
  has seen a decision brief, and H2 is the first time the memo matters. The
  issue places the brief in ASSESSMENT pre-FINAL but never requires it to
  precede the H1 ask. This is the single biggest sequencing hole.
- **After H2 the tab must change job.** It becomes the record and the clock
  ("review at week 6"), not the same memo with a green badge.

A third, smaller correction: the clock can become a DSH **scheduled reminder**
(opt-in, one row, the user asks for it). That closes the loop without a new
surface and without making the cockpit write anything.

## 6. Surface assignment — use the native surface for each job

> Decided 2026-10-23: both the compact sidebar and the full `conversation.view`
> tab are in v2 ([decision experience](../../_archive/issues/2026-10-23-decision-experience.md)).
> The trade-off below is kept as the pre-decision
> reasoning; "defer" for the view tab no longer applies.

DSH already has the grammar; the issue names most of it but assigns the wrong
weight.

| Job | Surface | Verdict |
|---|---|---|
| The decision question, with consequences | `ui-user-questions` card | **Use as the primary moment.** It is already in the composer seat, already supports recommended-first, custom free-text answers, and read-back |
| The case, 5-minute read | `sidebar.right.pane.tab` | **Use, narrow-first.** ~390px in the captured window; it can go fullscreen (`ui-sidebar-right/README.md:39`) |
| The artifact | `present` deliverable card → document preview | **Use.** `sample-1` already proves a real FINAL is produced |
| Audit | existing file preview / tree | **Drop the audit drawer.** The artifacts are already a queryable filesystem |
| Always-on presence | `conversation.input.dock` | **Drop for v2.** See below |
| A full-width memo | `conversation.view` tab | **Defer, don't inherit.** Viable, but it would amend D28 |

Why drop the dock: when a decision is pending the ask card already occupies the
composer; a strip above it saying "decision waiting" is a second launcher. The
GoalBar precedent (`ui-goal`) is a *control* (pause/edit/clear), not a launcher.
The Start capsule is the launcher. If presence is still wanted, one turn-tail
card at the end of the analysis turn is cheaper and self-dismissing.

Why not simply move the memo to the main view tab: `conversation.view` is a real,
documented slot (`ui-conversation/src/client/contract/slots.ts:258`, registered
the way Trajectory does at `ui-trajectory/src/client/index.ts:79-100`), the tab
bar appears with two views, and the shell remembers the per-session selection
(`ui-conversation/README.md:73,91`). It is the right surface for a wide document.
But the decision is usually read *beside* the conversation, and DSH lets the
sidebar widen and fullscreen. Pick deliberately:

- **Narrow-first sidebar** (recommended for v2; honors D28): single column, no
  tables, three stacked cards, disclosures below.
- **Main view tab** (evaluate only if the memo regularly exceeds ~3 cards): needs
  a `ui-conversation` inject edge and replaces chat while reading; it adds a
  second primary surface, which D28's "one tab" spirit resists.

Host side: the pack already has a host half (`packages/bizsim-pack/src/index.js`)
that hooks `user-questions/request` and `tools/pre-execute` and registers two raw
`webServer` routes. Keep one read path, but use that half for liveness (an
`updated_at`-keyed GET is enough; an SSE route on the same `webServer` is the
upgrade) and, if the dock ever returns, for a `decision-pending` event. Do not
add a second transport or a second authority.

Chat is the query surface: a follow-up ("why B-002?", "what if churn is 20%?")
is a message, not a cockpit control. A `/brief` command is a later convenience,
not a v2 requirement.

What must not happen: inherit a six-table page IA into a 390px column and call it
progressive disclosure.

## 7. Content contract — derive it from the best artifact

Compare the proposed six-table block with what `sample-1` actually wrote: a
one-minute summary, a decision question with owner/horizon/risk, a scenario
table, D-ID judgments with confidence, panel dissent per lens, red-team failure
modes with early signals, 90-day owners, an evidence map, and open gaps. It is
credible **without** the proposed crux/dissent/what-would-change tables. Requiring
those as tables adds form-filling, not judgment.

Recommendation — a five-block minimum, in this order:

1. **The call** (one sentence, ≤25 words where possible): recommendation,
   confidence + the dependency that sets it, owner, clock.
2. **Why (the crux, ≤3)**: claim, why it matters, evidence status, what would
   verify it, owner/route.
3. **What would change the answer (≤3)**: variable, current, threshold, effect,
   source or `not_computed`.
4. **The case against**: the strongest panel dissent quoted, the red-team kill
   criterion, and what would resolve it.
5. **Your call**: question, options with consequences including do-nothing,
   recommended, rationale prompt.

Plus a fixed header: `run_type`, process level, `reversibility`, `input`,
`updated_at`, `schema`/`legacy`.

> Decided 2026-10-23: `assessment/DECISION.json` + a `bsim brief --write`
> managed region; projection and gates read the JSON
> ([contract](../../_archive/issues/2026-10-23-decision-brief-contract.md)). Option A
> below is the decision, with the renderer writing a marked region into both
> documents.

### The machine form is the real open question

The issue rejects a second machine view because it can drift, and proposes to
parse Markdown tables instead. That is backwards: a regex parser *is* a second
machine view, with no schema and silent failures. Two tables of pipes in a
`sectionTable` helper will break on `|` in a cell, a missing separator, or a
reflowed paragraph — and the failure mode is "field silently absent", which the
UI will render as a gap.

Prefer one source, two renderings:

- **Option A (recommended)**: the Lead writes `assessment/decision.json`
  (fenced, schema-versioned, small); `bsim brief <run> --write` renders
  `deliverables/BRIEF.md` and the projection reads the JSON. The pack already
  behaves this way for panel verdicts (JSON evidence) and `TRACE.md` (derived,
  never authority). FINAL embeds the rendered brief instead of re-authoring it.
- **Option B**: a fenced ` ```decision-brief ` JSON block inside
  `ASSESSMENT.md` / `FINAL.md`, validated by the gate, parsed by the projection;
  prose must agree with it, and one test compares the two renderings.
- **Option C**: strict table parsing with a shared module, golden-file tests, and
  a hard error when a row is malformed. Acceptable, but it is the most work and
  the least honest.

Do not accept a contract that only the gate can see: if the projection, gate,
and skills do not share one shape, they will diverge on the first edit.

### Required vs optional, by run type

The issue's `ready_with_gaps` is the right instinct, but the gate must encode
it. Without a per-type matrix, C1 either makes `quick_review` impossible to pass
or lets it pass hollow, and authors will fake fields either way:

| Field | quick_review | stress_test | decision_review |
|---|---|---|---|
| recommendation, confidence_reason | required | required | required |
| crux (≥1) | required | required | required |
| ask (question + options + recommended) | required | required | required |
| what-would-change | optional (`not_computed`) | required | required |
| per-lens dissent | optional | required | required |
| reversibility / clock | optional | required | required |

### Placeholder detection is the contract

"No placeholders" is meaningless without a definition. Detect at least: `TBD`,
`TODO`, `...`, `<...>`, `Cited <ID>.` as a whole body, a body identical to
another row's body, and a cell whose value repeats the column name. The
`sample-1` FINAL is the positive fixture; the purpose-built hollow FINAL is the
negative one.

### Readiness is two axes, not one word

`not_ready | ready_with_gaps | ready` conflates completeness with adequacy and
reads as a grade. Show the pair:

```text
decision_review · complete · 1 critical gap (B-002)
quick_review    · complete · no external evidence   (not "ready")
legacy (v4)     · no brief; FINAL available          (hide readiness)
```

`legacy` matters: `sample-1`, `acme-ai-cost`, and `sample-2` predate `frame/`
and `run_schema_version`. Rendering `sample-1` as "not ready" would be a false
alarm about the repo's best artifact.

## 8. Exposing the instrument — the honesty block the issue is missing

The issue's credibility model describes the *analysis*; a business reader also
needs to know what the instrument is. Five lines, always visible in Layer 2, one
line in Layer 1:

```text
HOW THIS RUN WAS MADE
input      your BP only · 0 external sources fetched · 2 of 9 B-* rows missing
analysis   3 lenses · red team · iteration 1 · PEV-A pass · no PEV-C
panel      3 model personas, not human experts · 3 conditional · ops dissents
means      "medium" is a judgement, not a probability; no market data was tested
authority  the Lead recommends; you decide; nothing is committed by this run
```

This is the "环节 we do not have" made legible: no primary research by default
(`web_search` is denied; `web_fetch` is exact-URL and opt-in), no access to the
user's actuals, no customer calls, no market test, and a panel of model personas.
A user who reads this learns what to ask for next time — that is the "慢慢学会
控制" mechanism, and it is more valuable than another dissent table.

Pair it with a phase-aware **"what you can still change"** list (read-only,
copyable prompts):

- before H1: add a source, challenge a D-ID, ask for a rerun, stop;
- at H1: finalize, open candidates, stop — with the consequence of each;
- at H2: adopt, revise, build an alternative, reject — with the clock;
- after close: reopen only if the stated trigger fires.

Each item is a sentence the user can paste to the Lead, not an inline control.
The cockpit stays read-only and the HITL path stays single.

## 9. States, liveness, and the unglamorous defects

The issue has no state model. Without one, the copy can be right and the surface
still feels broken.

State matrix to design against: no session · no run in cwd · not a run bundle ·
legacy run · run mid-write · `not_ready` · H1 pending · H2 pending · closed ·
blocked · stale (bundle changed while open) · superseded by a newer run.

Concrete v1 defects to fix in C2 (all observed):

- **Fetch once per cwd** (`src/client/client.js:36-51`): a run in progress looks
  frozen. Use `state.json.updated_at` + conditional GET + refetch on window
  focus; SSE only if that is not enough.
- **Unguarded `JSON.parse`** (`src/cockpit/projection.mjs:10`): a half-written
  `basis.json` turns the whole tab into an error. Return a degraded projection
  with `basis: null, errors: [...]`.
- **No "as of"**: a decision memo without a timestamp is unauditable. Show
  `updated_at`, and compute "changed since your last visit" from a last-seen
  projection hash kept in client-local storage (view state, never authority).
- **Hardcoded hex colors** (`client.js:54,82`): breaks dark theme; use the
  `ui-primitives` tokens.
- **English-only, no locale**: register a locale namespace like Trajectory does
  (`ctx.locale.register`); `zh` first, raw enums only in the audit.
- **`run_path` in monospace as the first line**: the eye lands on a path. Move it
  to the audit drawer.
- **Legalistic footer** ("Read-only… never answers HITL") on every view: one lock
  affordance near the title, not a paragraph.
- **No keyboard path**: rows are `div`s; make the tab focusable and the
  disclosures operable by keyboard.
- **"BizSim" + "BizSim Cockpit"** double title; pick the user's words
  ("Decision" / "决策").

## 10. Learning and preference: input, not telemetry

> Decided 2026-10-23: no cross-run preference in v2
> ([parent §7](../../_archive/issues/2026-10-23-cockpit-v2-decision-surface.md)); T-010 is the
> re-open condition. The three carriers below remain the design after that.

The issue defers `decision-journal` and treats preference as out of scope. But
the compounding asset of this product is not the memo — it is the record of how
this operator decides. Three carriers, all already in the repo:

1. **Declared, per run** — `frame/GOAL.md` `DP-*`, `FC-*`, risk posture, already
   human-confirmed at H0 (`templates/run/frame/GOAL.md:26-30`;
   `presets/lead/skills/intake/SKILL.md:10`). Use it in the brief (§3).
2. **Recorded, at the decision** — the H2 answer's rationale goes to
   `decisions/DECISIONS.md`; the curated operator note goes to
   `human/FEEDBACK.md` via `bsim feedback` (already an owned writer, already a
   documented route). No new state file.
3. **Carried, across runs** — the missing piece. D20 keeps runs flat and
   portable, so a live cross-run store would break a recorded decision. Make the
   profile an **input artifact**, like the BP: `input/PROFILE.md`, copied in at
   `bsim init --profile <path>` (or pasted), digested in the run, and read at H0
   to *propose* `DP-*` rows marked `carried_from: <run-id>`, which the human
   confirms or edits. The profile stays user-owned, visible, editable,
   deletable, and portable — the same contract as the BP.

The loop: brief names the preference → user sees the effect → user edits the
profile → next brief is more theirs. The model never reads the profile silently,
and the profile never feeds the *analysis* (panel, evidence, red team) — only the
framing. That guardrail matters: learning the user's taste must not make the
evidence agreeable.

What not to build: reading-depth analytics, thumbs, a hidden preference vector,
or a profile injected into the prompt without the user seeing it. DSH's own
telemetry posture (opt-in, no message content, no Web collection) is the bar.

Minimum v2 slice: one line in the brief ("conditional on DP-1"), one rationale
capture at H2 through the real ask card, and one `bsim feedback` append by the
Lead. The profile import is C3.

## 11. The Lead's contract is the missing third leg

C1 currently names templates, samples, gates, and a validator check. It omits the
place where the Lead's behavior is actually set:

- `presets/lead/skills/synthesize/SKILL.md` lists eight ASSESSMENT sections and
  never asks for recommendation, confidence, crux, or ask.
- `presets/lead/skills/deliver/SKILL.md:15-22` lists FINAL's twelve sections and
  never mentions a brief.
- `workspace/AGENTS.md` describes H0/H1/H2 but not what the H1 card must contain.

A gate alone will produce the minimum that passes — the issue's own
checkbox-theater risk (§15 Q4), realized at the model layer. C1 must edit the persona, both skills,
the run manual, and the H0/H1 card shapes together. Then the gate is a floor, not
the teacher.

## 12. Decomposition — add a zero-change prototype

> Decided 2026-10-23: C0 stays; C1 and C2 keep the two-change map, and C2
> includes both surfaces ([parent §9](../../_archive/issues/2026-10-23-cockpit-v2-decision-surface.md)).

The two-change split is right; the first increment is wrong.

- **C0 (half a day, no change)**: hand-write the five-block brief from
  `runs/sample-1`; run a cold read with two people who did not write it; add the
  instrument block. Decide the surface after seeing the artifact. The likeliest
  outcome is that the run cannot answer three of the six questions without new
  evidence — and that is the finding worth having before templates and gates.
- **C1** `decision-brief-minimum`: the machine form, the five blocks, per-type
  requirements, placeholder fixtures, skills/persona/manual updates, and the
  readiness pair. Negative fixtures are the acceptance.
- **C2a** `cockpit-decision-surface`: sidebar tab rebuilt narrow-first (Layer 1 +
  case), ask-card integration, instrument block, states/liveness/theme/locale,
  `present` link. No dock, no audit drawer, no second renderer.
- **C2b (defer)**: main view tab, turn-tail snapshot, dock, decision journal UI.

The Change map stays at 2: C0 is research, C1 and C2 are the changes, and C2b
needs its own issue if it survives. If C2a cannot be done without the dock or the
audit drawer, the IA is still too wide — cut content, not add surface.

## 13. Acceptance criteria another agent can run

- **Cold read**: dump Layer 1 as text; a fresh subagent (no file access) answers
  the issue's six §1 questions; ≥5/6 correct without Layer 2. Log the transcript.
- **Negative corpus**: the four probe inputs from §2 must fail with a named
  field; `sample-1` FINAL must pass.
- **No invention**: a run with no threshold renders `not_computed`, never a
  number; unit-test the projection on `sample-3`.
- **Liveness**: mutate `state.json` while the tab is open; the call/`updated_at`
  updates within 2s without reload.
- **Resilience**: truncate `basis.json` mid-write; the tab shows a degraded
  projection, not an error page.
- **Read twice**: byte-identical bundle (already specified).
- **Theme/locale/width**: dark + `zh-CN` + 390px and 1280px screenshots, no
  console errors, keyboard-only pass.
- **One ask**: the cockpit never renders an answer control; the H2 answer exists
  once, in `decisions/DECISIONS.md`, and the brief quotes it.

## 14. Answers to the issue's §16 questions

| Question | Answer |
|---|---|
| Is the user's job deciding, not monitoring? | Yes. But the issue models *reading*, not *deciding*: no ask, no clock, no do-nothing, no revisit |
| Is the proposed IA the right first screen, or too much? | Too much for the surface. Six tables cannot live in a 390px sidebar; five blocks and no tables |
| Is content-first, UI-second right? | Yes, with a C0 prototype before C1. Content-first without a cold read ships a form |
| Which open question must be decided first? | §6 surface/layout, §7 machine form, §10 preference carrier. Add H1/H2 ordering |
| Which DSH surface is overkill? | The dock (redundant with the ask card) and the audit drawer (the filesystem is the audit) |
| Which default would I change? | Readiness becomes completeness × evidence; dashboard "trust" stays banned; rationale capture moves into v2, the journal UI stays later |
| (add) What is the smallest proof of value? | A hand-written brief from `sample-1` that a decider reads in 30s and acts on |

## 15. Open questions to close before a change

All five were closed on 2026-10-23; see the parent issue §7 and the three cards.
The text below is the
pre-decision snapshot.

1. **Surface**: narrow-first sidebar (keeps D28) or a main `conversation.view`
   tab (amends D28)? Everything in C2 depends on it.
2. **Machine form**: `decision.json` + rendered brief (recommended), a fenced
   JSON block, or strict table parsing. Gate, projection, and skills must share
   it.
3. **Preference carrier**: `input/PROFILE.md` as a portable input, or no
   cross-run memory in v2. Decide before any "learning" work.
4. **Sequence**: the brief must exist before the H1 ask; does the run protocol
   allow ASSESSMENT to carry it pre-FINAL, or does H1 move after FINAL?
5. **Required set per run type**: without the matrix in §7, `quick_review` either
   cannot pass or passes hollow.

## 16. References

- Issue: [`2026-10-23-cockpit-v2-decision-surface`](../../_archive/issues/2026-10-23-cockpit-v2-decision-surface.md)
- Projection: [`src/cockpit/projection.mjs`](../../../packages/bizsim-pack/src/cockpit/projection.mjs)
- Client: [`src/client/client.js`](../../../packages/bizsim-pack/src/client/client.js)
- Design: [`docs/design/40-cockpit.md`](../../../docs/design/40-cockpit.md)
- Golden artifact: [`runs/sample-1/deliverables/FINAL.md`](../../../runs/sample-1/deliverables/FINAL.md)
- Thin fixture: [`runs/sample-3`](../../../runs/sample-3)
- Lead skills: [`synthesize`](../../../packages/bizsim-pack/presets/lead/skills/synthesize/SKILL.md),
  [`deliver`](../../../packages/bizsim-pack/presets/lead/skills/deliver/SKILL.md),
  [`intake`](../../../packages/bizsim-pack/presets/lead/skills/intake/SKILL.md)
- Frame: [`GOAL.md`](../../../packages/bizsim-pack/workspace/templates/run/frame/GOAL.md)
- DSH view tab: [`ui-conversation` slots](../../../vendor/dsh/packages/client/ui-conversation/src/client/contract/slots.ts),
  [`ui-trajectory` registration](../../../vendor/dsh/packages/client/ui-trajectory/src/client/index.ts)
- DSH sidebar: [`ui-sidebar-right`](../../../vendor/dsh/packages/client/ui-sidebar-right/README.md)
- Decisions: D20 (flat runs), D28 (cockpit transport) in [`docs/decisions.md`](../../../docs/decisions.md)
- Evidence: [`2026-10-23-cockpit-v1`](../evidence/2026-10-23-cockpit-v1/README.md)
