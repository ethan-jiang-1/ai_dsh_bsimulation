# Proposal: openspec-rejected-constitution-and-migration

## Why

The repository's decision ledger ([docs/reference/decisions.md](../../../docs/reference/decisions.md), 15,337 B against a 15,360 B warning ceiling) has collapsed into a 40-character telegraphic routing index that forces authors to compress older decisions whenever a new row is added, while creating a dual-source split with `openspec/`. Empirical audit ([_backlog/research/2026-12-04-adr-thickness-and-guardrails/README.md](../../../_backlog/research/2026-12-04-adr-thickness-and-guardrails/README.md)) shows 119/153 historical `D-*` rows already point into `openspec/`, 13/13 sampled product-level external `D-*` rules already live normatively in `openspec/specs/`, and 42/51 non-bug changes since 2026-11-16 skipped `decisions.md` entirely, leaving high-value rejected routes buried in 462 archived `design.md` files.

`openspec/specs/` deliberately expresses only *what the product does* (plus runtime fail-closed boundaries) and forbids architecture alternatives or repo lint rationale. Adding a dedicated `openspec/rejected/` quadrant alongside `specs/`, `policies/`, and `triggers.md` closes the four-quadrant single authority inside `openspec/` and allows atomic retirement of `docs/reference/decisions.md`, `docs/reference/decision-homes.md`, and `checks/gates/ledger-routing.mjs`.

## 可观察断言

- 入口: `pnpm verify --strict-warnings`, `pnpm test`, `pnpm openspec:check`, and `openspec validate --all --strict`
- 看到: `openspec/rejected/` holds the six domain rejected-route volumes (`platform`, `agent`, `run`, `artifacts`, `cockpit`, `repo`) plus its constitution `README.md`; the `rejected` gate enforces 1:1 domain parity, unique monotonic `R-NNN` IDs, six-field entry shape, <= 35 KB per domain cap, and absence of retired `docs/reference/decisions.md` / `decision-homes.md`; all gates and contract tests pass with zero warnings.
- 反例: Re-creating `docs/reference/decisions.md`, omitting a domain file, duplicating an `R-NNN` ID, leaving a required field empty/placeholder, or exceeding the 35 KB domain cap makes the `rejected` gate go red (proven by `tests/checks/gates/<rejected>.test.mjs`).

## What Changes

- Establish the four-quadrant single-authority constitution inside `openspec/` (`specs/` What, `rejected/` Rejected routes & forbidden seams, `triggers.md` Deferred, `policies/` + `CHARTER.md` cross-cutting invariants) and add `openspec/rejected/` (`README.md` + 6 domain files) using global monotonic `R-NNN` IDs (`<= 35 KB` per domain volume).
- Distill historical `D1..D153` (graduating positive product/repo rules to their existing owners without duplication), the 16 retired anti-examples, and load-bearing unindexed archive `Alternatives` (2026-11-16..2026-12-04) into the 6 domain `openspec/rejected/<domain>.md` volumes.
- Replace `checks/gates/ledger-routing.mjs` with a single `rejected` gate in `GATE_LIST` (extracting shared `splitLedgerRow` into `checks/gates/lib.mjs`), update `checks/gates/archive-status.mjs`, `checks/gates/openspec.mjs` (`x-schema-rev: 4` `protected` `Approval.rejected_impact`, keeping v1/v2/v3 frozen archives compatible), `checks/gates/docs-links.mjs` (exempting dated `CHANGELOG.md` historical ledger paths), `checks/gates/surface.mjs` (`RETIRED_PREFIXES`), `checks/terms.mjs`, `tools/openspec/archive-index.mjs`, and `tools/openspec/archive-change.mjs`.
- Atomically retire `docs/reference/decisions.md` and `docs/reference/decision-homes.md`, register redirects in `docs/reference/surface-redirects.md`, sync all constitution/navigation carriers (`CHARTER.md`, `AGENTS.md`, `CONTEXT-MAP.md`, `docs/`, `openspec/`, `_backlog/`), update `STATUS.md` & `INDEX.md`, and update contract/gate test suites plus `checks/test/suite-census.json`.
- 明确不做：No changes to shipped runtime code or presets/scaffold under `packages/bizsim-pack/**`; no `_backlog` / `openspec:new` / `design.md` workflow guardrail hooks yet (deferred to Change 2 `openspec-rejected-workflow-guardrails`); no rewriting of frozen archived change directories (`openspec/changes/archive/2026-*`).

