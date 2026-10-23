# Proposal: 2026-10-23-cockpit-brand

## Why

The Web GUI's top-left brand row shows the host fallback "DSH Local Build" and
the host fish logo. When the BizSim pack is loaded, that row does not say so; a
user cannot tell the pack is alive until they open a cockpit tab. The sidebar
already exposes two root-scoped single slots, `sidebar.brand.mark` and
`sidebar.brand.name`, declared by `ui-sidebar` for exactly this replacement.

## What Changes

- Register `sidebar.brand.mark` and `sidebar.brand.name` from the pack client at
  root scope. The mark is a small compass/decision glyph rendered at the
  owner-provided size in `currentColor`; the name is the locale-stable product
  word `BizSim`.
- Keep the host document title, the shell, and `vendor/dsh` untouched. The pack
  changes only the two brand slots.
- Add a contract test for the two registrations, the `currentColor` mark, the
  absence of `document.title`, and the existing no-hex/no-root-scan checks.
- Capture a live screenshot of the replaced brand in the dev Web GUI.

明确不做：no shell fork, no vendor edit, no `document.title` override, no new
panel or header badge, no locale-specific product name.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `cockpit`: the client now identifies BizSim through the root-scoped sidebar
  brand mark and name.

## Impact

- Owner files: `packages/bizsim-pack/src/client/client.js`,
  `tests/contracts/cockpit-client.test.mjs`, `docs/design/40-cockpit.md`,
  `openspec/specs/cockpit/spec.md`, and the live evidence note.
- Compatibility: the sidebar brand slots are a documented DSH extension point;
  no projection, view, tab, run bundle, or host title changes.
- Acceptance: both slots registered root-scoped; expanded and collapsed rail
  show the mark/name; live screenshot; `pnpm verify`, `pnpm test`,
  `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-10-23-cockpit-brand`
- change_count: 1
- why_this_many: one small client surface change; the two slots, the mark, and
  the test are one brand row contract.
- not_split_because: the mark and the name are one row; splitting them would
  leave a half-branded sidebar.
- landing_order: 4 (post-C2 follow-up)

## Change Focus

- primary owner: `cockpit`
- seam: ui
- bounded question: can the pack identify itself in the always-visible sidebar
  brand row without a shell fork or a title override? yes, via the two public
  slots.
- adjacent contracts: `host-boundary` (no change; only public DSH slots)
- evidence seam: `ui-sidebar/contract/slots.ts` for the slot shapes; a live
  screenshot of the real dev Web GUI
- not in scope: the host document title, the shell, vendor edits, a new header
  control, locale-specific product names
- triggered policies: none: no policy triggered; no vendor edit and no second
  state writer

## Approval

- approver: human: repository owner (session instruction, 2026-10-23)
- date: 2026-10-23
- decision: approved
- conditions: public `sidebar.brand.*` slots only; no shell/title/vendor edit;
  the mark uses `currentColor`; the name is `BizSim`.

## Routing

- level: L3
- owner files: as `## Impact`
- single home: `openspec/specs/cockpit/spec.md`; the client bundle for the
  surface
- discovery entry: `_backlog/issues/2026-10-23-cockpit-brand.md` → this change →
  the cockpit spec
- earliest capture layer: the client bundle and its contract test
