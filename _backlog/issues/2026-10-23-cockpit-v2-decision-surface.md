# Issue: Cockpit v2 — from run status monitor to decision surface

> 立卡: 2026-10-23 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 0. Review brief

This is a **design issue**, not an implementation-ready change yet. It records
what the live v1 cockpit exposes, why that is not enough, and a proposal for a
decision surface with a content contract behind it.

What I need from review:

1. Is the problem framing right: is the user's job **deciding**, not monitoring
   the run?
2. Is the proposed information architecture the right first screen, or is it
   still too much?
3. Is the two-change split right: **content/credibility first**, UI second?
4. Which open question in §14 must be decided before a change is created?

What would make me reject a review: a proposal that only restyles the page,
adds a "trust score", makes the cockpit a second writer/HITL path, or asks a
gate to judge prose quality automatically.

## 1. Problem and expected outcome

The v1 cockpit is a **run-state monitor**, not a decision surface. It shows the
machine's ontology: `phase`, `status`, `schema_version`, row counts, a gap
count, a panel label, and a HITL enum. A decider cannot answer the questions
that matter:

- What is the recommendation, and under what conditions does it hold?
- What is the one thing most likely to change the answer?
- Why should I believe this: what is the evidence chain, what was challenged,
  what was refused?
- What do the dissent and red team actually say, and what would resolve them?
- What do I need to decide now, with what consequences?
- What changed since I last looked?

Expected: a **decision surface** that makes the recommendation, the crux, the
countercase, the open gaps, the process evidence, and the ask legible at three
speeds:

- **30 seconds**: recommendation, confidence + reason, one crux, the ask.
- **5 minutes**: case, countercase, what would change the answer, gaps.
- **30 minutes / audit**: claim → D-ID → source → hash, gates, PEV, panel,
  iteration, human decisions.

It is read-only and does not replace `FINAL.md`, the decision ledger, or
`ui-user-questions`.

## 2. Current state and evidence

v1 shipped as `2026-10-22-client-cockpit` (archived). The closed follow-up
[`2026-10-23-cockpit-tab-discovery`](../_archive/issues/2026-10-23-cockpit-tab-discovery.md)
landed the Start-page capsule and the reviewed HITL order; its change is
archived. It is a prerequisite, not a parallel cockpit issue. The projection is
[`src/cockpit/projection.mjs`](../../packages/bizsim-pack/src/cockpit/projection.mjs);
the client is [`src/client/client.js`](../../packages/bizsim-pack/src/client/client.js);
the design is [`docs/design/40-cockpit.md`](../../docs/design/40-cockpit.md).

Live evidence from the real dev Web profile (2026-10-23, workspace
`runs/sample-3`, one short model turn):

![v1 Start page with the cockpit capsule](../research/evidence/2026-10-23-cockpit-v1/start.png)

![v1 cockpit: pending HITL](../research/evidence/2026-10-23-cockpit-v1/cockpit-pending.png)

![v1 cockpit: FINAL exists](../research/evidence/2026-10-23-cockpit-v1/cockpit-final.png)

These screenshots are kept under
[`_backlog/research/evidence/2026-10-23-cockpit-v1/`](../research/evidence/2026-10-23-cockpit-v1/README.md).

What the projection currently returns: `run_id`, `run_path`, `run_type`,
`phase`, `status`, `iteration`, `schema_version`, Basis total/gaps/critical,
scenario names, panel `status/consensus/dissent`, pending HITL, block request,
FINAL path/exists.

**The deeper problem: the projection ignores most of the evidence the pack
already produces.**

- `panel/verdicts/*.json` has per-lens verdict, confidence, top strengths, top
  risks, must-answer questions, kill criteria, Basis refs, dissent note. The
  cockpit reduces this to one `Consensus:`/`Dissent:` line.
- `work/red-team.md` has failure modes, triggers, early signals, kill criteria,
  attacked assumptions, falsifiers, and "most overrated conclusion". The
  cockpit does not read it.
