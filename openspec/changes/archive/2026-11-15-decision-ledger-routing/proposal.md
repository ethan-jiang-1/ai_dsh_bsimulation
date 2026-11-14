# Proposal: decision-ledger-routing

## Why

`docs/decisions.md` is 64,630 bytes (D1–D139). A fresh read exceeds the 46,080-byte
tool-read ceiling, 102 decision cells are longer than 160 characters, 40 rows
carry a fifth cell that GFM drops, 12 rows are already void or superseded while
still sitting in the live table, and 44 rows have no resolvable link. Four tools
hand-parse the table with four different regexes, so splitting it without one
parser would break the change gate, the STATUS audit, the archive index, and the
contract tests at once. The trigger is a session that cannot read the index in
one call and cannot tell which rows still bind.

## 可观察断言

- 入口: `pnpm verify:fast` (the `ledger-routing` gate) plus one plain read of `docs/decisions.md`.
- 看到: `## Active decisions` and `## Superseded / Void` are the only decision tables; every row is three cells with `<a id="dN"></a>DN` and a link that resolves in the tree; a fifth pipe, a 161st character, or a missing home turns the gate red.
- 反例: add an unescaped `|` to any decision row or delete its markdown link; `pnpm verify:fast` must fail at `ledger-routing`.

## What Changes

- Add `checks/gates/ledger-routing.mjs`: one exported `parseDecisionLedger(text)`, one gate that enforces the two three-column tables, `<a id="dN"></a>DN` per row, ≤160-character cells, a resolvable relative link per row, a successor anchor (or `void:`) per retired row, contiguous D-ids, and the file byte cap; wire it into `GATE_LIST`.
- Teach `checks/gates/docs-links.mjs` to collect `<a id="...">` anchors so `#dN` links resolve; a broken `#d999` goes red.
- Switch `checks/gates/openspec.mjs` (active rows only), `checks/openspec/status-audit.mjs` (both tables), and `checks/openspec/archive-index.mjs` (both tables, related Ds sorted numerically) to the shared parser; replace the single-table contract tests.
- Rewrite `docs/decisions.md` into the two tables: 12 retired rows move to `## Superseded / Void`; the 44 unlinked rows get a real home, after any unique negative knowledge moves to its owner page; the tail prose patches are deleted.
- Record the write rule in `openspec/AGENTS.md`, `openspec/config.yaml`, `openspec/schemas/bizsim/schema.yaml`, and the proposal template.
- 明确不做：no `notes/` directory; no product runtime, capability spec, or archived change body changes; no second ledger or generated copy.

## Capabilities

### New Capabilities

- none: this is a docs/tooling gate change with `skip_specs: true`; no product behavior changes.

### Modified Capabilities

- none: the owner is the repository gate plus its contract tests, not a capability spec.

## Impact

- Owner files: `docs/decisions.md`, `checks/gates/ledger-routing.mjs`, `checks/gates/index.mjs`, `checks/gates/docs-links.mjs`, `checks/gates/openspec.mjs`, `checks/openspec/status-audit.mjs`, `checks/openspec/archive-index.mjs`, `tests/checks/ledger-routing.test.mjs`, `tests/contracts/doc-contract.spec.mjs`, `tests/contracts/doc-structure.spec.mjs`, `docs/design/60-intent-carriers.md`, `docs/design/70-feedback-and-traces.md`, `docs/design/80-case-data.md`, `docs/guides/63-dev-environment.md`, `openspec/AGENTS.md`, `openspec/config.yaml`, `openspec/schemas/bizsim/schema.yaml`, `openspec/schemas/bizsim/templates/proposal.md`, `openspec/changes/archive/INDEX.md`.
- Compatibility: docs and dev gates only; no runtime state, archived change body, or published artifact changes.
- Acceptance: `pnpm verify:fast`, `pnpm test:spec`, `pnpm test:checks`, and `pnpm openspec:check` are green; the new gate has a red→green negative suite.

## Decomposition

- source_issue: `2026-11-14-decision-ledger-routing`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: the table shape, the shared parser, the new gate, and the consumers are one contract: changing the data alone breaks the old single-table tests, and changing the parser alone leaves the old table unreadable.
- not_split_because: a split leaves an intermediate red tree (old contract tests versus new table, or two parsers over the same file) and the whole path never touches product runtime code.
- landing_order: decision-ledger-routing

## Change Focus

- primary owner: `docs/decisions.md` plus `checks/gates/ledger-routing.mjs`
- seam: gate
- bounded question: can the ledger be read in one look and every row resolve, with one parser feeding every consumer?
- adjacent contracts: `docs-links` anchor resolution, `Approval.decision_id` in the change gate, and generated `openspec/changes/archive/INDEX.md`.
- evidence seam: `ledger-routing` gate plus its negative tests, the two doc contract suites, and a real `pnpm verify:fast` run.
- not in scope: product runtime, capability specs, archived change bodies, and a notes layer.
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface; this changes a repository gate and documentation, not product state, FINAL provenance, identity, digests, or the vendor boundary.

## Routing

- class: contract
- single home: `docs/decisions.md` for the route; `checks/gates/ledger-routing.mjs` for the parser
- discovery entry: `pnpm verify:fast` failure names `ledger-routing`; `docs/00-index.md` routes the ledger
- earliest capture layer: issue card → change design; a ledger row is written at landing
