# Proposal: bridge-closeout

## Why

`pnpm backlog:move` is the documented way to close a card, but it cannot resolve a change after `openspec archive` renames it to `archive/YYYY-MM-DD-<id>`, and it corrupts a multi-change card by replacing only the first `- change:` link. The card gate already accepts the dated archive form, so a card can pass the gate and still fail the close command. This is the first of the three bridge-repair changes (`bridge-closeout` → `bridge-contract` → `bridge-governance`); it fixes the close path without changing the card state vocabulary.

## What Changes

- Add one shared change resolver used by `checks/gates/openspec.mjs` and `checks/backlog/move.mjs`: an active change or an archived change whose directory name is `<id>` or `YYYY-MM-DD-<id>`.
- Make `backlog:move --change` accept a repeated flag or a comma-separated list; update the matching `- change:` line by change id, append when absent, and preserve every other link. Closing the same change twice is idempotent.
- Refuse to overwrite an existing card when archiving; name the resolved target in the error.
- Write `落地关联` status from the change's actual location (`proposed` / `applied` / `archived` with date) instead of always writing `archived`.
- Add `pnpm openspec:archive <id> [--skip-specs] [--issue <card>] [--close]`: run the repository gate, archive through the CLI, regenerate the archive index, and link the card after archive. Multiple changes on one card are linked one at a time; the card closes only with `--close` after all named changes exist.
- Update the method's Step 5 to use the wrapper and the dated archive name.
- 明确不做：不改 card 状态模型、不删 `毕业门`、不改 capability map、不改 envelope/index 计数、不改产品 `bsim` 行为、不重写任何 archived proposal。

## Capabilities

### New Capabilities

- none: this is a tooling fix with no spec-level behavior delta; `.openspec.yaml` carries `skip_specs: true`.

### Modified Capabilities

- none: `openspec/specs/` is unchanged.

## Impact

- Owner files: `checks/backlog/move.mjs`, `checks/gates/openspec.mjs`, `checks/gates/lib.mjs`, `checks/openspec/archive-change.mjs`, `package.json`, `_backlog/methods/issues-to-openspec.md`, tests under `tests/checks/`.
- Compatibility: the documented close path changes from raw `openspec archive` + `backlog:move` to the wrapper; raw CLI remains available. Existing cards keep their links; the new writer only touches the matching line.
- Acceptance: `tests/checks/backlog-move.test.mjs` covers dated archive, multi-change, idempotency, and target-exists; a temp-root wrapper test covers check → archive → index → link/close. `pnpm test`, `pnpm verify`, and `pnpm openspec:check` are green.

## Decomposition

- source_issue: `bridge-repair`
- change_count: 3
- this_change: 1/3
- why_this_many: three independent bridge contracts (closeout correctness, card/change state, governance); this one is the closeout tooling slice and can land first.
- not_split_because: the resolver, link writer, and wrapper share one temp fixture and one close contract; splitting them would duplicate the same fixture across changes.
- landing_order: 1/3 closeout → 2/3 contract → 3/3 governance

## Change Focus

- primary owner: `checks/backlog/move.mjs`
- seam: gate
- bounded question: can the documented close path resolve a dated archive and preserve every change link on a multi-change card?
- adjacent contracts: `checks/gates/openspec.mjs` change resolution, `checks/openspec/archive-index.mjs`, method Step 5, `BUG-003`
- evidence seam: temp-root close fixture plus `tests/checks/backlog-move.test.mjs`
- not in scope: card state model, `毕业门`, capability map, envelope/index counts, product behavior
- triggered policies: `openspec/policies/simple-reliable-control.md`; `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/backlog/move.mjs`
- discovery entry: `_backlog/methods/issues-to-openspec.md` Step 5 and `pnpm backlog:status`
- earliest capture layer: `pnpm test` + `pnpm openspec:check`