- `assessment/DECISIONS.md` has D-ID status, evidence, reviewer, plan effect.
  The cockpit only counts Basis gaps.
- `basis/sources.json` has source kind, owner, hash, readiness, sensitivity.
  The cockpit only counts.
- `scenarios/SCENARIOS.md` and `model.json` have sensitivity and computed
  drivers. The cockpit only lists scenario names.
- `decisions/DECISIONS.md` has the human decision history. The cockpit shows the
  next enum, not the question or the consequences.

Even the demo FINAL used for the screenshot is mostly `Cited B-001.` and passes
the current structural final gate. That is the root cause in §4: **a hollow
artifact can pass, and the UI faithfully mirrors the hollow artifact.**

### 2.1 One live cockpit roadmap

This is the **only live cockpit roadmap**. The two earlier cockpit artifacts are prerequisites/history:

| Item | Status | Relationship |
|---|---|---|
| `2026-10-22-client-cockpit` | archived change + issue | v1 transport proof: host projection + one right-sidebar tab |
| `2026-10-23-cockpit-tab-discovery` | archived change + issue | closed bug: Start capsule + reviewed `review_route` order; v2 keeps it, does not re-open it |
| this issue | `推敲中` | v2 content contract + decision surface; the only live roadmap |

The closed tab-discovery issue was briefly live beside this issue; that was a
bookkeeping mistake, not two competing designs. It is archived now and its
change is referenced here as a prerequisite.

## 3. Users and jobs-to-be-done

| User | What they are trying to do | What they need from the cockpit |
|---|---|---|
| Decider (founder/exec) | Decide whether to proceed, with conditions | recommendation, crux, confidence + reason, options/consequences, ask |
| Reviewer (CFO/CoS) | Check the analysis before the decider commits | evidence chain, calculations, source quality, dissent, what would change the answer |
| Auditor (board/compliance) | Trust the process and reconstruct it later | provenance, gates, reviewer, iteration, refusals, source hashes |
| Returning user | See what changed and whether a prior condition is still met | iteration diff, changed assumptions, decision history, gate due |
| Skeptic | Try to falsify the conclusion | strongest countercase, red-team kill criteria, disconfirming evidence, falsifiers |

Core jobs:

1. **Orient** — is this decision-ready, and what is the recommendation?
2. **Test** — what is the weakest link, and what evidence supports it?
3. **Challenge** — what did the analysis miss or reject?
4. **Decide** — what are my options, their consequences, and what happens next?
5. **Revisit** — what changed, and does my prior decision still hold?
6. **Audit** — can I trace a claim to a source and a human decision?

## 4. Root cause

Three layers, in order of importance:

1. **Artifact content is allowed to be hollow.** `ASSESSMENT.md` and
   `FINAL.md` have section headings, but no required recommendation, confidence
   reason, crux/falsifier, sensitivity, dissent resolution, or ask. The
   `assessment`/`final` gates check presence and some D-ID/source rules; a FINAL
   of `Cited B-001.` in every section still passes. The panel gate checks
   structured verdict files, but `PANEL.md` can be a one-line consensus/dissent
   summary. The gate checks **form**, not **judgment quality**.
2. **The projection flattens the evidence.** It reads state and a few summary
   fields, ignoring the per-lens verdicts, red team, D-ID register, source
   ledger, scenarios, and decision history listed in §2.
3. **The UI uses internal vocabulary.** `phase`, `status`, `schema`, row count,
   and `candidate_disposition` describe the system's machinery, not the user's
   decision. The cockpit has no concept of **decision readiness**.

A UI redesign alone would make the page prettier while leaving the hollow
artifact intact. The content contract must come first.

## 5. Design principles

1. **Decision-first, not data-first.** Lead with the call, the crux, and the
   ask. The run state belongs in the audit drawer.
2. **BLUF.** Bottom line up front: recommendation, confidence and reason,
   conditions, owner, next decision.
