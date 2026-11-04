# Proposal: 2026-11-04-static-shape-gate

## Why

The product is source-mode `.mjs` with no `tsc`/`checkJs` gate, and only three
JSDoc type annotations exist. Option bags such as `purgeCase(dir, { id, yes })`,
`createCase({ question, slug, bpText })`, `enterSession(ctx, { sessionId, run })`,
and `assertWorkspace(dir, { packRoot, home })` have no declared shape, so a
mistyped property is caught only when the command runs.

On the same product files, strict `checkJs` reports 1106 errors (almost all
missing annotations), but the lax form reports 11 — all of them real
undeclared-shape sites. That is a small, honest gate with a real first catch.

## What Changes

- Add a `static-shapes` verify gate that runs `tsc --allowJs --checkJs` with
  `--strict false --noImplicitAny false` over the product `.mjs` files, excluding
  the generated client and vendor code.
- Fix the 11 shape sites with JSDoc `@param` shapes (and one signal narrowing);
  no runtime behavior changes.
- Add `pnpm typecheck` as the fast local entry for the same check.
- Prove the gate can go red with a fixture that writes an unknown property, and
  keep the real product green.
- 明确不做：a TypeScript migration, `noImplicitAny`, checking `src/client/**`,
  vendor type resolution, or any behavior change.

## Capabilities

### New Capabilities

- none: this is a repository gate, not product behavior.

### Modified Capabilities

- none: `skip_specs`; no observable product behavior changes.

## Impact

- Owner files: new `checks/gates/static-shapes.mjs`,
  `checks/verify/typecheck.mjs`, `checks/gates/index.mjs`, `package.json`,
  the 6 shape sites, `checks/README.md`, `tests/checks/static-shapes.test.mjs`.
- Compatibility: no product artifact or schema changes; `pnpm verify` gains one
  keyless gate (a few seconds).
- Acceptance: the 11 errors go to zero; a fixture with `x.id = 'x'` fails the
  gate; the real product passes; `pnpm test` and the existing gates stay green.

## Decomposition

- source_issue: `2026-11-04-static-shape-gate`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one gate plus the fixes needed to make it green; the same
  acceptance surface, no behavior delta.
- not_split_because: a gate without the fixes would be permanently red, and the
  fixes without the gate would drift again.
- landing_order: none

## Change Focus

- primary owner: `checks/gates/static-shapes.mjs`
- seam: gate
- bounded question: can a mistyped property on an internal option bag be caught
  before the command runs, without a TypeScript migration?
- adjacent contracts: `deployment`/`run-protocol` behavior unchanged; this only
  checks the call sites
- evidence seam: `tests/checks/static-shapes.test.mjs` + `pnpm verify`
- not in scope: strict typing, client files, vendor declarations, new deps
- triggered policies: `openspec/policies/evidence-and-claims.md` (a new gate
  must prove it can go red), `openspec/policies/simple-reliable-control.md`
  (one gate, not a second type system)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/static-shapes.mjs`
- discovery entry: `pnpm verify` + `pnpm typecheck`
- earliest capture layer: `tests/checks/static-shapes.test.mjs`
