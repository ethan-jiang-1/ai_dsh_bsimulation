# Proposal: 2026-10-30-openspec-status-audit

## Why

`openspec/changes/archive/STATUS.md` now carries the archive's reading map: run-schema eras, superseded/amended changes, process-only records, and load-bearing history. Nothing checks it. A new archive can leave the map stale, a renamed change can leave a dead name, and a missing banner or process-only row is invisible until a reader notices. `pnpm openspec:check` already checks the generated INDEX and archived closeout boxes; the hand-written map is the remaining unverified surface.

## What Changes

- Add `checks/openspec/status-audit.mjs`: every change named in STATUS.md resolves; every superseded/amended row has a proposal banner and every banner has a row; the process-only list equals the archived changes with no spec delta; every successor D-id resolves in `docs/decisions.md`; every relative link in STATUS.md resolves.
- Wire the audit into `pnpm openspec:check` and print an actionable reminder from `archive-change` when a closeout leaves the map stale.
- Add the missing proposal banners to the seven archived changes STATUS.md marks partial/amended, so the banner and table are one set.
- Add the STATUS step to the archive closeout guidance in `openspec/config.yaml`, `docs/guides/60-dev-loop.md`, and `_backlog/methods/issues-to-openspec.md`.
- 明确不做：不改 `openspec/specs/` 或产品行为；不把 STATUS.md 改成生成文件；不新增运行时 gate、state 字段、spec capability 或第二个 archive 地图。

## Capabilities

### New Capabilities

- none: this is a tooling and documentation change; `.openspec.yaml` sets `skip_specs: true`.

### Modified Capabilities

- none: no requirement-level behavior changes; `openspec/specs/` remains unchanged.

## Impact

- Owner files: `checks/openspec/status-audit.mjs`, `checks/gates/openspec.mjs`, `checks/openspec/archive-change.mjs`, `openspec/config.yaml`, `docs/guides/60-dev-loop.md`, `_backlog/methods/issues-to-openspec.md`, seven archived proposals, `openspec/changes/archive/STATUS.md`, `docs/decisions.md`, `tests/checks/status-audit.test.mjs`.
- Compatibility: no runtime or spec change; archived conclusions gain a banner only; the gate gains one structural check; STATUS.md stays hand-written.
- Acceptance: `pnpm openspec:check`, `pnpm verify`, and the keyless test pass; the test proves a missing change, an orphan banner, a missing process-only row, and a missing successor decision each fail; the repository STATUS.md passes.

## Decomposition

- source_issue: `2026-10-30-openspec-authority-reconciliation`
- change_count: 8
- this_change: 1/8
- carried_issues: none
- why_this_many: the map must be enforceable before the seven spec reconciliation changes archive into it; this is the one tooling change in an eight-change card.
- not_split_because: one audit module, one gate call, one closeout reminder, and one test share the same boundary; splitting them would create a second map owner.
- landing_order: `2026-10-30-openspec-status-audit` first, then the seven reconciliation changes in the issue's Change map.

## Change Focus

- primary owner: `checks/openspec/status-audit.mjs`
- seam: gate
- bounded question: how does the hand-written archive map stay tied to the archive and the decision ledger without becoming a second generated authority?
- adjacent contracts: `checks/openspec/archive-index.mjs` generates INDEX.md; `checks/gates/openspec.mjs` runs the repository gate; `openspec/schemas/bizsim/` owns the change shape; `docs/decisions.md` owns D-lines.
- evidence seam: `tests/checks/status-audit.test.mjs` proves each failure mode, and `pnpm openspec:check` runs the audit against the real archive.
- not in scope: generating STATUS.md, editing specs or behavior, and changing archive conclusions beyond the missing banner.
- triggered policies: `openspec/policies/simple-reliable-control.md` (one map owner, no second authority); `openspec/policies/evidence-and-claims.md` (the check must be shown to fail).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/openspec/status-audit.mjs`
- discovery entry: `pnpm openspec:check`; archived map links from `openspec/changes/archive/README.md` and `docs/00-index.md`
- earliest capture layer: change archive closeout