3. **Progressive disclosure.** 30 seconds / 5 minutes / 30 minutes; each layer
   has a different job.
4. **Evidence chain, not assertion.** Every top claim links to a D-ID, evidence,
   and a source/hash or a computed formula/input. No orphan claim.
5. **Adversarial transparency.** Dissent, red-team kill criteria, and
   unresolved gaps are first-class, not footnotes.
6. **Calibrated uncertainty.** `low/medium/high` with reasons; thresholds and
   ranges; no fake percentages or single trust score.
7. **Process level is part of the answer.** A quick review is not a decision
   review. Show what this run actually bought: independent panel? PEV?
   source ledger? no research? no peer validation?
8. **Honest refusal.** Show what was not tested, refused, waived, or legacy.
   A screen that is all green is less credible than one that names the one
   unknown that can flip the call.
9. **One read path, no second authority.** The cockpit reads the host
   projection; it never writes a run file, scans `runs/`, or answers HITL.
   The decision is still recorded through the decision ledger.
10. **Human ownership.** The cockpit recommends and explains; the human owns
    the decision. The UI must not imply that the model has decided.

## 6. Proposed v2 information architecture

### Layer 1 — The call (30 seconds)

```text
┌──────────────────────────────────────────────────────────────┐
│ CONDITIONAL GO · confidence: medium-low                     │
│ Launch 12 seats only if B-002 cost closes before signing.   │
│ [What would change this]            [Your call → HITL]      │
├──────────────────────────────────────────────────────────────┤
│ THE CRUX                                                     │
│ B-002 unit cost is missing. Above the contribution-margin    │
│ threshold, the launch is value-destroying. The threshold is  │
│ not computed in this run; that is an open gap, not a footnote.│
│ Evidence: none · Owner: founder · Route: before signature   │
├──────────────────────────────────────────────────────────────┤
│ THE STRONGEST CASE AGAINST                                   │
│ Ops: churn will be higher than the base case. If right,      │
│ runway and payback move enough to change the recommendation. │
├──────────────────────────────────────────────────────────────┤
│ WHY THIS IS CREDIBLE ENOUGH TO DECIDE                        │
│ decision review · 2 ready sources · panel independent ·      │
│ 1 source refused · 1 decision-critical gap                   │
│ [See the audit]                                              │
└──────────────────────────────────────────────────────────────┘
```

The sample copy is **illustrative**; every number/threshold must come from the
run. If the run did not compute a threshold, the UI must say so rather than
invent one.

### Layer 2 — The case (5 minutes)

- **Recommendation and conditions**: what must be true, owner, due, status.
- **Crux**: 1–3 items, each with `why it matters`, `evidence status`,
  `evidence refs`, `falsifier/threshold`, `owner`, `route`.
- **What would change the answer**: variable, current, range, threshold, effect,
  source/formula; "not computed" is a valid state.
- **Case for / case against**: top claims with D-ID/source/status; panel
  per-lens dissent; red-team kill criteria and early signals.
- **What we don't know**: gaps ranked by decision impact, not a count.
- **What we did / refused**: process level, gates, PEV, panel independence,
  sources refused, tests not run.
- **What changed**: iteration diff and changed assumptions (if iteration > 0).

### Layer 3 — The audit (30 minutes)

- Claim → D-ID → evidence → source (locator, hash, retrieved_at, license,
  readiness, sensitivity) → reviewer/decision.
- Calculation → formula → input B-* → model output.
- Panel verdicts per lens; red-team work; gate log; PEV lanes; iteration
  history; human decision rows; source/plan digests; timestamps.
- Raw IDs are visible here, not in the headline.

### What to remove from the first screen

`phase`, `status`, `schema_version`, `Basis rows`, `pending HITL` enum,
`candidate_disposition`, raw D-ID tables, gate counts as hero metrics. Keep
them in the audit/navigation layer, translated into user language.

### 6.1 DSH surfaces to reuse

