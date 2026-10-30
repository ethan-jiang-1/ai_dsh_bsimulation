# Issue: Cockpit v2 — from run status monitor to decision surface

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 0. Review brief

This is the **program index** for cockpit v2. The live detail is in three cards:

- [Decision experience](2026-10-23-decision-experience.md) — the one to review
  first: moments, two surfaces, the ask card, copy, states.
- [Decision brief contract](../_archive/issues/2026-10-23-decision-brief-contract.md) — C1: the
  machine source, required depth, readiness, gates, skills.
- [Projection and surfaces](../_archive/issues/2026-10-23-cockpit-projection-ui.md) — C2: the host
  projection and the two client renderings.

The problem, the root cause, and the principles are below; the decisions are in
§7. The pre-decision review is on file:
[decision-surface review](../research/2026-10-23-cockpit-v2-decision-surface-review/2026-10-23-cockpit-v2-decision-surface-review.md)
— verdict "revise, do not graduate". The prototype that tested the brief and the
two cold reads:
[C0 brief prototype](../research/2026-10-23-cockpit-c0-brief-prototype/2026-10-23-cockpit-c0-brief-prototype.md).

The review's blocking findings were closed on 2026-10-23 by the three cards and
D29–D31; the verdict line is the pre-decision record, not the current state. The
landing order is in §9.1.

What would make me reject a proposal at any of the three cards: a restyle, a
"trust score", a second writer/HITL path, a gate that judges prose quality, or a
shell fork.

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

v1 Start page with the cockpit capsule (local screenshot, not committed)

v1 cockpit: pending HITL (local screenshot, not committed)

v1 cockpit: FINAL exists (local screenshot, not committed)

These screenshots are kept under
[`_backlog/_archive/research/2026-10-23-cockpit-v1/`](../research/2026-10-23-cockpit-v1/observation.md).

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
| this program | `推敲中` | three cards: experience, brief contract, projection/UI; the only live roadmap |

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

## 6. Where the detail lives

This card is the program index. Each axis has one owner:

| Axis | Card | Change |
|---|---|---|
| The experience: moments, two surfaces, the ask card, copy, states | [Decision experience](2026-10-23-decision-experience.md) | 0 (design input) |
| The artifact: `DECISION.json`, required depth, readiness, gates, skills | [Decision brief contract](../_archive/issues/2026-10-23-decision-brief-contract.md) | `2026-10-23-decision-brief-minimum` |
| The implementation: projection v2, sidebar, `Decision` view, liveness | [Projection and surfaces](../_archive/issues/2026-10-23-cockpit-projection-ui.md) | `2026-10-23-cockpit-decision-surface` |

The prototype that tested the brief shape and the two cold reads:
[C0 brief prototype](../research/2026-10-23-cockpit-c0-brief-prototype/2026-10-23-cockpit-c0-brief-prototype.md).
The v1 evidence stays at
[`2026-10-23-cockpit-v1`](../research/2026-10-23-cockpit-v1/observation.md).

The earlier full draft of this card (its old §6–§18) held the IA, the content
contract, the projection, and the decisions. They moved, not disappeared: the
experience and surface detail is in the experience card, the artifact and gate
detail is in the contract card, and the projection/client detail is in the
implementation card. The review snapshot keeps the pre-decision reasoning:
[decision-surface review](../research/2026-10-23-cockpit-v2-decision-surface-review/2026-10-23-cockpit-v2-decision-surface-review.md).

## 7. Decisions at a glance

- **Two surfaces, one projection** — a compact sidebar `Brief` and a full-width
  `Decision` view; one client store, two renderers; no dock, no audit drawer.
  D29.
- **One machine source** — `assessment/DECISION.json` renders the brief into
  ASSESSMENT/FINAL; the projection and gates read the JSON, not tables. D30.
- **One human ask** — for a run without candidates, H1 and H2 are one card; the
  Lead records both rows from the answer. The candidate path keeps a second ask.
  D31.
- **No cross-run preference in v2** — within-run `DP-*` only; T-010 is the
  re-open trigger.
- **Required depth, not one shape** — the same brief at three depths by run
  type; readiness is `completeness × evidence × judgments`, with
  brief-`legacy` for v8 and earlier (v8 is the current on-demand boundary).

