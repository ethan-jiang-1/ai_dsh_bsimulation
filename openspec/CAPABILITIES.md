# Capabilities — how to choose one, and how to create one

> The one entry for two questions every change author answers: which existing
> capability owns this behavior, and how to create one when nothing does.
> Reachable from the root [AGENTS.md](../AGENTS.md) entry chain in one hop.

## The model in one sentence

A capability is a slice of externally observable product behavior that can
evolve independently. Its path (`<domain>/<capability>`) is the only hard
identity across discovery, validation, delta specs, and archive.
`openspec/specs/` is the normative source of truth for current behavior; this
page is navigation only. On conflict, main specs win and this page is updated
in the same change.

## Decision flow for a new change

1. **No observable behavior change** (docs, tooling, tests, wording)? Do not
   pick a capability; set `skip_specs: true` and stop here.
2. Otherwise run **two-step discovery** — do not guess paths:
   - Read the Capability Catalog below, or run `openspec list --specs --json`.
   - For each candidate, run `openspec show "<id>" --type spec --json
     --no-scenarios` to check its Purpose and requirement titles; open full
     blocks only for capabilities you will modify (`openspec show "<id>"
     --type spec`).
3. An existing capability owns the behavior? **Reuse the exact path** — open a
   change with a delta under that path (MODIFIED/ADDED), never a near-duplicate.