DSH already has more UI vocabulary than v1 used. v1 only used a right-sidebar
tab and invented a raw `/bizsim/final` Markdown route. v2 should reuse the
shipped surfaces and components instead of building a parallel shell, file
viewer, or question UI.

| DSH surface / package | Precedent | Role in v2 | Guardrail |
|---|---|---|---|
| `conversation.input.dock` (`ui-conversation`, `ui-goal`) | GoalBar: a compact persistent strip above the composer | **DecisionDock**: readiness, recommendation, one crux, "Open decision" | Low in the composer stack; no full memo; dismiss/compact when no run |
| `sidebar.right.pane.tab` + `.title` (`ui-sidebar-right`, current tab) | document preview / text tabs | **Full decision memo + audit** | Keep one tab type; no new shell route |
| `sidebar.right.tab.guide` (`ui-sidebar-right`) | Start page capsules | **BizSim Cockpit capsule** | Already landed; keep |
| `conversation.chat.turnTail` (`ui-conversation`, `ui-deliverables`) | changed-files/delivery cards at the end of a turn | Optional **decision snapshot card** after an analysis turn | Defer; don't duplicate the tab |
| `conversation.session.header.actions` (`ui-conversation`) | header actions | Optional compact "Decision" button | Only if the dock is not enough |
| `ui-user-questions` (`conversation.composer`, `userQuestions` projection) | HITL question card + answer path | **Show/link the actual question; never answer** | No second HITL path |
| `ui-deliverables` + `ui-sidebar-documentpreview` / `sidebarRight.openResource` | delivery cards open files in the right sidebar preview | **Open FINAL in the existing preview** | No custom file viewer; `/bizsim/final` is a fallback for tests/other clients |
| `ui-plan` | plan review card/tab | Pattern for a candidate-plan review link | Don't reimplement plan review |
| `ui-workflow-run` | phase/member disclosure rows | Process-strip disclosure pattern in the tab | Visual pattern only; the run is not a DSH workflow |
| `ui-primitives` | cards, `PathLabel`, tokens | Visual language | Reuse; no bespoke styling system |
| `ui-layout` / `ui-dockkit` | frame/docking | Layout and tab behavior | No shell fork |

Implementation implications:

- The client bundle must add the `dsh.client.inject` edges and slot injections
  for the surfaces it uses (`ui-conversation` for the dock; `ui-deliverables`/
  `ui-sidebar-right` for file preview; `ui-user-questions` if its projection is
  read). Keep `slots`/`sidebarRightTabs`; add `sidebarRight` only where a file
  preview is opened.
- The dock is the **workflow presence**: visible while the user is working,
  not a second full page. The tab is the **depth**; the optional turn-tail card
  is the **after-the-turn summary**. Do not implement all three in the first
  increment.
- Reuse `ui-user-questions` for the actual answer; the cockpit's ask card is a
  read-only summary plus a link. Do not add an inline answer control.
- Reuse the document preview for FINAL; do not add a second Markdown renderer
  or file viewer.
- Vendor is read-only; these packages are references, not edit targets.

## 7. Content contract — the real fix

The v2 cockpit must render a **decision brief** authored by the Lead, not
invent a narrative from state. Proposed minimum block in `ASSESSMENT.md` (pre-
FINAL) and `FINAL.md` (terminal), with the same shape:

```text
## Decision brief

- recommendation: go | conditional_go | no_go | insufficient_evidence
- confidence: low | medium | high
- confidence_reason: <why this level; what would raise/lower it>
- decision_owner: <role/name>
- decision_deadline: <date or trigger>
- conditions: <condition; owner; due; evidence_ref; status>

### Crux

| crux_id | claim | why_it_matters | evidence_status | evidence_refs | falsifier_or_threshold | owner | route |
|---|---|---|---|---|---|---|---|

### What would change the answer

| variable | current | range | threshold | effect | source_or_formula |
|---|---|---|---|---|---|

### Dissent

| lens | claim | evidence | what_would_resolve | status |
|---|---|---|---|---|

### Your call

- question: <the actual decision question>
- options: <option> — <consequence>; <option> — <consequence>
- recommended: <option>
- next: <what happens after the decision>
```

