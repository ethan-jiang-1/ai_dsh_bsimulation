# Proposal: 2026-10-28-client-section-guard

## Why

`client.js` is a 1516-line prebuilt browser bundle with six explicit sections and a
hand-written section map, but nothing prevents a new section from falling out of
the map or a public export from disappearing. The last A− structural debt is that
the bundle is navigable only by trust.

## What Changes

- Add a contract test that parses the six `// --- ... ---` sections and the
  section map, and requires a one-to-one alias match.
- Pin the public bundle exports (`apply`, `decisionDocument`, `CockpitShell`,
  etc.) in the same test.
- 明确不做：no file split, no loader/build change, no UI behavior change.

## Capabilities

### New Capabilities

- none: test/tooling only.

### Modified Capabilities

- none: `skip_specs: true`.

## Impact

- Owner files: `tests/contracts/cockpit-client.test.mjs`, `client.js` map only.
- Compatibility: none; the bundle format is unchanged.
- Acceptance: `pnpm test` 646; `pnpm verify` 13 gates; section/export guard green.

## Decomposition

- source_issue: `2026-10-28-client-section-guard`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract test; no capability/landing boundary.
- not_split_because: the map and its guard must land together.
- landing_order: 2026-10-28-client-section-guard

## Change Focus

- primary owner: client bundle
- seam: ui
- bounded question: can the prebuilt 1516-line bundle keep a verifiable section
  map and a pinned public export surface without a build split?
- adjacent contracts: `tests/contracts/cockpit-client.test.mjs`
- evidence seam: six section titles vs the map and the export list
- not in scope: file split, loader, UI behavior, performance
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/`
- discovery entry: `src/client/README.md`
- earliest capture layer: the bundle section map