4. No owner anywhere? Follow [Creating a capability](#creating-a-capability).
5. Boundary unclear between two capabilities? Stop and return to the card;
   splitting is a controlled rebaseline, not a discovery shortcut.

## Creating a capability

Create one only when no current owner exists, and only when all four positive
signals hold:

- **Observable**: it names externally observable behavior a person or program
  can see, not an internal module or file.
- **Independently evolvable**: its requirements can be added to, tightened, or
  retired without forcing edits inside another capability's requirements.
- **Independently verified**: it has its own acceptance means — a test, gate,
  or human observation that fails on its own when the behavior breaks.
- **Independently worth discovering**: an agent scanning the catalog benefits
  from the row existing; if a row would only restate its parent's Purpose, the
  behavior belongs there.

Naming and placement:

- Path is `<domain>/<capability>` in kebab-case; name the domain concept, not
  the implementation, and never a junk-drawer name ("misc", "utils",
  "general"): a name that cannot say what it refuses invites drift.
- Domains today: `platform`, `agent`, `run`, `artifacts`, `cockpit` (matching
  `openspec/rejected/` product domains 1:1, plus `repo`). A new domain needs
  the same four signals at domain scale and a matching `openspec/rejected/<domain>.md`
  — it is a controlled rebaseline of the catalog's shape.

Mechanics, in the same change:

- The change directory carries `specs/<domain>/<capability>/spec.md` with a
  `## Purpose` block (50+ characters stating what the capability owns **and
  refuses**) plus its ADDED requirements; `pnpm openspec:new` creates the
  directory, the delta lives at the same relative path, and archive creates
  `openspec/specs/<domain>/<capability>/spec.md`.
- The catalog row below is added in the same change — `pnpm verify`
  (`process` gate) enforces 1:1 parity with `openspec/specs/` (plus active
  deltas), so a missing row fails verification.
- `docs/reference/spec-trace.md` gains one proof row per added requirement.

## Capability Catalog

| Capability | Domain | Purpose (what it owns) | Keywords | Not in scope (boundary) |
|---|---|---|---|---|
| `platform/host-boundary` | platform | DSH pin, public packages, Cordis plugin contract, session link, receipts, credentials, host traces | cordis, vendor, receipt, logger, credentials, default-workspace | CLI ops, release tarball |
| `platform/distribution` | platform | Pack manifest, bounded host engine range, reproducible tarball, install surface, handoff, market index | tarball, manifest, engines, market-index, handoff, packIdentity | Local profile/workspace CLI ops, preset orchestration |
| `platform/deployment` | platform | Isolated DSH home, workspace/run-set resolver, setup/doctor/start/clean/uninstall, CLI guards | home, workspace, setup, doctor, start, clean, uninstall, archive | Release packaging, Cordis host hooks |
| `agent/orchestration` | agent | DSH model-visible plane: 5 role presets, tool faces, ordering, byte budgets, Lead skills, H0–H2 cards, durable goal | presets, skills, scaffold, byte-ceiling, goal, subagent, language | Deterministic `state.json` writer, gate algorithms |
| `run/protocol` | run | Phase state machine, sole atomic `state.json` writer, BP/Basis freeze, H0/Basis/H1/H2 decisions, research batch, compass, posture | state.json, advance, decide, H0/H1/H2, block, feedback, research, posture | Export/archive/rerun lifecycle, session logs, gate internals |
| `run/lifecycle` | run | Write-once `RUN_RECORD.md`, atomic rerun, run-set list/index, pack accept/migrate, relocatable entry, export/import, archive/restore/purge, contained I/O | rerun, list, index, migrate-case, export, import, archive, purge | Phase transitions, human decision ledgers |
| `run/evidence` | run | Iteration/digest binding, PEV confirmed set, `closed_unpublished` → present → publish, session-log adapter, trace projection, frozen summary, trajectory diagnosis | publish, present, session-log, trace, trajectory, iteration | Gate pass/fail checks (`run/gates`) |
| `run/gates` | run | Product `bsim check` gates, failure audit ledger, PEV/trace/pack/brief/structure gates, G1–G21 grammar, contained reads, manual drift | bsim check, pev, grammar, G1-G21, drift, CURRENT.md | Repo-side AST linters / typecheck (`CHARTER.md`) |
| `run/legacy` | run | Explicit no-migration compatibility for supported older schemas (`v7`/`v8`) and unversioned legacy runs (retire via `retire_capabilities: true` as floor rises) | v7, v8, legacy skip, root shims, pre-brief FINAL | Dead schemas `< SUPPORTED_SCHEMA_MIN` |
| `artifacts/basis` | artifacts | Declared-use Basis ledger, `SRC-*` source ledger, sensitivity, restricted shell fence, H0 frame refs, Basis digest | BASIS, SRC-*, frame_ref, restricted, digest | Public research approval workflow |
| `artifacts/scenarios` | artifacts | Base/alternative scenario matrix, closed deterministic formula registry, `bsim calc` numeric validation | scenarios, formula_ref, calc, derived-metrics | Basis rows themselves |
| `artifacts/assessment` | artifacts | `D-*` judgment register and settled-evidence rules | D-ID, settled, reviewer, assessment | Final brief rendering |
| `artifacts/candidate-plan` | artifacts | Candidate `PLAN.md` level matrix (`draft`/`candidate`) and required minimum sections | plan_level, candidates, PLAN.md | Candidate confirmation/retry decisions |
| `artifacts/expert-panel` | artifacts | Independent expert panel rubric, distinct structured verdicts, chair dissent preservation | rubric, lens, verdict, dissent, PANEL.md | Subagent spawning mechanics |
| `artifacts/decision-brief` | artifacts | Sole terminal `FINAL.md`, `DECISION.json` single source, derived readiness, grammar-safe rendering, atomic brief commit, `bsim pack` | FINAL, DECISION.json, brief, readiness, pack | Cockpit UI rendering |
| `cockpit/projection` | cockpit | Host read-only HTTP projections (`/bizsim/projection`, `detail=process`/`studio`, `FINAL` route, workspace run-settings, default-workspace switch) | projection, process, studio, run-settings, default-workspace | Browser UI components and client state |
| `cockpit/ui` | cockpit | Browser Web UI: unified right-sidebar tab, Cases hub, Decision Studio/What-If, Expert Room, Quickstart, ambient slots, bilingual copy, responsive layout, Cordis client | sidebar, cases, studio, expert-room, quickstart, i18n, responsive | Case file writes, React/CSS internals |

`pnpm verify` (`process` gate) checks 1:1 parity between this table and
`openspec/specs/` (plus active deltas): adding or retiring a capability without
updating this table fails verification.

## Daily iteration vs controlled rebaseline

- **Daily iteration (stable path)**: add, modify, remove, or rename requirements
  inside an existing capability via delta + `archive`. Retiring an obsolete
  capability uses `REMOVED` on its last requirement plus `retire_capabilities: true`
  in `.openspec.yaml`.
- **Structural migration (controlled rebaseline)**: splitting, merging, or
  moving capability paths is **never** a side effect of a feature delta because
  OpenSpec has no capability-level `RENAMED`. Execute it as one dedicated
  `class: protected` change (with human `Approval` and independent review)
  following this 9-step checklist:
  1. map every old capability path and requirement to its target (`KEEP`/`FOLD`/`MOVE`/`EVICT`);
  2. confirm zero active changes touch old or target paths (archive, cancel, or freeze them first);
  3. audit current main specs against shipped code and `presets/` (incl. `presets/*/skills/`) + `scaffold/` rather than historical deltas;
  4. rebuild `openspec/specs/` cleanly in git as one structural baseline (no runtime code changes mixed in);
  5. migrate or discard any remaining active deltas to the new paths;
  6. sync this Capability Catalog, `docs/reference/spec-trace.md`, `CHARTER.md`, `docs/`, and contract tests;
  7. verify `openspec list --specs --json` contains only the intended target identities;
  8. run `openspec validate --specs --strict`, `pnpm openspec:check`, `pnpm verify`, and `pnpm test`;
  9. update `openspec/rejected/` (if a new domain or rejected layout route was established) + `openspec/changes/archive/STATUS.md` and pass human `review: user` before resuming ordinary changes.

## Runtime enforcement vs human maintenance

Two contracts keep this page true, at different strengths:

- **Hard, enforced by gates**: a change's delta spec must live at
  `openspec/changes/<id>/specs/<capability>/spec.md` — the same relative path
  that archive merges into `openspec/specs/`; the `process` gate fails any
  catalog row without a spec (and any spec without a row), and
  `openspec validate --strict` fails a delta whose requirement blocks are
  malformed.
- **Soft, kept by review**: the proposal's `Capabilities` section naming the
  owner is a human/agent judgment; the `process` gate and change review verify
  it points at a real path, but only review catches a technically-valid row
  that mis-owns the behavior.