Rules:

- `recommendation` and `confidence` are required for any run that asks for a
  decision; `insufficient_evidence` is a valid, honest answer.
- Every crux cites at least one D-ID/source **or** says `not_verified` with
  owner/route; no silent unknowns.
- Every `what would change the answer` row names a threshold/effect or says
  `not_computed`; the cockpit must show the latter as a gap.
- Dissent is per lens, preserved verbatim enough to be actionable; a consensus
  label alone is not enough.
- The ask is the human question, not an enum; options carry consequences.
- `FINAL.md` keeps its existing sections but inherits the brief; no duplicate
  competing narrative.
- Panel verdict JSON remains the per-lens source; `PANEL.md` is the chair's
  synthesis, not a replacement.
- Red-team content remains `work/red-team.md`; the brief's countercase names
  the kill criteria/attacked assumptions.

### Decision readiness

A first-class derived state, not `phase`:

- `not_ready`: missing recommendation, crux, or ask. The cockpit shows what is
  missing; no fake memo.
- `ready_with_gaps`: recommendation/crux/falsifier/ask present, but one or more
  decision-critical gaps or unresolved dissent remain. Valid for a
  `quick_review`; the UI must label the process level and not imply a full
  decision review.
- `ready`: brief complete, top claims traceable, dissent resolved or explicitly
  owned, process/provenance present. Valid for a `decision_review`.

The gate checks **structure** (fields present, refs resolve, no placeholders);
the validator/PEV/human review checks **substance** (is this evidence actually
enough? is the reasoning coherent?). Do not automate prose quality.

## 8. Credibility model

Credibility is not a confidence number. It is six inspectable things:

| Source | What it looks like | Anti-pattern |
|---|---|---|
| Traceability | claim → D-ID → evidence → source/hash; calculation → formula → input | a bare number with no chain |
| Adversarialism | independent panel, red team, dissent, PEV, kill criteria | "consensus: conditional" |
| Calibration | low/medium/high + reasons; ranges/thresholds; missing vs conflicting | "confidence 87%" |
| Provenance | iteration, source set/digest, reviewer, time, license | undated report |
| Refusal | what we could not verify, refused, waived, did not test | all-green dashboard |
| Process level | quick vs decision review; panel/PEV actually run | same UI for every run |

The most credible sentence on the screen should be: **"We could not verify
B-002; here is how it changes the answer."**