## Capabilities

### New Capabilities

- none: governance/tooling-only change (`skip_specs: true`), zero observable product runtime behavior change.

### Modified Capabilities

- none: `openspec/specs/` stays untouched; only repository governance, gates, docs, and OpenSpec control-plane carriers change.

## Impact

- Owner files: `openspec/rejected/<domain>.md`, `checks/gates/lib.mjs`, `checks/gates/index.mjs`, `checks/gates/openspec.mjs`, `checks/gates/archive-status.mjs`, `checks/gates/surface.mjs`, `checks/gates/docs-links.mjs`, `checks/terms.mjs`, `tools/openspec/archive-index.mjs`, `tools/openspec/archive-change.mjs`, `CHARTER.md`, `AGENTS.md`, `CONTEXT-MAP.md`, `docs/`, `openspec/`, `_backlog/`, `tests/contracts/`, `tests/checks/`, `tests/lib/cockpit/retired-entry-carrier.e2e.mjs`, `checks/test/suite-census.json`.
- Compatibility: Historical v1/v2/v3 archived changes (including 16 archived `protected` proposals citing `Approval.decision_id: D<n>`) remain frozen and valid; `openspec validate --all --strict` stays green because `@fission-ai/openspec` only scans `openspec/specs/**/spec.md`, `openspec/changes/`, `openspec/schemas/`, and `openspec/config.yaml`.
- Acceptance: AC1–AC5 and AC8 of `_backlog/issues/2026-12-04-openspec-rejected-and-retire-decisions.md` verified by `pnpm verify --strict-warnings`, `pnpm test`, `pnpm openspec:check`, `pnpm openspec:audit`, and `openspec validate --all --strict`.

## Decomposition

- source_issue: `2026-12-04-openspec-rejected-and-retire-decisions`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: 2 sequential governance changes at distinct approval and dependency boundaries: Change 1 (`class: protected`) atomically establishes `openspec/rejected/`, updates the constitution and gates, and retires `docs/reference/decisions.md` (zero dual-source window); Change 2 (`class: contract`) adds pre-action `_backlog` / `openspec` workflow guardrails and read-only query tooling atop the landed corpus.
- not_split_because: Establishing `openspec/rejected/` and retiring `docs/reference/decisions.md` must land atomically to avoid a split-brain dual-ledger state; updating gates, redirects, and contract tests is one indivisible cutover.
- landing_order: 1/2 `openspec-rejected-constitution-and-migration` -> 2/2 `openspec-rejected-workflow-guardrails`

## Change Focus

- primary owner: `openspec/rejected/` and `checks/gates/`
- seam: gate
- bounded question: How to establish a single-authority `openspec/rejected/` layer with strict admission/supersession gates and atomically retire `docs/reference/decisions.md` without breaking frozen archives or `@fission-ai/openspec`?
- adjacent contracts: `CHARTER.md`, `openspec/CAPABILITIES.md`, `openspec/policies/simple-reliable-control.md`, `openspec/changes/archive/STATUS.md`, `docs/reference/surface-redirects.md`
- evidence seam: `pnpm verify --strict-warnings`, `pnpm test` (`tests/checks/gates/*.test.mjs`, `tests/contracts/*.spec.mjs`), `pnpm openspec:check`, `pnpm openspec:audit`, `openspec validate --all --strict`
- not in scope: `packages/bizsim-pack/**` runtime code; `probes/analyze/` query CLI and `new-change.mjs` / `backlog:move` / `design.md` workflow hooks (Change 2)
- triggered policies: `openspec/policies/simple-reliable-control.md`, `openspec/policies/evidence-and-claims.md`

## Approval

- approver: human: user
- date: 2026-12-04
- decision: approved
- conditions: Establish `openspec/rejected/` four-quadrant single authority, retire `docs/reference/decisions.md` and `decision-homes.md` atomically with zero dual maintenance, preserve frozen archive compatibility, and verify full gates/tests before closeout.
- decision_id: D152

## Routing

- class: protected
- single home: `openspec/rejected/` and `checks/gates/`
- discovery entry: `openspec/AGENTS.md` and `AGENTS.md`
- earliest capture layer: `checks/gates/` unit/gate tests (`tests/checks/gates/`) and `pnpm verify`
