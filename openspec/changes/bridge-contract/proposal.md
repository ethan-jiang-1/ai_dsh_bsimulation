# Proposal: bridge-contract

## Why

The live backlog already uses four states the bridge does not name: a card doing capability discovery (`case-artifacts`, `run-gates`), a card with no owned change (`cockpit-ask-options`), a card with a planned change (`cockpit-surface`, `cockpit-process-view`), and a ready card whose change set is three (`bridge-repair`). Because `checkCardShape` requires a `Change map` on every issue and `change_count` has no "undecided" value, authors write `0` for all four. `backlog:status` then reports a false `0 change(s)`, and `毕业门` is neither required nor enum-checked; a `推敲中` card can open a change.

This change replaces that vocabulary with `pending | 0 | 1 | N`, adds `carried_by` / `carried_issues`, makes the card-to-change link two-way, and moves the crossing check into `new-change` and `checkChangeShape`. It is the second of the three bridge-repair changes; `bridge-closeout` already made the close path reliable.

## What Changes

- Retire `毕业门` and `可关闭` from live cards and the active gate; `backlog:status` derives ready / pending / planned / open / carried / landed.
- Require `## Change map` when `状态: 已完备` or `已结`, optional while `推敲中` / `需要人`.
- `change_count: pending | 0 | 1 | N`:
  - `pending`: no change yet, no names, a real reason; not allowed at `已结`;
  - `0`: no OpenSpec change; `changes: none`; a direct-edit/decision reason; `carried_by` optional;
  - `1..N`: owned changes, exact names; `N` needs at least two; numeric count equals names.
- Add `carried_by` (card side) and `carried_issues` (proposal side) for co-delivery; the carrier's `source_issue` stays the primary card.
- Require all five map fields when the map exists; reject empty/placeholder rationale (including Chinese `待定`/`未定`/`待盘点`) when the count is numeric.
- At `已结`, require a `## 落地关联` line, no `pending`, and every named/carried change resolvable; this replaces the old `毕业门` check.
- Add a two-way check: the source issue must be ready, its map must name the change, `change_count` must agree, `change_count > 1` needs `this_change: n/N`, and `carried_issues` must be cards whose `carried_by` names this change.
- `new-change` refuses an unready or pending card; adds `--carried`; writes `source_issue` / `carried_issues` / `this_change`.
- `move` refuses to link or archive a change the card does not own (or carry), and refuses to archive a multi-change card while a named change is missing.
- `backlog:status` reports the real state and warns when `change_count > 3`.
- Migrate the five live cards and the program card to the new vocabulary.
- 明确不做：不改产品 `bsim` 行为、不改 `openspec/specs/`、不重写 archive、不改 capability map/envelope/index（留给 `bridge-governance`）、不新增 workflow engine。

## Capabilities

### New Capabilities

- none: this is a repository process/tooling change with no product behavior delta; `.openspec.yaml` carries `skip_specs: true`.

### Modified Capabilities

- none: `openspec/specs/` is unchanged.

## Impact

- Owner files: `checks/gates/openspec.mjs`, `checks/backlog/card.mjs` (new parser), `checks/backlog/move.mjs`, `checks/openspec/new-change.mjs`, `checks/audit/backlog.mjs`, `openspec/schemas/bizsim/templates/proposal.md`, `_backlog/methods/issues-to-openspec.md`, `_backlog/README.md`, `_backlog/issues/README.md`, `AGENTS.md`, `CONTEXT-MAP.md`, `docs/guides/60-dev-loop.md`, live `_backlog/issues/*.md`.
- Compatibility: live cards are migrated in this change; archived cards keep their old headers and are not re-graded. `毕业门` is ignored rather than rejected so old links remain readable.
- Acceptance: a state matrix covers `pending / 0 / 1 / N / carried / closed`; `new-change` refuses `pending`; `checkChangeShape` rejects a card/proposal mismatch; `backlog:status` shows pending and carried truthfully; `pnpm test`, `pnpm verify`, and `pnpm openspec:check` are green.

## Decomposition

- source_issue: `bridge-repair`
- change_count: 3
- this_change: 2/3
- why_this_many: three independent bridge contracts; this one owns the card state and the card↔change link, after closeout and before governance.
- not_split_because: the gate, parser, new-change, move, status, template, and live migration share one state vocabulary; splitting them would leave a half-defined map between changes.
- landing_order: 1/3 closeout → 2/3 contract → 3/3 governance

## Change Focus

- primary owner: `checks/gates/openspec.mjs`
- seam: gate
- bounded question: can every live card state be expressed, and can the gate prove the card and its change agree in both directions?
- adjacent contracts: `checks/backlog/move.mjs`, `checks/openspec/new-change.mjs`, `checks/audit/backlog.mjs`, `_backlog/methods/issues-to-openspec.md`
- evidence seam: state-matrix tests in `tests/checks/openspec-flow.test.mjs`, `new-change.test.mjs`, `backlog-move.test.mjs`, `backlog-audit.test.mjs`
- not in scope: closeout tooling (already landed), capability map, envelope/index, product gates
- triggered policies: `openspec/policies/simple-reliable-control.md`; `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/openspec.mjs`
- discovery entry: `_backlog/methods/issues-to-openspec.md` Steps 1, 2.5, 3
- earliest capture layer: `pnpm openspec:check` + `pnpm backlog:status`
