# Design

## Context

The keyless suite is 585 tests with 81.24% branch coverage. The lowest product
branches are case lifecycle refusals, session-log malformed rows, brief gate
legacy/empty paths, and the brief CLI's no-brief path. `tests/README` documents
directories but not the test types, and the coverage floor (75) is below the A−
target.

## Goals / Non-Goals

- Goals: make the test-type inventory explicit; cover refusal paths as first-class
  tests; raise the branch floor to 85; keep the suite dependency-free and keyless.
- Non-goals: new product behavior, browser/DOM dependencies, test rewrites, or a
  coverage number without actual assertions.

## Decisions

- Six type rows: unit (`lib/`), contract (`contracts/`), CLI (`cli/`), install
  (`installation/`), dev-gate (`checks/`), and live probe (`probes/`, not keyless).
- Add tests at the module owner, not only through the CLI: case archive/export
  refusal branches are unit seams; CLI tests remain the end-to-end layer.
- Use loop/property-style cases for path traversal, table pipes, and malformed
  session lines rather than one-off assertions.
- Change the floor only after measuring ≥85; the floor is a regression guard,
  not a target to game.

## Alternatives

- Raise the floor first and let tests catch up: rejected; it would make the suite
  red for an extended period and encourage skipping.
- Count only product modules in coverage: rejected; the command is the contract
  and excluding files hides fixture cost.
- Add a DOM dependency to raise the type count: rejected; that is Phase 3, and a
  fake DOM is not the A− test type.

## Risks / Trade-offs

- [Error tests become brittle] → assert named error substrings and file/path
  names, not full stack traces.
- [Coverage floor is gamed] → each new branch test must assert a refusal, not
  merely execute a line.
- [Fixture noise dominates] → focus on product modules; the aggregate floor is
  checked after the product tests land.

## Migration Plan

none: test-only; no persisted data or runtime format changes.