C0 result: the five-block brief is readable (two readers, 6/6, both chose the
recorded C2), but not yet `ready` — draft D-IDs, no PEV-A, fixture decisions.
The failures were precision (units, scales, derived counts, provenance, codes),
and they are C1's requirements. The full result and transcripts:
[C0 brief prototype](../research/2026-10-23-cockpit-c0-brief-prototype/2026-10-23-cockpit-c0-brief-prototype.md).

## 8. Program non-goals

- No second writer, event store, or authority; no new run schema solely for the
  UI.
- No second HITL answer path; the cockpit never answers.
- No trust score or confidence percentage.
- No dock or audit drawer in v2; no second file viewer or Markdown renderer.
- No cross-run profile or hidden preference tracking.
- No chat-with-the-Lead inside the surface; no multi-run browser.
- No vendor edits, no global DSH change, no shell fork.

## 9. Program decomposition

C0 is done (the prototype and the cold read). The program is two changes:

1. `2026-10-23-decision-brief-minimum` — the [contract](../_archive/issues/2026-10-23-decision-brief-contract.md).
2. `2026-10-23-cockpit-decision-surface` — the [implementation](../_archive/issues/2026-10-23-cockpit-projection-ui.md).

The [experience](2026-10-23-decision-experience.md) is a zero-change design
input to both. C0 stays a research step, not a change. The deferred items (dock,
audit drawer, turn-tail, cross-run profile) need their own issues if they
survive.

## 9.1 Landing order

Dependency-driven, not calendar-driven. Rows 0–2 are the critical path; rows 3–5
are parallel or trigger-gated and may run alongside. Each gate is a hard
condition.

| # | Item | Kind | Enters when | Exits when |
|---|---|---|---|---|
| 0 | This review: settle the experience defaults; human approves C1's L2 scope and the two-change map | review | now | the three cards are `已完备` and the approval is in C1's proposal |
| 1 | [`2026-10-23-decision-brief-minimum`](../_archive/issues/2026-10-23-decision-brief-contract.md) (v9) | change | C1 approval | the change archives; C1's card records `## 落地关联` (`毕业门: 已过` was set in the change-creation commit) |
| 2 | [`2026-10-23-cockpit-decision-surface`](../_archive/issues/2026-10-23-cockpit-projection-ui.md) | change | change 1 archived; C2 approval (L3) | the change archives; C2's card records `## 落地关联` (`毕业门: 已过` was set in the change-creation commit) |
| 3 | T-004 real BP run | trigger | change 1 or 2 archived, and a real BP + human reviewer are available | a `decision_review` reaches `closed`; evidence dated; trigger resolved |
| 4 | `sample-2` H1 adjudication | human decision | a named human is ready | the decision is recorded in `runs/sample-2`; card closes |
| 5 | T-013 workspace home | trigger | C2 lands and a user must choose among cases | a new issue/change; never a cockpit root scan |

Reasons:

- **C1 before C2.** C2 reads `DECISION.json` and the readiness function; a
  UI-first order would invent the brief in the client, which is the root cause
  this program exists to fix.
- **T-004 does not block C1 or C2.** It is the only external validation, but it
  needs a real BP and a human. Run it as soon as both exist: after C1 it tests
  the brief before the UI hardens and can supply a real v9 fixture; after C2 it
  also exercises the cockpit. Do not stall C2 waiting for it, and do not use it
  as a substitute for C1's committed fixtures.
- **sample-2 is parallel.** It is a human adjudication of an existing run, not a
  repository behavior change; it shares no files with C1/C2.
- **The experience is a gate, not a landing.** It closes as `已结` with
  `change: none` after both changes cite it; it opens no change.
- **T-013 stays after C2.** Its trigger names C2's no-root-scan contract as a
  precondition; it needs a new issue, not a scope expansion of C2.
- **Trigger scan is part of each archive.** `pnpm backlog:move` prints the active
  trigger ids; record why each does not fire. T-004 and T-013 are the ones this
  program is expected to move; T-002 is fired and T-015 is resolved.

If C1's change grows past one reviewable contract, the method says split at a
capability or independent-landing boundary, not by file. The one-change map holds
only while the schema, gate, renderer, and producer land together.

