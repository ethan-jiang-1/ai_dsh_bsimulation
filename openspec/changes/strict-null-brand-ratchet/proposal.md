# Proposal: strict-null-brand-ratchet

## Why

Following the closure of silent catch collapse and raw `JSON.parse(...).prop` dereferences in `read-result-and-catch-linter` (1/3), `checks/gates/static-shapes.mjs` still checks product modules exclusively under `--strict false --noImplicitAny false`. Running `tsc --strictNullChecks --noImplicitAny false` over the 10 core boundary modules (`paths`, `read`, `write`, `brief-core`, `run-settings`, `case-archive`, `case-export`, `case-ops`, `cockpit/projection`, `cockpit/process`) currently fails with 56 errors across those modules and their imported helpers — including real signature/nullability drift in `brief-core.mjs:71`, `decisions.mjs`, `read.mjs:77`, `run-settings.mjs`, `cockpit/process.mjs`, `cockpit/projection.mjs`, and `gates/pev.mjs`.

Card: [`2026-11-23-result-types-strict-null-and-reachability`](../../../_backlog/issues/2026-11-23-result-types-strict-null-and-reachability.md).

## 可观察断言

- 入口: `checks/gates/static-shapes.mjs` (`checkStaticShapes`), `pnpm verify`, and core modules under `packages/bizsim-pack/src/lib/` + `packages/bizsim-pack/src/cockpit/`.
- 看到: `checkStaticShapes` runs pass 1 (`--strict false --noImplicitAny false`) across all checked product files and pass 2 (`--strictNullChecks --noImplicitAny false`) over `STRICT_FILES` (all 10 core boundary modules and their transitive closure) with 0 errors; `paths.mjs`, `read.mjs`, and `value.mjs` export JSDoc branded path / `ReadResult` typedefs and an exhaustive `assertNever` guard.
- 反例: introducing an unguarded nullable access, missing discriminant check, or nullable parameter mismatch (such as `latestDecision` accepting `null` without `string[]`) in `STRICT_FILES` causes `checkStaticShapes`, `tests/checks/gates/static-shapes.test.mjs`, and wiring mutants to go red.

## What Changes

- `checks/gates/static-shapes.mjs`: export `STRICT_FILES` (the 10 core boundary modules) and add a second `tsc --strictNullChecks --noImplicitAny false` pass in `checkStaticShapes` when checking a repository root.
- `packages/bizsim-pack/src/lib/` and `packages/bizsim-pack/src/cockpit/`: add JSDoc `@typedef` branded path types (`ContainedPath`, `CaseRootPath`, `WorkspaceRootPath`) and discriminated `ReadResult` types, add `assertNever` exhaustive-switch helper and wire it into discriminated status switches, and fix every `strictNullChecks` error in the 10 `STRICT_FILES` and their imported helpers.
- `tests/checks/gates/static-shapes.test.mjs`, `tests/lib/method/read.spec.mjs`, and `checks/mutants/run.mjs`: add red-before-fix `strictNullChecks` gate tests, `assertNever` tests, and wiring mutants covering the strict-null ratchet and null-signature regressions.
- 明确不做：full-repo `.ts` migration, enabling global `noImplicitAny`, runtime Zod/Ajv schemas, or Change 3/3 reachability / legacy-home fixtures.

## Capabilities

### New Capabilities

- none: `run-gates` and `run-protocol` already own static checking gates and core boundary contracts.

### Modified Capabilities

- `run-gates`: `static-shapes` enforces a second `strictNullChecks` pass over the `STRICT_FILES` core boundary cohort alongside the repo-wide shape pass.
- `run-protocol`: core boundary modules declare JSDoc branded path types, discriminated `ReadResult` types, nullable signatures, and `assertNever` exhaustiveness checks cleanly under `strictNullChecks`.

## Impact

- Owner files: `checks/gates/static-shapes.mjs`, `packages/bizsim-pack/src/lib/{paths,read,write,value,brief-core,run-settings,case-archive,case-export,case-ops}.mjs`, `packages/bizsim-pack/src/cockpit/{projection,process}.mjs`, plus transitive helper signatures imported by `STRICT_FILES`, `tests/checks/gates/static-shapes.test.mjs`, `tests/lib/method/read.spec.mjs`, `checks/mutants/run.mjs`, and re-cut pack artifacts.
- Compatibility: zero runtime behavior change on valid inputs; `@typedef` annotations and `strictNullChecks` guards tighten static safety while keeping JS ESM execution native without build transpilation.
- Acceptance: AC4 and Change 2/3 portion of AC7 from `2026-11-23-result-types-strict-null-and-reachability`.

## Decomposition

- source_issue: `2026-11-23-result-types-strict-null-and-reachability`
- change_count: 3
- this_change: 2/3
- carried_issues: none
- why_this_many: Change 1/3 established `ReadResult` and catch/JSON-deref AST enforcement; Change 2/3 layers the `strictNullChecks` ratchet and branded JSDoc types on top; Change 3/3 adds `skip_specs: true` bidirectional reachability and legacy-home matrices.
- not_split_because: enabling `STRICT_FILES` `strictNullChecks` in `static-shapes.mjs` and resolving the nullable signature / typedef / null-guard errors in the 10 core modules and their closure form a single zero-error ratchet that cannot go green separately.
- landing_order: `read-result-and-catch-linter` (1/3) -> `strict-null-brand-ratchet` (2/3) -> `reachability-and-dirty-home` (3/3)

## Change Focus

- primary owner: `checks/gates/static-shapes.mjs` (and core JSDoc types in `packages/bizsim-pack/src/lib/{paths,read}.mjs`)
- seam: gate
- bounded question: Does enforcing `tsc --strictNullChecks --noImplicitAny false` over the 10 `STRICT_FILES` core boundary modules plus JSDoc branded types and `assertNever` eliminate nullable/signature drift statically?
- adjacent contracts: `packages/bizsim-pack/src/lib/decisions.mjs`, `packages/bizsim-pack/src/lib/gates/`, `checks/mutants/run.mjs`.
- evidence seam: `pnpm verify`, `tests/checks/gates/static-shapes.test.mjs`, `checks/mutants/run.mjs`.
- not in scope: bidirectional reachability / `legacy-homes` fixtures (3/3), `noImplicitAny` repo-wide migration.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `checks/gates/static-shapes.mjs` + `packages/bizsim-pack/src/lib/{paths,read}.mjs`
- discovery entry: `checkStaticShapes`, `STRICT_FILES`, and `assertNever`
- earliest capture layer: `static-shapes` gate before commit
