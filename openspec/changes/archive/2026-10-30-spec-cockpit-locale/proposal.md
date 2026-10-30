# Proposal: 2026-10-30-spec-cockpit-locale

## Why

The cockpit has four sidebar tabs and one Decision view, but its purpose and tab requirement still say one right-sidebar tab and the chip example names only two labels. The host-boundary title says the bundle defaults the GUI to Chinese while its body correctly says the bundle must not set a locale and a dedicated setup owns the default.

## What Changes

- Edit the cockpit `Purpose` to name the four tabs and the Decision view.
- MODIFIED `The client tab is read-only and session-local`: each BizSim tab registers its own type/body/title; no tab scans `runs/` or writes.
- MODIFIED `The cockpit tab is discoverable and names the next HITL`: the chip example names `BizSim`, `案件`/`Cases`, `过程`/`Process`, and `新建推演`/`New`.
- REPLACE `The BizSim bundle defaults the GUI to Chinese` with `A dedicated bsim setup defaults the GUI to Chinese`; the body and scenarios stay.
- 明确不做：不改 client 代码、不新增 tab、不改 tab 数量、不动其他 capability。

## Capabilities

### New Capabilities

- none: the surfaces already have an owner.

### Modified Capabilities

- `cockpit`: the purpose and two tab requirements describe the four-tab surface.
- `host-boundary`: the locale requirement title matches its dedicated-setup body.

## Impact

- Owner files: `openspec/specs/cockpit/spec.md`, `openspec/specs/host-boundary/spec.md`; the host-boundary trace row renames once archived.
- Compatibility: text-only alignment with the client bundle and D65; no tab, locale, or transport change.
- Acceptance: issue items 2, 3, and 12 are closed; `pnpm openspec:check`, `pnpm verify`, and `pnpm test` pass.

## Decomposition

- source_issue: `2026-10-30-openspec-authority-reconciliation`
- change_count: 8
- this_change: 5/8
- carried_issues: none
- why_this_many: the cockpit surface and the locale owner form one UI boundary with three requirement blocks.
- not_split_because: the purpose, tab registration, and locale title describe the same visible surface; splitting them would leave the reader with a half-correct cockpit page.
- landing_order: after the deployment, run-protocol, and run-gates changes; before basis, legacy, and brief.

## Change Focus

- primary owner: `openspec/specs/cockpit/spec.md`
- seam: ui
- bounded question: how many sidebar surfaces does the cockpit have, and who owns the locale default?
- adjacent contracts: `client.js` registers four tabs; D65 owns locale; `docs/design/40-cockpit.md` explains the surface.
- evidence seam: `tests/contracts/cockpit-client.test.mjs` (four tabs and chips), `tests/lib/cockpit/cockpit.test.mjs`.
- not in scope: client code, tab behavior, and locale config.
- triggered policies: `openspec/policies/simple-reliable-control.md` (one owner per surface).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/cockpit/spec.md`
- discovery entry: the cockpit capability in `pnpm openspec:list --specs`
- earliest capture layer: the reconciliation issue's conflict list
