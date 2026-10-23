# Decision ledger (D-*)

> Read when: you need the one-line index of durable decisions.

One line per durable decision. Rationale lives in the linked change design or
`_backlog/research/`; this page is an index, not a second authority.

| ID | Decision | Date | Why / where |
|---|---|---|---|
| D1 | DSH is the skeleton; vendor/dsh is a pinned submodule (`dsh-v0.2.1-rc.2`) | 2026-10-21 | Own runtime; `.gitmodules` + gitlink; see `vendor/README.md` |
| D2 | One publish unit: `packages/bizsim-pack` | 2026-10-21 | Ecosystem norm; split only on a second consumer |
| D3 | Lean roster: lead / analyst / critic / panelist / validator; Finance optional | 2026-10-21 | Presets only for authority/context/tool-face boundaries |
| D4 | Agent Teams is the main channel for full runs; panel and validator are one-shot subagents | 2026-10-21 | Team for collaboration; isolation for independence; partial evidence: [g8 agent-team](../_backlog/_archive/research/evidence/2026-10-22-g8-agent-team-partial.md) |
| D5 | PEV v2: PEV-A assessment lane + PEV-C candidate lane; no `main_agent_roles` self-validation | 2026-10-21 | Old PEV was candidate-only and could self-certify |
| D6 | No `notes/` layer and no `_backlog/plans/`; methods live in `_backlog/methods/` | 2026-10-21 | Fewer carriers; issue → change via `issues-to-openspec` |
| D7 | `bsim` is the only product state writer; product gates and dev gates are separate | 2026-10-21 | One state source; no self-reported green |
| D8 | Deterministic calculator is a separate model layer from Simulation Basis | 2026-10-21 | Basis is declared use; calculator outputs are `derived_metric` rows |
| D9 | One issue maps to the fewest OpenSpec changes (0/1/N); capability/landing boundaries decide, not files/tasks | 2026-10-22 | `backlog-change-cardinality`; Change map + Decomposition |
| D10 | Dev/agent runs use isolated `DSH_HOME=runtime/harness-home`; global `~/.dsh` and `3080` are read-only | 2026-10-22 | isolation contract + `dev-isolation` gate; no global installs/writes |
| D11 | Headless H0 answers come only from a run-scoped `human/ANSWERS.json`; H1/H2 stay human | 2026-10-22 | `headless-hitl-answerer`; fail-closed, intake/framed only; [observed](../_backlog/_archive/research/evidence/2026-10-22-headless-hitl-evidence.md) |
| D12 | FINAL is gated on the H2 `candidate_disposition` row, not on a phase; it may exist from `reviewed` | 2026-10-22 | `acceptance-satisfiable`; a phase-only rule could not express a `quick_review` close |
| D13 | `@fission-ai/openspec` is a pinned devDependency; `pnpm openspec:check` runs `validate --all --strict` plus change/card shape | 2026-10-22 | `openspec-flow-automation`; a PATH-only CLI made the bridge unreproducible |
| D14 | H2 `candidate_disposition` is recorded only at `reviewed`/`validated`; a closed run rejects new decisions | 2026-10-22 | `gate-contract-run-protocol`; closes the post-publish status regression |
| D15 | The trace gate requires a completed last turn and a provable `cwd`/preset; it is owned by `run-protocol` | 2026-10-22 | `gate-contract-run-protocol`; moves a design-only gate under the spec |
| D16 | `basis.json` is the machine source: every B-* row has the same full item; a conflict register is a human table, not a second JSON schema | 2026-10-22 | `gate-contract-artifacts`; closes the two-column/opaque-JSON gate hole |
| D17 | Numeric outputs live in `## Derived Metrics`; a base-only matrix needs `no_alternative_reason` | 2026-10-22 | `gate-contract-artifacts`; closes the narrated-number and base-only contradiction |
| D18 | FINAL's human row cites a real `DEC-*`; the panel brief names a `B-*` and a scenario input | 2026-10-22 | `gate-contract-brief-panel`; gates check provenance content, not only headings |
| D19 | The product is brief-only in v1: advisory mode, execution/retro, and non-BP input are non-goals, each with an observable trigger (T-007/T-008/T-009) | 2026-10-23 | `2026-10-22-product-scope-decision`; a second output class needs its own issue, not a hidden mode |
| D20 | Runs stay flat: one `runs/<slug>` is the complete variable set; a new question or a corrected BP is a new run; no project tree until T-006 fires | 2026-10-23 | `2026-10-22-project-baseline-decision`; portability and one lookup beat a second resolution path |
| D21 | The H0 authority is `frame/GOAL.md`; `frame_run confirm`, `basis_authorize approve` with the current digest, and `review_route` guard `framed`, `simulated`, and `closed`/`candidates` | 2026-10-23 | `2026-10-22-human-control-gates`; the phase names alone did not enforce the human checkpoints |
| D22 | Evidence names `source_iteration` and its digest; PEV checks only `active_candidate`; candidate decisions are finite and name a real candidate | 2026-10-23 | `2026-10-22-artifact-iteration-binding`; a stale or unselected lane cannot look current |
| D23 | D-IDs carry settlement status/reviewer/ready evidence; FINAL’s `outcome_kind` matches the disposition and its source-map table cites only settled D-IDs | 2026-10-23 | `2026-10-22-assessment-did-settlement`; a draft/rejected judgment cannot look adopted |
| D24 | Derived Metrics use a closed `formula_ref` registry; `scenarios/model.json` maps inputs to `B-*`; `bsim calc` writes outputs and the gate recomputes | 2026-10-23 | `2026-10-22-deterministic-calculator`; a narrated number is not a computed number |
| D25 | Candidate plans declare `plan_level`; the `plan` gate checks the level matrix and concrete values; `validated` requires it; PEV-C names `PLAN.md` | 2026-10-23 | `2026-10-22-candidate-plan-minimum`; headings without rows are not an executable plan |
| D26 | A block is a human-routed control state; a rerun archives evidence and returns to the material basis; feedback carries a finite route | 2026-10-23 | `2026-10-22-failure-and-rerun-surface`; failure must be routable without faking progress |
| D27 | Public research is one human-approved, exact-URL, fetch-only batch; the host guard enforces it; captured results enter the ledger reference-only until a DEC accepts them | 2026-10-23 | `2026-10-22-bounded-research-batch`; no plan, no fetch; no second HTTP stack |
| D28 | The cockpit is one read-only host projection plus one right-sidebar client tab; the browser never reads `runs/` and the tab has no write path | 2026-10-23 | `2026-10-22-client-cockpit`; observation must not become a second authority |
| D29 | Cockpit v2 renders one read-only projection in two native surfaces: a compact right-sidebar `Brief` tab and a full-width `conversation.view` `Decision` tab | 2026-10-23 | Amends D28's surface, not its transport invariant; no write path; [review](../_backlog/research/reviews/2026-10-23-cockpit-v2-decision-surface-review.md) |
| D30 | The decision brief has one machine source, `assessment/DECISION.json`, rendered into ASSESSMENT/FINAL by `bsim brief --write`; gates and projection read the JSON, not Markdown tables | 2026-10-23 | One source, two renderings; no second terminal deliverable; [issue](../_backlog/issues/2026-10-23-cockpit-v2-decision-surface.md) |
| D31 | For a run without candidates, H1 and H2 are answered by one human ask; the Lead records `review_route` and `candidate_disposition` from that answer | 2026-10-23 | One decision, two records; the candidate path keeps a second ask after PEV-C |
| D32 | A case is the directory: `runs/<slug>/` holds one business question's complete product state; `runs/` is a read-only workspace index, not a state holder; a new question is a new case, a rerun stays in its case, and closed is final (reopen is a separate decision) | 2026-10-23 | Many independent questions, each self-contained in one directory; preserves D20 and the single writer; [note](../_backlog/research/2026-10-23-run-bundle-concept.md) |
| D33 | New case directories use `case-<slug>` (lowercase ASCII kebab-case; the prefix is part of the case id); `_*` stays workspace meta, and legacy run names are not renamed | 2026-10-23 | One glob for live cases, shell-safe, separates product data from meta; zero code change because the slug is the id; [issue](../_backlog/_archive/issues/2026-10-23-case-workspace.md) |
| D34 | The case compass is `CURRENT.md`, derived from state + `RUN.md` + recorded decisions; it carries the question, plain-language status, next action, one route-aware entry skill or none, next gate, and FINAL path; there is no `CASE.md` | 2026-10-23 | One carrier for the agent compass and the human cover; the question is a one-line `RUN.md` identity, not a frame duplicate; [change](../openspec/changes/archive/2026-10-23-agent-navigation/proposal.md) |
| D35 | The case manual is a router plus `reference/`; `NODES.md`, `method-library.md`, and `question-patterns.md` stay as root shims for the v7 gate; the six skill names stay; no generated map | 2026-10-23 | One owner per rule and no migration; the Lead custom skill root has no collision evidence for a prefix; [change](../openspec/changes/archive/2026-10-23-agent-navigation/design.md) |
| D36 | The workspace view labels each directory `case`, keeps `run_id` in `--json`, and keeps `INDEX.md` manual/derived; there is no cockpit cases home or root scan (T-013) | 2026-10-23 | Case is the product word; the cockpit stays one run/no-root-scan; [change](../openspec/changes/archive/2026-10-23-case-workspace-view/proposal.md) |
| D37 | A v8 case starts with L0, the intake frame, run-wide ledgers, and scaffolds; `structure` is phase-aware and the v8 frame checks the H0 question; v7 keeps the old 19-file gate and no migration | 2026-10-23 | Presence is not progress; the content gates own content; [change](../openspec/changes/archive/2026-10-23-on-demand-artifacts/proposal.md) |
| D38 | v9 is the decision-brief boundary: `assessment/DECISION.json` is the only authored brief, rendered into ASSESSMENT/FINAL; a v8 run is current but brief-legacy and is not migrated; the `brief` gate is a floor, not prose grading | 2026-10-23 | One source, three readers (gate, projection, human); v8 stays current for its own contract; [change](../openspec/changes/archive/2026-10-23-decision-brief-minimum/proposal.md) |

## See also

- Where each decision's reasoning lives: [60-intent-carriers](design/60-intent-carriers.md)
- Archived change records: [changes/archive](../openspec/changes/archive/README.md)
