# Rejected Routes & Architectural Guardrails (`openspec/rejected/`)

> **Constitution for what this repository refuses to build, and why.** Read the
> relevant domain file before designing an issue, bug fix, or OpenSpec change.

## Four-quadrant authority

`openspec/` is the single authority for product contracts, guardrails, and
deferred scope. Each quadrant owns one distinct question — never duplicate a
fact across quadrants or revive a parallel decision ledger under `docs/`:

| Quadrant | Path | Sole question it owns | Must NOT hold |
|---|---|---|---|
| **1. What** | `openspec/specs/<domain>/<cap>/spec.md` | Current externally observable product behavior and runtime fail-closed boundaries | Internal implementation/CSS names, repo lint rules, or why rejected alternatives lost |
| **2. Rejected** | `openspec/rejected/<domain>.md` | Evaluated routes, forbidden seams, eliminated alternatives, concrete failure modes, and reopen conditions (`R-NNN`) | Positive behavior already in `openspec/specs/`, trivial local bugfix alternatives, or vague preferences |
| **3. Deferred** | `openspec/triggers.md` | Intentionally undecided scope, observable reopen signals (`T-NNN`), and interim do-not boundaries | Permanently rejected routes (use `rejected/`), unobservable triggers |
| **4. Cross-cutting** | `CHARTER.md` + `openspec/policies/*.md` | Repo-wide invariants and admission principles spanning all domains | Per-domain technical trade-offs (use `rejected/`) |

Single-change design context lives in `openspec/changes/<id>/design.md` and
freezes at archive. Only durable rejected routes that pass Admission below are
promoted into `openspec/rejected/<domain>.md`.

### Conflict precedence

1. Runtime product behavior: `openspec/specs/` wins. If an Active `R-NNN`
   contradicts a live spec, open a reconciliation change to supersede `R-NNN`.
2. Repo-wide admission & invariants: `CHARTER.md` + `openspec/policies/` win.
3. Architecture routes & forbidden seams: Active `R-NNN` blocks any new design
   from taking that route unless explicitly reopened/superseded.
4. Deferred scope: Active `T-NNN` blocks silent expansion until observed.
5. `docs/` is derived narrative; on conflict, `openspec/` wins.

## Admission

An entry may enter `openspec/rejected/<domain>.md` **only** when all three tests
pass; otherwise leave the rationale in the change's `design.md`:

1. **Trap test**: Would a fresh agent or maintainer six months from now
   plausibly re-propose or stumble into this route without this warning?
2. **Anti-duplication test**: After stripping what `openspec/specs/` and
   `CHARTER.md` already state positively, is the core delta *"why NOT B / why
   never touch X"*? Positive restatements are rejected.
3. **Concrete failure test**: Does `Why` name a verifiable failure (host upgrade
   breakage, second state authority, security/containment escape, silent data
   loss, install/offline failure, budget blow-up) rather than taste?

### Domains, IDs, and budget

- **Domains (6 files, 1:1 gated)**: `platform`, `agent`, `run`, `artifacts`,
  `cockpit` (matching `openspec/CAPABILITIES.md` domains) plus `repo`
  (repository governance, testing, and workflow rules excluded from product
  specs).
- **IDs**: Global monotonic unique `R-001..R-NNN` (`<a id="r-NNN"></a>R-NNN`),
  avoiding collision with run-artifact Decision IDs (`D-*` in
  `assessment/DECISIONS.md`). Entries migrated from the retired
  docs decision ledger note `(Legacy: D<n>)` in `Origin`.
- **Required fields per Active entry**: `Seam`, `Rejected`, `Why`, `Instead`,
  `Reopen when` (observable condition / `T-NNN` / `never: <reason>`), `Origin`
  (archived change ID or authoritative doc; never cite `_backlog/`).
- **Size discipline**: Hard cap **35 KB per domain volume** (warning at 30 KB)
  so one read loads an entire domain's guardrails. Never compress older entries
  to squeeze in new ones; audit Admission instead.

## Reopen & supersede protocol

Active `R-NNN` entries are never silently bypassed or deleted:

1. Verify `Reopen when` (and any linked `T-NNN`) has actually occurred, or
   document why the original failure mode no longer holds.
2. If the route crosses a protected surface (`CHARTER.md`, state semantics,
   human decisions, FINAL provenance, identity/digest versioning, `vendor/dsh`
   boundary, or catalog rebaseline), open a `class: protected` change with
   human `Approval`.
3. Declare `Supersedes: R-NNN` in `design.md` with the new justification.
4. In the same archive commit, move `R-NNN` from `## Active` to the domain's
   `## Superseded` 1-line tombstone table (`| <a id="r-NNN"></a>R-NNN | <route> | superseded by <change-id> (<date>): <reason> |`). IDs are never reused.

## Domain index

- [platform.md](platform.md) — DSH host pin, Cordis contract, packaging, zero-dep distribution, deployment & credentials
- [agent.md](agent.md) — role roster, fixed subagent topology, skill/context budgets, checkpoint asks
- [run.md](run.md) — single state writer, workspace/run-set/session identity, evidence, bounded discovery, product gates
- [artifacts.md](artifacts.md) — Basis/calculator separation, closed formula units, `DECISION.json` single source, brief boundary
- [cockpit.md](cockpit.md) — read-only UI, DSH slot/primitive discipline, client bundling, unified intake entry
- [repo.md](repo.md) — no `notes/` layer, single OpenSpec authority, lane grammar, maintenance faces, gate/baseline honesty
