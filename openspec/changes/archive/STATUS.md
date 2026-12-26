# Archive status — history, not current authority

> Read this first. `openspec/specs/` is the current contract. This directory is a
> dated record of what each change concluded when it landed; a later decision may
> replace a clause here without editing the archived text. When this file and
> `openspec/specs/` disagree, the specs win.

## How to read an archived change

- “New runs are vN” is an era fact, not a current rule. The current run schema is
  v12; the pack supports v7..v12.
- A change with `Removed: 0` can still have been superseded by a later change.
- Do not copy an archived requirement into a new proposal. Cite the current spec.
- Do not edit an archived conclusion. Add a row here or a banner on the affected
  proposal instead; the conclusion stays as landed.

## Run-schema eras

| Era | Landed | Representative change | What it added |
|---|---|---|---|
| v1 | 2026-10-22 | `2026-10-22-run-record-and-index` | write-once identity record and schema version |
| v2 | 2026-10-22 | `2026-10-22-source-ledger-and-handling` | source ledger and `SRC-*` ids |
| v3 | 2026-10-22 | `2026-10-22-human-control-gates` | H0/H1/H2 human gates |
| v4 | 2026-10-22 | `2026-10-22-artifact-iteration-binding` | iteration and digest headers |
| v5 | 2026-10-22 | `2026-10-22-assessment-did-settlement` | D-ID settlement rule |
| v6 | 2026-10-22 | `2026-10-22-deterministic-calculator` | formula registry and calculator |
| v7 | 2026-10-22 | `2026-10-22-candidate-plan-minimum` | candidate plan levels |
| v8 | 2026-10-23 | `2026-10-23-on-demand-artifacts` | phase-aware init and structure |
| v9 | 2026-10-23 | `2026-10-23-decision-brief-minimum` | authored `DECISION.json` and rendered brief |
| v10 | 2026-10-25 | `2026-10-25-case-portability` | pack identity, relocatable entry, `closed_unpublished` |
| v11 | 2026-11-12 | `2026-11-12-bilingual-run-language` | delivery language and closed-enum run posture (`frame/GOAL.md`) |
| v12 | 2026-12-13 | `2026-12-13-simulation-method-registry-and-host-service` | simulation method declaration (`state.simulation`) and 3-layer method registry |

`v1..v6` are historical contracts; `v7..v12` remain in the support range. The
era table is a reading aid, not a second compatibility table.

## Superseded or amended

The successor column is the authority to follow. “What no longer holds” names the
part that was replaced; the surviving conclusion is still useful provenance.

| Change | Status | Superseded / amended by | What no longer holds | What still holds |
|---|---|---|---|---|
| `2026-10-22-acceptance-satisfiable` | partial | R-023; `artifacts/decision-brief` | FINAL only at `validated`/`closed` | final gate requires the H2 disposition; FINAL is allowed from `reviewed` |
| `2026-10-22-client-cockpit` | partial | R-037, R-042; `cockpit/ui` | one right-sidebar tab as the whole cockpit surface | one projection, no browser scan, no write path |
| `2026-10-22-gate-contract-run-protocol` | partial | `run/protocol`; `2026-10-30-bizsim-question-checkpoints` | trace “BizSim Lead persona”; no-candidate H2 folded into H1 | gate provenance and phase checks |
| `2026-10-22-gate-spec-conformance` | partial | `artifacts/scenarios` | base plus alternative is always required | open-gaps and top-strengths fixes |
| `2026-10-22-human-control-gates` | partial | `2026-10-30-bizsim-question-checkpoints`; `run/protocol` | H0 seeding, Basis Ask, and no-candidate H2 as landed | H0/H1/H2 decision rows |
| `2026-10-22-publish-requires-present` | partial | R-021; `run/evidence` | log-only evidence; unset `DSH_HOME` fails | close → present → publish |
| `2026-10-23-agent-navigation` | partial | `2026-10-30-bizsim-question-checkpoints`; `run/protocol` | init seeds a pending question and H0 always replaces it | compass, entry skill, bounded entry |
| `2026-10-23-bilingual-locale` | partial | `2026-11-12-bilingual-default-locale`; R-005; `platform/host-boundary` | mutating user/profile locale files or calling `setLocale` (`2026-11-12-bilingual-default-locale` restored `locale.preference: zh` strictly as a bundle composition base) | Chinese copy with English identifiers; bundle-level default base overridable by profile/user settings |
| `2026-10-23-case-workspace-view` | partial | R-045; `cockpit/ui` | no cockpit cases home | case language and manual derived index |
| `2026-10-23-decision-brief-minimum` | partial | v10 (`2026-10-25-case-portability`) | new runs use `run_schema_version: 9` | v9 brief, render, readiness boundary |
| `2026-10-24-legacy-runs-core` | partial | `2026-10-30-bizsim-question-checkpoints`; `run/legacy` | legacy H0 without explicit confirmation | legacy gate skip and no-migration |
| `2026-10-25-case-portability` | partial | R-028; `run/lifecycle` | digest match as the compatibility unit | v10 identity, relocatable entry, `closed_unpublished` |
| `2026-10-25-cockpit-process` | partial | `2026-10-28-executive-cockpit`; R-042 | process tab renders gate names/results in the main list | process document, no answer control |
| `2026-10-25-run-gates-2` | partial | R-021; `run/evidence` | log-only publish evidence | failure ledger and trace gate |
| `2026-10-25-run-protocol-slim-brief` | partial | v10 (`2026-10-25-case-portability`) | new runs use v9 | current-only brief requirement |
| `2026-10-25-standalone-bootstrap` | partial | R-009; `platform/deployment` | default case root `<home>/cases` | isolated home/profile, doctor, data outside pack |
| `2026-10-27-session-evidence-adapter` | amended | R-021; `2026-10-28-streaming-session-log` | receipt-preferred wording (not the adapter) | v3/v4 adapter, no prompt-prose trace |
| `2026-10-29-new-simulation-entry` | partial | R-039; `2026-10-30-case-entry-integrity` | cleanup could remove a winner's completed case | route, entry UI, `not_ready` state |
| `2026-11-13-h0-bind-order` | amended | closeout evidence correction | the live bind was tool-call seq 130 with `--id` (seq 129 is the assistant message); the evidence class is accepted-contract consistency + controlled observation | the cwd-before-bind order and the unchanged attach proof |
| `2026-11-13-session-binding-ownership` | amended | `2026-11-13-session-open-view`; R-020 | opening a linked case is no longer a bind request; it uses `mode: view` | the owner guard, idempotent repeat, and auto-link refusal |

