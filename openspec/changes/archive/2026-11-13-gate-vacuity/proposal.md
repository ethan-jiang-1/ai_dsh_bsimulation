# Proposal: gate-vacuity

## Why

A gate that passes on empty input is decorative while looking green.
`checks/gates/product-files.mjs` says it outright — "a gate over an empty list is
vacuously green" — and `checkStaticShapes` returns `{ ok: true }` when the file
list is empty, so a checkout or a broken discovery path silently proves nothing.
The same shape produced the doctor regression
(`2026-11-12-doctor-skill-root-missing`: a missing `presets/` tree left an empty
role set, and an empty set passed `skill-root`). Doctor was fixed in that commit;
the convention that would have prevented it was never written down, so nothing
stops the next gate from copying the shape.

## What Changes

- `checkStaticShapes` fails when the product file list is empty, naming the
  discovery roots; a negative fixture proves the red.
- `checks/README.md` states the authoring rule: a gate distinguishes
  `missing` / `empty` / `present`, an empty input is a failure, and a changed
  predicate ships with a fixture that proves it can go red.
- 明确不做：no AST lint over gate sources (the card rejected it: parsing cost
  beats the benefit); does not re-fix doctor (already covered by four negative
  tests); does not touch product code or `specs/`.

## Capabilities

### New Capabilities

- none: the change grades repository tooling; no product capability moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `checks/gates/static-shapes.mjs`,
  `checks/gates/product-files.mjs` (correct the now-false comment),
  `checks/README.md`, `tests/checks/static-shapes.test.mjs`.
- Compatibility: `pnpm verify` and `pnpm typecheck` always run on a tree with
  product files; only a broken checkout or a bad discovery path can hit the new
  error, which is exactly the case that should be loud.
- Acceptance: `checkStaticShapes(root, { files: [] })` returns `ok: false` and
  names the roots; the existing explicit-file tests are unchanged.

## Decomposition

- source_issue: `2026-11-13-unrun-proof-closeout`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: three independently red behaviors — who may archive, whether a
  checker may pass on empty input, and whether a ui/skill seam carries a real
  entry. Owners and failure modes differ.
- not_split_because: the negative fixture here reuses the red→green discipline
  built in change 1/3; splitting again would fork the fixture style.
- landing_order: `closeout-evidence-gate` → `gate-vacuity` → `real-entry-evidence`

## Change Focus

- primary owner: `checks/gates/static-shapes.mjs`
- seam: gate
- bounded question: can a repository gate go green because it found nothing?
- adjacent contracts: `checks/README.md` authoring rules; the doctor precedent
  (`2026-11-12-doctor-skill-root-missing`).
- evidence seam: `tests/checks/static-shapes.test.mjs`.
- not in scope: the probe/CI side (change 3/3); the archive record (change 1/3).
- triggered policies: none: tooling change, no policy file.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/static-shapes.mjs`
- discovery entry: the `pnpm verify` static-shapes error line
- earliest capture layer: `checkStaticShapes` (deterministic test)
