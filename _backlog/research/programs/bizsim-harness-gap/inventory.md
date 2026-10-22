---
topic: bizsim-harness-gap
intent: concept-by-concept comparison of the old harness and the current repo
---

# Inventory — every gap we found

> Status: research, companion to [project-goals](project-goals.md) and
> [borrowings](borrowings.md). Not an implementation plan.

## Method

- **Sources:** the old harness at `<home>/<old-harness>/<old-harness>`,
  the archived blueprint in this repo, the current product/specs/tests, and
  `<home>/<local-research>` as a presentation/research-structure
  reference.
- **Lens:** product goal → human control → evidence → knowledge/research →
  scenario/plan → runtime/ops → DSH carriers.
- **Disposition:**
  - `landed` — already implemented and gated; do not re-open.
  - `candidate` — a gap promoted to an issue in [_backlog/issues/](../../../issues/); the research label is historical.
  - `decision` — a product/architecture choice; no change until a human decides.
  - `not-copy` — deliberately refused old-harness ceremony.
  - `watch` — real but not worth a card yet; trigger or observe.

## 1. Product and run model

| Area | Old harness | Current | Disposition |
|---|---|---|---|
| Primary input | Immutable `INPUTS` revision + GOAL + optional knowledge + run question | One BP + `RUN.md` question | **Keep BP-first**; GOAL frame fields missing → [human control](../../../issues/2026-10-22-h0-h1-decision-frame.md) |
| Run types | `assessment_only`, `sketch_to_plan`, `plan_finalization`, `execution_retro` | `quick_review`, `stress_test`, `decision_review` | **Decision**: advisory mode and post-FINAL execution/retro are not in the goal; see [project-goals](project-goals.md) |
| Output | FINAL + outcome map + optional execution/retro | FINAL + publish present | **Landed** for decision brief; outcome map is a candidate gap → [D-ID/FINAL](../../../issues/2026-10-22-did-acceptance-and-final-provenance.md) |
| Multi-run | Project Runtime with shared revisions | Flat `runs/<slug>` | **Decision**: [project baseline](../../../issues/2026-10-22-project-baseline-decision.md); do not build before T-006 |
| User profile | `USER_PROFILE.md`, presentation-only | None | **Watch**: useful for language/density, not business meaning |
| Non-BP input | Generic decision question + inputs | BP is first-class | **Keep**: BP-first is a deliberate v1 product choice |

## 2. Human control and state

| Area | Old harness | Current | Disposition |
|---|---|---|---|
| Collaboration graph | H0–H4 + A0–A3, typed nodes | `phase` + `status` + NODES | **Not-copy** the 10-node graph; keep the single phase graph |
| Typed decisions | 6 types, enumerated options, node/digest binding | 4 types, free-text option, H2 phase rule | **Candidate** → [human control](../../../issues/2026-10-22-h0-h1-decision-frame.md) + [artifact binding](../../../issues/2026-10-22-artifact-iteration-binding.md) |
| H0 frame | GOAL v2 + framing row | `RUN.md` partial scope | **Candidate** → [human control](../../../issues/2026-10-22-h0-h1-decision-frame.md) |
| Pre-simulation authorization | H1 binds effective-context digest before A1 | `advance --to simulated` computes `basis_digest` with no human row | **Candidate** → same card (basis authorization) |
| H1 review | H2/H3/H4 explicit | `review_route` not gated | **Candidate** → same card |
| Hard stop | Routed `blocked`/`superseded` | Enum exists, unreachable | **Candidate** → [failure/rerun](../../../issues/2026-10-22-failure-and-rerun-surface.md) |
| Writer | `runtime_commit` with operation ids/recovery | `bsim` + lock + atomic rename + CURRENT | **Landed / not-copy ceremony**; keep `bsim` |
| Workflow event log | Append-only event + recovery | DSH session log | **Not-copy**: DSH log is the event source; do not add a second store |
| Gate log / error identity | 7-column rows + error-code registry + repair specs | 4-column audit rows + free prose | **Watch**: our recompute-on-advance is stronger than a stale PASS; a small code/target field is optional |

## 3. Evidence and Basis

| Area | Old harness | Current | Disposition |
|---|---|---|---|
| Simulation Basis | Generated declared-use ledger, authority/source refs, value grammar | 12-column Markdown + JSON, required fields, route rule | **Landed / stronger**; do not re-open |
| Source identity | `SRC-*` kind/locator/hash/readiness/sensitivity | `source_ref` free text | **Candidate** → [source ledger](../../../issues/2026-10-22-source-ledger-and-handling.md) |
| Safety | public/internal/restricted/secret, no-egress, no subagent | No classification; three presets can fetch | **Candidate** → same source card |
| Coverage | required/useful × available/partial/missing | Per-row gap only | **Candidate** → same source card |
| D-ID | accepted/revised only settle a conclusion | Claim only; no status gate | **Candidate** → [D-ID/FINAL](../../../issues/2026-10-22-did-acceptance-and-final-provenance.md) |
| FINAL provenance | Outcome map, source map, candidate identity | Sections + evidence map + DEC; no outcome map | **Candidate** → same card |
| Freeze | Effective-context digest over input/goal/knowledge/Basis | `bp_sha256` + `basis_digest` over 2 files | **Candidate** → [human control](../../../issues/2026-10-22-h0-h1-decision-frame.md) + [source ledger](../../../issues/2026-10-22-source-ledger-and-handling.md) |
| Untrusted bytes | Web/BP text is data, never instructions | No explicit rule | **Candidate** → source card (three lines in AGENTS/skill) |