Rows marked “partial” keep a current contribution. Do not discard the whole
change just because one clause moved.

## Load-bearing history — do not move

These records are the only explanation of a current behavior or boundary. A
future cleanup may relabel them, but must keep them discoverable. Sealed records
archived outside the working-tree hot window remain indexed in
[ledger.json](ledger.json) ([INDEX.md](INDEX.md) lists sealed epochs) and
readable via `pnpm openspec:history <id>`.

- `2026-10-28-publish-evidence-authority` — log-first reconciliation, `seq`/`call_id`, `receipt-only`.
- `2026-10-27-case-compat-and-migration` — `accept-pack`, `migrate-case`, behavior vs asset identity.
- `2026-10-27-portable-present-evidence` — receipt fields and moved-case rationale.
- `2026-10-29-new-simulation-entry` + `2026-10-30-case-entry-integrity` — the create-route contract.
- `2026-10-30-bizsim-question-checkpoints` — which H0/Basis/H2 clauses it rewrote.
- `2026-10-30-bizsim-candidate-pev` — the confirmed-set, per-candidate PEV history, retry cap, and aggregate gate ([R-023](../../rejected/run.md#r-023)).
- `2026-10-28-executive-cockpit` — why the process tab hides gate detail.
- `2026-10-25-cockpit-surface` — token-only stylesheet rule ([R-042](../../rejected/cockpit.md#r-042)).
- `2026-10-22-host-boundary-vendor-mode` — why the old “no submodule” rule was removed.
- `2026-10-26-pack-conformance` — the DSH FAQ 24 conformance lines.

## Current-spec debt (resolved 2026-11-30, R-048)

The historical merge debt previously listed here was settled in full by the
2026-11-30 Controlled Rebaseline (`2026-11-30-openspec-specs-controlled-rebaseline`,
[R-048](../../rejected/repo.md#r-048)), which rebaselined `openspec/specs/` from
13 flat directories (327 requirements) to 5 domains / 17 nested capabilities
(138 requirements, zero legacy ratchets, `v0..v6` dead clauses and 7 non-product
requirements removed):

| Historical flat path | Current nested path(s) |
|---|---|
| `host-boundary` | `platform/host-boundary` |
| `distribution` | `platform/distribution` (+ model-visible rules → `agent/orchestration`) |
| `deployment` | `platform/deployment` (+ credential inheritance → `platform/host-boundary`) |
| `run-protocol` | `run/protocol`, `run/lifecycle`, `run/evidence`, `agent/orchestration`, `artifacts/scenarios` |
| `run-gates` | `run/gates` (+ panel lenses → `artifacts/expert-panel`; 5 repo lint/tsc rules evicted to `CHARTER.md`) |
| `legacy-runs` | `run/legacy` |
| `simulation-basis` | `artifacts/basis` |
| `scenario-model` | `artifacts/scenarios` |
| `assessment` | `artifacts/assessment` |
| `candidate-plan` | `artifacts/candidate-plan` |
| `expert-panel` | `artifacts/expert-panel` |
| `decision-brief` | `artifacts/decision-brief` |
| `cockpit` | `cockpit/projection`, `cockpit/ui` |

Historical archive directories remain frozen under their original flat paths;
`removedRequirementErrors` safely skips paths retired or moved by the 2026-11-30
controlled rebaseline ([R-048](../../rejected/repo.md#r-048)).

### 2026-12-26 Controlled Rebaseline (20 capabilities)

`openspec-specs-20cap-rebaseline` executed a zero-runtime-change `T-028`
controlled rebaseline from 17 to 20 nested capabilities (179 → 164 requirements,
all `<= 13/25`):

| Previous location | New owner |
|---|---|
| `platform/host-boundary` (runtime tools/guards/anchor/breaker/receipt/zero-approval) | `platform/host-runtime` |
| `platform/host-boundary` (6 `cordis.patch.yml` defaults) + `platform/deployment` #14 | `platform/host-boundary` (2 consolidated bundle-default requirements) |
| `cockpit/ui` (18 requirements, retired) | `cockpit/workspace-ui` (7), `cockpit/live-ui` (5), `cockpit/decision-ui` (6) |
| `artifacts/basis` #9 (restricted shell fence) | `platform/host-runtime` (folded into `ctx.tools.guard()`) |
| `run/gates` #14 (simulation method registry & v12 declaration) | `artifacts/scenarios` |
| `run/protocol` #18 (case move writer lock) | `run/lifecycle` (folded into archive/restore/purge) |
| `cockpit/projection` #12; `run/protocol` #5–#13; `agent/orchestration` #6, #10 | folded in place without dropping scenarios |

If this file and a current spec disagree, the spec wins. If an Active `R-NNN`
in `openspec/rejected/` and a live spec disagree, `openspec/specs/` wins; open
a reconciliation change to supersede `R-NNN` or amend the spec rather than
choosing one silently.