A useful external anchor: ICD 203 separates likelihood from confidence and
requires sourcing, alternative analysis, and customer relevance — not a single
"trust" number. [ICD 203](https://apps.dtic.mil/sti/trecms/pdf/AD1090501.pdf)

## 9. Provoking the user to think

The cockpit should ask **decision-shaped questions**, not "any questions?".
Two or three per screen, tied to the crux/dissent:

- "What evidence would move B-002 from missing to verified?"
- "Ops says churn is higher; which number do you believe, and why?"
- "If the cost threshold is X, do you still launch?"
- "What would make you say no?"
- "Which would you rather own: speed now, or certainty before signing?"
- "Six months later this failed. What is the most likely reason?"

Use counterfactual, trade-off, pre-mortem, and falsifier framing. Show the
**case against** next to the recommendation. Capture the user's rationale and
conditions in the real HITL decision note (the decision ledger), not in a
cockpit text box; the cockpit is read-only. After the decision, show the
recorded rationale and what would reopen it.

## 10. Projection and UI changes

Proposed projection v2 shape (derived from artifacts; no new authority):

```text
Shape, not literal JSON:
{
  "run": {"id", "path", "type", "iteration", "schema", "updated_at"},
  "readiness": "not_ready | ready_with_gaps | ready",
  "decision": {"question", "recommendation", "confidence", "confidence_reason",
               "conditions", "owner", "deadline"},
  "crux": [{"claim", "why", "evidence_status", "refs", "falsifier",
            "threshold", "owner", "route"}],
  "case_for": [{"claim", "d_id", "evidence_grade", "source_refs", "status"}],
  "countercase": {"panel": [...], "red_team": [...], "dissent": [...]},
  "gaps": [{"gap", "impact", "owner", "route", "due"}],
  "process": {"level", "steps": [...], "refusals": [...], "gates": [...]},
  "ask": {"question", "options": [...], "recommended", "hitl_link"},
  "provenance": {"source_digest", "sources", "reviewed_by", "updated_at"},
  "audit": {"dids": [...], "sources": [...], "decisions": [...], "checks": [...]}
}
```

- Read `ASSESSMENT.md`, `FINAL.md`, `panel/PANEL.md` + verdicts,
  `work/red-team.md`, `assessment/DECISIONS.md`, `basis/*`, `scenarios/*`,
  `decisions/DECISIONS.md`, `logs/checks.md`, `state.json`. Read-only.
- **DecisionDock** in `conversation.input.dock` is the primary workflow
  presence; **sidebar tab** is the depth; an optional turn-tail card is
  deferred. One primary surface in the first increment.
- No second narrative: the cockpit renders the brief and links to the audit;
  it does not re-author FINAL.
- The ask card shows the real question + options/consequences and links to the
  existing `ui-user-questions` card/decision; no inline write and no second
  answer path.
- FINAL opens in the existing sidebar document preview/deliverable card; the
  raw `/bizsim/final` route stays as a test/other-client fallback, not the
  primary UI.
- Remove internal vocabulary from Layer 1; keep it in audit.
- Start-page capsule stays (v1 follow-up); no auto-open, no shell fork.
- Responsive, keyboard-accessible, no external network; no image/model calls
  from the client.

## 11. Non-goals

- No write path, no "adjust the Lead" button, no second HITL answer UI.
- No second state file, event store, or authority.
- No trust score / AI confidence percentage.
- No automatic prose-quality grade; no LLM judge in the gate.
- No chat-with-the-Lead in v2; no multi-run browser or comparison.
- No new run schema solely for the UI; the brief is an artifact contract.
- No raw FINAL duplication; no second terminal deliverable.
- No vendor edits, no global DSH change, no shell fork.

## 12. Alternatives and trade-offs

| Alternative | Why not |
|---|---|
| Restyle v1 only | Prettier hollow fields; does not fix credibility |
| Replace cockpit with a FINAL viewer | FINAL may not exist at H2; no pre-decision support |
| One "trust score" | False precision; hides what matters |
| Chat with the Lead | Hard to audit; no stable comparison; later |
| New `decision/brief.json` only | A second machine view can drift; parse the brief block instead |
| One big change (content + UI) | Review risk; UI would land before the contract is stable |
| Make the cockpit write the decision | Violates one authority and one answer path |

## 13. Decomposition

Recommended **two changes**, in order:

1. `decision-brief-minimum` (planned): extend `decision-brief`, `assessment`,
   `expert-panel`; add the brief block to templates, samples, and gates/
   validator checks; add a "hollow FINAL fails decision-ready" test. No UI.
2. `cockpit-decision-surface` (planned): projection v2 + client Layer 1/2/3,
   process strip, ask card, audit drawer; visual probe. Depends on 1.

Optional later: `decision-journal` (HITL rationale, outcome follow-up,
T-008); not in v2.

Why not one: C1 is a content/credibility contract that other consumers
(validator, FINAL, future exports) need; C2 is a view. If C2 lands first, it
will invent a narrative or chase moving fields. If C1 lands alone, the user
still sees v1, but the next UI has something credible to render.

## 验收标准

Content/gate:

- A FINAL/ASSESSMENT with only `Cited B-001.`/placeholder cells is
  `not_ready` and fails the decision-readiness check.
- A brief with recommendation/confidence/conditions/crux/falsifier/dissent/ask
  passes; missing fields name the field.
- Top claims resolve to D-ID/source; a `not_verified` crux carries owner/route.
- A quick review can be `ready_with_gaps`; a decision review cannot claim
  `ready` without its process evidence.

Projection/UI:

- Layer 1 answers the six user questions; a reader can state recommendation,
  crux, confidence reason, and ask in 30 seconds.
- No `phase`/`status`/`schema`/`candidate_disposition` in Layer 1.
- Panel dissent and the strongest countercase are visible before the audit.
- Gaps are ranked by impact, with owner/route; no raw count as hero metric.
- The ask shows options, consequences, and a link to the real decision.
- FINAL link when present; pre-FINAL uses the assessment.
- No write; a read-twice hash test leaves the bundle unchanged.
- Visual probe at reviewed and final states; no console errors; responsive.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; spec-trace proof.

## 15. Risks and open questions

| # | Question | Recommended default |
|---|---|---|
| 1 | Is decision readiness a new gate, or an extension of `assessment`/`final`? | Extend existing gates + validator; avoid a new gate unless the brief needs a new schema. |
| 2 | Where does the brief live? | A `## Decision brief` block in `ASSESSMENT.md` and `FINAL.md`; project parses it; no new file. |
| 3 | Does v2 need a schema bump? | Only if the brief is mandatory for new runs; legacy skips. Prefer conditional v8, not a new state store. |
| 4 | How to prevent checkbox theater? | Structured fields + examples + validator/human review; gates check refs/placeholders, not prose. |
| 5 | Quick review vs decision review | Show process level and readiness; no fake parity; quick review can be `ready_with_gaps`. |
| 6 | Confidence scale | `low/medium/high` + reasons; no percentage. |
| 7 | How much panel detail on Layer 1? | Top dissent + strongest countercase; full per-lens in Layer 2/audit. |
| 8 | Decision note | Only in the real HITL/decision ledger; cockpit links, never writes. |
| 9 | First increment | A static brief prototype from the demo run, reviewed before the gate/UI. |
| 10 | Red-team ownership | Keep `work/red-team.md`; decision-brief references its kill criteria; no new capability unless needed. |
| 11 | Primary UI surface | DecisionDock + sidebar tab in v2; optional turn-tail card later; no header action in v1. |
| 12 | FINAL presentation | Existing file preview/deliverable card; raw `/bizsim/final` only as fallback. |
| 13 | HITL source | Read the `ui-user-questions` projection when available; otherwise show the decision question + a link; never duplicate the answer path. |

Risks:

- Structured fields become a checklist; mitigate with a quality rubric and
  human/validator review, plus a hollow-FINAL negative test.
- The brief duplicates FINAL narrative; mitigate by making FINAL inherit the
  brief and the cockpit link to sections, not re-author.
- Too much on one screen; mitigate with the 30s/5m/30m layers.
- The UI implies more certainty than the evidence; mitigate with calibrated
  language and explicit gaps.
- The cockpit drifts into a second workflow; keep it read-only and HITL-linked.
- Performance/large runs; projection should read only known files and cache
  nothing.

## 16. Review guide

Review checklist:

- [ ] The user job is a decision, not monitoring the run.
- [ ] Layer 1 answers the six questions; nothing internal is in the hero.
- [ ] The content contract is the minimum for a credible brief, not a form.
- [ ] Decision readiness/gates do not become checkbox theater.
- [ ] The two-change split and dependency are right.
- [ ] No second state/event/authority/HITL path, no vendor edit.
- [ ] DSH surfaces/plugins are reused instead of inventing a shell, file viewer,
  or question UI.
- [ ] There is exactly one live cockpit roadmap; closed prerequisites are
  archived and referenced.
- [ ] Acceptance criteria are observable by another agent.
- [ ] Every open question has a workable default.
- [ ] C1 can be implemented from this issue without reading this conversation.

Human reviewer:

- Does §1/§3 describe a real user job, not an internal wish?
- Does §6 answer the six questions, or is it still a dashboard?
- Is §7 the right minimum, or too heavy for a quick review?
- Is the §13 order right (content before UI)?
- Is the DecisionDock/ tab split right, or is one surface enough for v2?
- Which DSH surface in §6.1 is overkill?
- Which default in §15 would you change?

Agent reviewer:

- Are the file/spec references accurate and enough to implement?
- Is the projection schema derivable from current artifacts without a second
  authority?
- Are the acceptance criteria observable and testable?
- Does it violate one state writer / one event source / one HITL path / no
  vendor edits?
- Is there a smaller first increment that still proves the value?

## 17. References

- v1 design: [`docs/design/40-cockpit.md`](../../docs/design/40-cockpit.md)
- v1 spec: [`openspec/specs/cockpit/spec.md`](../../openspec/specs/cockpit/spec.md)
- v1 change: [`_archive/issues/2026-10-22-client-cockpit.md`](../_archive/issues/2026-10-22-client-cockpit.md)
- closed prerequisite: [`_archive/issues/2026-10-23-cockpit-tab-discovery.md`](../_archive/issues/2026-10-23-cockpit-tab-discovery.md)
- Projection: [`src/cockpit/projection.mjs`](../../packages/bizsim-pack/src/cockpit/projection.mjs)
- Client bundle: [`src/client/client.js`](../../packages/bizsim-pack/src/client/client.js)
- Brief/panel specs: [`decision-brief`](../../openspec/specs/decision-brief/spec.md),
  [`assessment`](../../openspec/specs/assessment/spec.md),
  [`expert-panel`](../../openspec/specs/expert-panel/spec.md)
- Templates: [`ASSESSMENT.md`](../../packages/bizsim-pack/workspace/templates/run/assessment/ASSESSMENT.md),
  [`FINAL.template.md`](../../packages/bizsim-pack/workspace/templates/run/deliverables/FINAL.template.md),
  [`red-team.template.md`](../../packages/bizsim-pack/workspace/templates/run/work/red-team.template.md),
  [`verdict.template.json`](../../packages/bizsim-pack/workspace/templates/run/panel/verdict.template.json)
- Evidence: [`2026-10-23-cockpit-v1`](../research/evidence/2026-10-23-cockpit-v1/README.md)
- DSH slots reference: [`vendor/dsh/docs/subsystems/slots.md`](../../vendor/dsh/docs/subsystems/slots.md)
- DSH UI precedents: [`ui-goal`](../../vendor/dsh/packages/client/ui-goal/README.md),
  [`ui-deliverables`](../../vendor/dsh/packages/client/ui-deliverables/README.md),
  [`ui-user-questions`](../../vendor/dsh/packages/client/ui-user-questions/README.md),
  [`ui-plan`](../../vendor/dsh/packages/client/ui-plan/README.md),
  [`ui-workflow-run`](../../vendor/dsh/packages/client/ui-workflow-run/README.md),
  [`ui-sidebar-right`](../../vendor/dsh/packages/client/ui-sidebar-right/README.md),
  [`ui-sidebar-documentpreview`](../../vendor/dsh/packages/client/ui-sidebar-documentpreview/README.md)
- External: [ICD 203 analytic standards](https://apps.dtic.mil/sti/trecms/pdf/AD1090501.pdf)

## Change map

- change_count: 2
- changes: `2026-10-23-decision-brief-minimum` (planned), `2026-10-23-cockpit-decision-surface` (planned)
- why_this_many: content/credibility contract and view/UI are separate review
  gates; the UI depends on the contract.
- not_split_because: one change would couple artifact schema, gates, projection,
  and UI; a UI-first change would invent narrative, and a content-only change
  would leave the user with v1.
- landing_order: 1/2 (content first)

## 落地关联

- change: none yet (planned: `2026-10-23-decision-brief-minimum`, then
  `2026-10-23-cockpit-decision-surface`)
