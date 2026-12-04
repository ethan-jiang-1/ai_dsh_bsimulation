# Design

## Context

- Touched plane: repository governance, gates, docs, and OpenSpec control plane only (neither the shipped deterministic pack plane nor the model-visible agent plane under `packages/bizsim-pack/**` is modified).
- Verified upstream `@fission-ai/openspec` 2.1.1 (`node_modules/@fission-ai/openspec/dist/utils/item-discovery.js` and `spec-discovery.js`) scans only `openspec/specs/**/spec.md`, `openspec/changes/`, `openspec/schemas/`, and `openspec/config.yaml`; adding a sibling top-level `openspec/rejected/` directory has zero CLI collision.
- Existing consumers of `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, and `checks/gates/ledger-routing.mjs` span `checks/gates/{index,openspec,archive-status,surface,docs-links}.mjs`, `checks/terms.mjs`, `tools/openspec/{archive-index,archive-change}.mjs`, `CHARTER.md`, `AGENTS.md`, `docs/`, `openspec/`, and contract/gate test suites.
- `checks/gates/surface.mjs` currently imports `splitLedgerRow` from `checks/gates/ledger-routing.mjs` and validates `docs/reference/surface-redirects.md` file replacements against live `package.json` `node` script static import closures (`checks|probes|tools|dev`).

## Goals / Non-Goals

Goals:
1. Establish the four-quadrant single authority inside `openspec/`: `specs/` (What + runtime fail-closed), `rejected/` (Rejected routes, forbidden seams, concrete failure reasons, reopen conditions), `triggers.md` (Deferred / Undecided), `policies/` + `CHARTER.md` (cross-cutting invariants).
2. Populate `openspec/rejected/` (`README.md` constitution + 6 domain files `platform`, `agent`, `run`, `artifacts`, `cockpit`, `repo`) using unique monotonic global IDs `R-001..R-NNN`, strict six-field entry shape (`Seam`, `Rejected`, `Why`, `Instead`, `Reopen when`, `Origin`), `## Scope` / `## Active` / `## Superseded` sections, and a 35 KB per-domain cap.
3. Replace `checks/gates/ledger-routing.mjs` with a single `rejected` gate enforcing 1:1 domain parity with `openspec/CAPABILITIES.md` domains + `repo`, unique contiguous `R-NNN` numbering, required field completeness, non-placeholder values, 35 KB cap, valid `Origin` links (never citing `_backlog/`), and fail-closed ban on resurrecting `docs/reference/decisions.md` or `docs/reference/decision-homes.md`.
4. Atomically retire `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, and `checks/gates/ledger-routing.mjs`, updating `surface-redirects.md`, `STATUS.md`, `INDEX.md`, `archive-status.mjs`, `archive-index.mjs`, `openspec.mjs` (`x-schema-rev: 4` `Approval.rejected_impact`), `docs-links.mjs`, `terms.mjs`, and all active carriers/tests.

Non-Goals:
- Do not duplicate positive product requirements already codified in `openspec/specs/` or positive engineering rules already owned by `CHARTER.md` / `openspec/policies/`.
- Do not touch `packages/bizsim-pack/**` or alter pack digest/tarball artifacts.
- Do not implement `_backlog` / `openspec:new` / `design.md` workflow guardrail hooks or read-only query CLI here (Change 2 owns those).

## Decisions

1. **Top-level `openspec/rejected/` directory with 6 fixed domains (`platform`, `agent`, `run`, `artifacts`, `cockpit`, `repo`)**:
   - Mirrors `openspec/CAPABILITIES.md` domains 1:1 plus `repo` governance (which D150 deliberately excluded from `openspec/specs/`).
   - `openspec/rejected/<README>.md` holds the concise first-screen constitution (four-quadrant authority, precedence, three-question admission bar, entry schema, reopen/supersede protocol).
2. **Global monotonic `R-NNN` IDs (`<a id="r-NNN"></a>R-NNN`)**:
   - Eliminates the long-standing collision between repo `D-*` and run artifact `assessment/DECISIONS.md` `D-*` (`docs/glossary.md`), aligns visually with `T-NNN` (`triggers.md`) and `BUG-NNN`, and stays stable across any future domain rebaseline. Entries distilled from historical `D1..D153` optionally record `(Legacy: D<n>)` in `Origin`.
3. **Single parser & gate (`checks/gates/rejected` replacing `ledger-routing`)**:
   - Move `splitLedgerRow` to `checks/gates/lib.mjs` so `surface.mjs` and the new `rejected` gate share one pure pipe-aware splitter.
   - `parseRejectedVolume` / `loadRejectedCorpus` becomes the sole reader shared by the `rejected` gate, `checks/gates/openspec.mjs`, `checks/gates/archive-status.mjs`, `tools/openspec/archive-index.mjs`, and `tools/openspec/archive-change.mjs`.
   - `checks/gates/surface.mjs` adds `'checks/gates/ledger-routing.mjs'` to `RETIRED_PREFIXES` with a `surface-redirects.md` row pointing to `checks/gates/<rejected>.mjs` (`replaced; run pnpm verify:fast`), whose static import closure reaches it. `docs/reference/decisions.md` and `decision-homes.md` are recorded under a `## Retired document ledgers` note in `surface-redirects.md` and enforced absent by the `rejected` gate.
4. **Seamless `x-schema-rev: 4` `protected` Approval transition**:
   - At birth (v3), Change 1 carries `decision_id: D152` so the live v3 gate stays green.
   - At landing, `checks/gates/openspec.mjs` upgrades `protected` `Approval` validation for `revision >= 4` (and `tools/openspec/new-change.mjs` keeps v3 until Change 2 flips new changes to v4, or Change 1 accepts `rejected_impact` at `revision >= 4` while keeping `decision_id` only for legacy `revision < 4` archived changes without re-grading them). Change 1 upgrades its own `.openspec.yaml` to `x-schema-rev: 4` and replaces `decision_id` with `rejected_impact: R-001..R-NNN` in the landing commit.
5. **Dated `packages/bizsim-pack/CHANGELOG.md` preservation**:
   - `packages/bizsim-pack/CHANGELOG.md` (0.5.5 historical release note) cites `docs/reference/decisions.md` and `decision-homes.md`. Rather than rewriting dated release notes or dirtying `packages/bizsim-pack/`, `checks/gates/docs-links.mjs` exempts only those two retired doc-ledger tokens inside `packages/bizsim-pack/CHANGELOG.md` (any other dead link in `CHANGELOG.md` remains a hard error).
6. **Historical `D1..D153` graduation + load-bearing archive distillation**:
   - Positive product specs and positive repo rules graduate cleanly to their existing owners (`openspec/specs/`, `CHARTER.md`, `openspec/policies/`, `docs/engineering/`).
   - Every genuine rejected route / forbidden seam from `D1..D153` (including `687b7dc7~1` pre-compression rationale and the 16 retired anti-examples) plus high-recurrence unindexed archive `Alternatives` (2026-11-16..2026-12-04) are distilled into the 6 domain files.

## Alternatives

- **Keep `docs/reference/decisions.md` and add 6 thick ADR volumes under `docs/reference/`**: Rejected because 77.8% of `D1..D153` already point into `openspec/` and duplicating `specs/` + `policies/` + `triggers.md` + `design.md` in `docs/` creates guaranteed dual-source drift (violating `simple-reliable-control.md` and `CHARTER.md` §8).
- **Place `REJECTED.md` under `openspec/specs/<domain>/`**: Rejected because `repo` governance has no directory under `openspec/specs/` (evicted by D150) and mixing non-spec files into `specs/` blurs the pure behavioral spec tree.
- **Fold rejected routes into `openspec/policies/`**: Rejected because `policies/` is a compact 6.6 KB high-level admission charter; mixing dozens of concrete technical rejections dilutes cross-cutting principles.
- **Rewrite `packages/bizsim-pack/CHANGELOG.md` 0.5.5 history**: Rejected because editing `packages/bizsim-pack/` alters pack state unnecessarily and rewrites dated release history.

## Risks / Trade-offs

- **Touch surface across 35+ docs/tests**: Risk of missing a stale `decisions.md` reference or `suite-census.json` entry. Mitigation: `docs-links`, `doc-maps`, `surface`, `terms`, `doc-contract`, `doc-structure`, `archive-authority`, `retired-entry-carrier`, and `pnpm test` (`suite-census`) run in full before landing and archiving.
- **Disclosure budget on root entry docs**: `CHARTER.md` (<= 135 lines), `AGENTS.md` (<= 100 lines), `docs/README.md` (<= 130 lines) are strictly line-budgeted by `doc-contract.spec.mjs`. Mitigation: keep edits concise and verify `doc-contract.spec.mjs` stays well inside every budget.
- **Retired vocabulary in rejected entries**: Naming a retired term inside `openspec/rejected/` could trip `checks/terms.mjs` if `openspec/rejected/` were scanned as prose. Mitigation: keep `openspec/rejected/` under `LIVE_DIRS` with standard `term-policy` line markers only on explicit historical-term quotes (or exclude `## Superseded` lines) so active prose never leaks retired jargon while anti-examples remain legible.

## Migration Plan

1. Move `splitLedgerRow` to `checks/gates/lib.mjs`, write `checks/gates/<rejected>.mjs` and its red-first negative tests in `tests/checks/gates/<rejected>.test.mjs`, and register `rejected` in `checks/gates/index.mjs` (removing `ledger-routing`).
2. Create `openspec/rejected/<README>.md` and the 6 domain files (`platform`, `agent`, `run`, `artifacts`, `cockpit`, `repo`) distilled from historical `D1..D153` and recent unindexed archive `Alternatives`.
3. Update `checks/gates/{openspec,archive-status,surface,docs-links}.mjs`, `checks/terms.mjs`, `tools/openspec/{archive-index,archive-change}.mjs`, `openspec/changes/archive/STATUS.md`, and regenerate `INDEX.md`.
4. Atomically delete `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, `checks/gates/ledger-routing.mjs`, and `tests/checks/gates/ledger-routing.test.mjs`; update `docs/reference/surface-redirects.md`, all constitution/navigation docs, tests, and `checks/test/suite-census.json`.
5. Upgrade Change 1's own `.openspec.yaml` to `x-schema-rev: 4` and `Approval` to `rejected_impact: ...`, verify `pnpm verify --strict-warnings`, `pnpm test`, `pnpm openspec:check`, `pnpm openspec:audit`, and `openspec validate --all --strict`.

## Open Questions

none.