## 10. Program risks

- **Checkbox theater** — the gate checks shape; the validator, PEV, and human
  review check substance. C1's negative fixtures are the mitigation.
- **Two surfaces drift** — one projection, one store, one brief model; the
  compact view is a subset. A test that both render the same call is the
  mitigation.
- **The UI implies more certainty than the evidence** — the instrument block and
  the explicit gaps are the mitigation.
- **The memo becomes the product** — the decision is made in the ask card; the
  view is the case, not a destination.
- **The run is too thin to brief** — `sample-1` was writable; `sample-3`
  was not. Readiness and `legacy` must say so instead of inventing.

## 11. Pre-decision review guide (history)

This checklist records what a reviewer had to check before the changes; it is not
outstanding work. The experience card was reviewed first, its open questions now
carry defaults, and the blocking findings were closed by the three cards and
D29–D31 (see §0). The current gate is human approval of the two change scopes
(§9.1), not another design review.

Program-level check:

- [ ] One live cockpit roadmap; the three cards own distinct axes.
- [ ] No second state/event/authority/HITL path; no vendor edit.
- [ ] The experience answers the six questions at 30s/5m.
- [ ] The contract's matrix cannot pass a hollow brief.
- [ ] The implementation reuses the native surfaces; no shell fork.
- [ ] C0's findings are in C1's scope.
- [ ] Every open question has a workable default.

## 验收标准

- The three cards are linked here and each carries its own acceptance criteria.
- C0's cold read passes (two readers, 6/6, the recorded call).
- C1's four hollow fixtures fail with a named field; `sample-1`'s shape passes.
- C2's read-twice hash, liveness, degraded-projection, dark/`zh-CN`, and
  keyboard checks pass.
- No second state/event/authority/HITL path; no vendor edit; one live roadmap.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## 12. References

- Experience: [decision experience](2026-10-23-decision-experience.md)
- Contract: [decision brief contract](../_archive/issues/2026-10-23-decision-brief-contract.md)
- Implementation: [projection and surfaces](../_archive/issues/2026-10-23-cockpit-projection-ui.md)
- C0: [brief prototype](../research/2026-10-23-cockpit-c0-brief-prototype/2026-10-23-cockpit-c0-brief-prototype.md)
- Review: [decision-surface review](../research/2026-10-23-cockpit-v2-decision-surface-review/2026-10-23-cockpit-v2-decision-surface-review.md)
- v1 evidence: [2026-10-23-cockpit-v1](../research/2026-10-23-cockpit-v1/observation.md)
- v1 design/spec: [40-cockpit](../../docs/design/40-cockpit.md), [cockpit spec](../../openspec/specs/cockpit/spec.md)
- Projection/client: [projection.mjs](../../packages/bizsim-pack/src/cockpit/projection.mjs), [client.js](../../packages/bizsim-pack/src/client/client.js)
- Brief/panel specs: [decision-brief](../../openspec/specs/decision-brief/spec.md), [assessment](../../openspec/specs/assessment/spec.md), [expert-panel](../../openspec/specs/expert-panel/spec.md)
- Decisions: D20 (flat runs), D28 (transport), D29–D31 (v2) in [decisions.md](../../docs/decisions.md)
- DSH: [slots](../../vendor/dsh/docs/subsystems/slots.md), [ui-trajectory](../../vendor/dsh/packages/client/ui-trajectory/README.md), [ui-conversation](../../vendor/dsh/packages/client/ui-conversation/README.md), [ui-user-questions](../../vendor/dsh/packages/client/ui-user-questions/README.md), [ui-sidebar-right](../../vendor/dsh/packages/client/ui-sidebar-right/README.md)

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

- change: `2026-10-23-decision-brief-minimum` (archived 2026-10-23);
  `2026-10-23-cockpit-decision-surface` (archived 2026-10-23)
- verification: C1 `pnpm test` 318/318; C2 322/322; `pnpm verify` 9/9;
  `pnpm openspec:check` PASS. C2's live projection route and page mount were
  observed; the full cockpit surface matrix is a recorded deviation.
- triggers: T-004 still needs a real BP + human reviewer; T-013 waits for a real
  cases-home need. T-002 fired and T-015 resolved; no other trigger fired.