## 4. Knowledge and research

| Area | Old harness | Current | Disposition |
|---|---|---|---|
| Knowledge library | Immutable K/KM/SRC revisions, map, coverage, derived extracts | None | **Decision / not-copy full library**; the cheap ports are source identity, readiness, sensitivity (source card) |
| Local knowledge | project revisions + run map + overrides | `input/BP.md` only | **Decision**: only if real private knowledge enters scope; see [project baseline](../../../issues/2026-10-22-project-baseline-decision.md) |
| Bounded web | H0 preview, exact batch, A0 execute, H1 freeze, hashes | Ungoverned `tool-web` on lead/analyst/critic | **Candidate** → [bounded research](../../../issues/2026-10-22-bounded-public-research.md) |
| Research workspace | `research-workspace/<topic>/` with question/plan/topics/findings/evidence/review/final | This program uses the same idea for repo research | **Borrow the organization** (see [borrowings](borrowings.md)); not the deep-research product |
| Dynamic DAG | research DAG / breadth-depth cells | None | **Watch**: only if a real run needs multi-branch research; not now |

## 5. Scenario, candidate, PEV

| Area | Old harness | Current | Disposition |
|---|---|---|---|
| Driver tree / scenarios | base/upside/downside, triggers, owner | Landed; Derived Metrics, base-only reason | **Landed / stronger** |
| Calculator | pure `calc` functions, no mental math | Formula strings only | **Candidate** → [calculator](../../../issues/2026-10-22-deterministic-calculator.md) |
| Candidate minimum | 12 sections, levels, concrete-value rule, content gate | 8 sections, no gate, 4 sections missing | **Candidate** → [candidate minimum](../../../issues/2026-10-22-candidate-plan-minimum.md) |
| Candidate state | sketch/draft/candidate/accepted + source binding | One `PLAN.md`, `active_candidate` string | **Candidate** → [artifact binding](../../../issues/2026-10-22-artifact-iteration-binding.md); no full state machine |
| PEV | Bounded lanes, independent validator, active candidate, latest pass | Landed lanes; scans all candidates; no source binding | **Landed core / candidate binding** |
| Panel | Independent verdicts, dissent | Landed; independence is prose | **Watch**: a trace-based independence check is possible but not carded |

## 6. Runtime, continuation, operations

| Area | Old harness | Current | Disposition |
|---|---|---|---|
| Run identity | `RUN.marker`, `RUN_RECORD`, schema/version | `run_id` = folder basename; no record | **Candidate** → [run identity/index](../../../issues/2026-10-22-run-identity-and-index.md) |
| Index / continuation | project `INDEX.md`, “never guess latest” | Dev-only `checks/audit/runs.mjs`; no `bsim list` | **Candidate** → same card |
| Rerun | archive + increment iteration + route | `iteration` dead; no rerun | **Candidate** → [failure/rerun](../../../issues/2026-10-22-failure-and-rerun-surface.md) |
| Playbooks | 17 route/repair files | One happy-path playbook | **Candidate** for failure/route tables; **not-copy** 17 files |
| Evaluation | gates + acceptance + observations | L0–L4 + probes + e2e | **Landed**; keep the real page path |

## 7. DSH carriers and deep-research borrowings

| Area | Borrow? | Note |
|---|---|---|
| Presets / skills / Agent Team / subagent | **Keep** | Already the DSH-native role model |
| Session log + `bsim trace` | **Keep** | The execution event source; do not add a workflow event log |
| Real page e2e + CDP probe | **Keep** | Ahead of the old harness; fix the fresh-build blocker separately |
| Research workspace structure | **Borrow** | topic subdir, question/plan/topics/findings/evidence/review/final, template, index |
| Research frontmatter / index contract | **Borrow** | `topic` + `intent`; one index; topic subdirs |
| Dynamic research DAG / breadth-depth cells | **Watch** | Only if a run needs multi-branch research |
| Deep-research presets/client/pack | **Refuse** | Different product; do not import its runtime |
| Project map / run driver presentation | **Borrow lightly** | A `bsim list` + a project/run map can serve; no new runtime |

## 8. Summary

- **Landed and should not be re-opened:** Basis field semantics, scenario
  derived/base-only, FINAL headings/DEC, trace provenance, H2 phase, panel
  content, source-file safety in init/check, e2e page path.
- **Promoted issues:** 11 (ten technical + one product-scope decision) in
  [_backlog/issues/](../../../issues/); see the [program README](README.md) and
  [sequencing](sequencing.md).
- **Decisions:** product goal/execution/retro (project-goals), project baseline
  (candidate card 10).
- **Not-copy:** H/A 10-node graph, 7-column gate log, operation ids/recovery,
  freshness table, full knowledge library, multi-tenant project runtime,
  15-field FINAL metadata, 17 playbooks, error-code registry, 10×7 stage matrix.
- **Watch:** panel/validator independence evidence, gate error identity, user
  profile, cockpit, npm publish, dynamic research DAG.

The point is not to close every row. It is to make the **missing** explicit, so
we can promote one candidate at a time without losing the rest.
