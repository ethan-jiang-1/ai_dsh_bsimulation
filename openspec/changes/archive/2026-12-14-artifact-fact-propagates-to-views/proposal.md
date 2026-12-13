# Proposal: artifact-fact-propagates-to-views

## Why

Thirteen defects share one contract: **a consumer derives from the artifact's authoritative fact, never from a hardcoded assumption**. The gate that reads a fixed column, the validator called with fewer inputs than the gate, the rewriter with a narrower grammar than its reader, the path that re-anchors, the cockpit that treats a directory as absent, the audit that trusts an agent-written row, the client that collapses every failure into one sentence — each invented a proxy for a fact it already had.

- BUG-757 `final` reads the D-ID status from `cells[6]`; a legal column reorder closes on a rejected judgment.
- BUG-758 `structure` reads `CURRENT.md` with fence-blind regexes; a fenced decoy hides a forged visible compass.
- BUG-759 `bsim pack` calls `validateBrief` without `state`; the page renders clean for a brief the gate rejects.
- BUG-760 the brief gate has no non-regular-file branch; a `FINAL.md` directory passes.
- BUG-761 `final` re-anchors an absolute evidence path under the case; a decoy passes.
- BUG-764 `migrate-case` rewrites only the canonical label spelling the gate also accepts.
- BUG-766 an unbroken token in a case title blows the Cases grid open.
- BUG-769 an unreadable `runs/` renders the empty state.
- BUG-770 the intake rail reads artifact presence, not the recorded H0 decision.
- BUG-775 one failure line names its rule id twice.
- BUG-776 a `FINAL.md` directory reads as "pending close" with no degraded state.
- BUG-777 every cockpit failure collapses to "retry later" and shows raw parser text.
- BUG-778 the CLI surfaces raw errno and parser text without naming the artifact.

## 可观察断言

- 入口: `bsim check <case> --gate <name>` over a real case, `bsim pack`, `bsim status`, and the cockpit projection/Cases surface a manager opens.
- 看到: every gate and derived view resolves its fact from the artifact itself — the header names a column, the grammar hides fenced text, the validator gets the gate's inputs, a non-regular deliverable is refused by every consumer, an evidence path is case-relative, the rewriter shares the reader's grammar, a failure names one rule and one artifact with a repair hint, and a list cannot be widened by one token.
- 反例: restoring each card's hunk makes its named case fail (see the per-card `## 红绿证据`).

## What Changes

- One column authority (`registerColumn`/`registerTable` in `document.ts`) used by assessment, final, and the rewriter.
- One grammar authority for `CURRENT.md`, the panel label, and the brief region.
- One availability predicate for `FINAL.md` across gate, writer, pack, projection, and process.
- One failure identity from `read.ts` through the gate, the CLI, and the client.
- 明确不做：no new gate, no spec delta (every member conforms to an existing requirement).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/document.ts`, `packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/lib/gates/brief.ts`, `packages/bizsim-pack/src/lib/gates/structure.ts`, `packages/bizsim-pack/src/lib/pack.ts`, `packages/bizsim-pack/scripts/bsim/commands/migrate.ts`, `packages/bizsim-pack/src/lib/state.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `packages/bizsim-pack/src/cockpit/process.ts`, `packages/bizsim-pack/src/client/contract/cases.ts`, `packages/bizsim-pack/lib/client.js`.
- Compatibility: diagnostics change wording; a `FINAL.md` directory is now refused everywhere; no artifact format moves.
- Acceptance: the thirteen named regressions; `pnpm test` and `pnpm verify` green.

## Decomposition

- source_issue: `BUG-760-brief-directory-final`
- change_count: 1
- this_change: none
- carried_issues: `BUG-757-final-status-positional`, `BUG-758-structure-compass-fenced-shadow`, `BUG-759-pack-brief-state-omitted`, `BUG-761-final-absolute-evidence`, `BUG-764-migrate-panel-label`, `BUG-766-cases-long-token-overflow`, `BUG-769-unreadable-runs-empty`, `BUG-770-intake-rail-confirmed`, `BUG-775-gate-diagnostics-duplicated`, `BUG-776-cockpit-final-projection-directory`, `BUG-777-cockpit-error-text`, `BUG-778-cli-raw-diagnostics`
- why_this_many: one contract — every consumer derives from the artifact's authoritative fact, never from a hardcoded assumption (column index, spelling, fence blindness, file existence, raw parser text, viewport).
- not_split_because: the same twelve owner files carry every member, and each split would have to re-agree with the others on the same fact.
- landing_order: 3/4

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/document.ts` (column + grammar authority) with `src/lib/read.ts` (artifact identity)
- seam: gate
- bounded question: which consumer re-implements a fact the artifact already states?
- adjacent contracts: `run/gates` (grammar, containment), `artifacts/decision-brief` (pack), `cockpit/projection` (failure codes)
- evidence seam: the real gate entry (`runGate`) over a real case, plus the in-process cockpit projection and the client contract seam
- not in scope: new gates, receipt signing, `vendor/dsh`
- triggered policies: `openspec/policies/human-decision-boundaries.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/document.ts` (columns + grammar) and `src/lib/read.ts` (artifact identity)
- discovery entry: `bsim check --gate <name>`; `bsim pack`; the cockpit projection
- earliest capture layer: the in-process gate check over a real case
