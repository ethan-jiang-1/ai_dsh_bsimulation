# Design

## Context

`checks/test/lanes.mjs` classifies every suite by suffix and then checks that the suffix keeps its promise: a `.spec.mjs` must not reach a child process, a `.e2e.mjs` must reach the product. "Reaches" is static: `CHILD_PROCESS` matches a `node:child_process` import, and `SPAWN_DOOR` matches a call to a helper known to spawn (`bsim()`, `initViaCli()`, …). The keyless replay driver moved `spawn` into `tests/helpers/snapshot-replay.mjs`; the door list did not learn `bootAndReplay`, so both e2e suites read as in-process and the runner refuses to start.

## Goals / Non-Goals

**Goals.** Restore a green lane grammar without weakening the e2e promise; keep the spec-side rule (a spec may not enter through the door); make the next shared spawn helper a named, one-line registration.

**Non-Goals.** Parsing the import graph; changing lanes or suffixes; touching the replay driver, the scenario, or any test body.

## Decisions

**D1. Register the driver as a door; do not resolve imports.** `SPAWN_DOOR` is the existing mechanism ("calls that pull a child process in through a test helper"), and the grammar's own doc already says "directly or through a helper". A one-token registration keeps the check static and readable; an import-graph walk would make the grammar depend on resolution rules it never had and would still need a registry for helpers whose spawn is indirect.

**D2. Assert both sides of the door.** The spec test gains `bootAndReplay(...) → calls bootAndReplay()` (the door still forbids in-process suites), and the e2e test gains the same call → `null` (the door admits them). Without the second, a future refactor could pass the live-tree assertion by accident while the rule no longer means what it says.

**D3. No new lane, no rename.** The suites really do spawn the product; the defect is the registry, not the classification. Renaming them would hide the driver behind a false suffix.

## Alternatives

- **Resolve helper imports recursively.** Rejected: the grammar is a text predicate by design; following the graph would need module resolution, cycles, and a policy for dynamic imports — new failure modes for a naming problem.
- **Give each e2e a dummy `spawn` import.** Rejected: it satisfies the regex while stating a falsehood about the file.
- **Drop the e2e spawn rule.** Rejected: it is what keeps in-process suites out of the slow lane.

## Risks / Trade-offs

- **A helper name in the list can be shadowed by an unrelated local function.** Accepted: the same trust model as `bsim()`; the list is reviewed when a helper is added.
- **The next helper repeats the omission.** The card's boundary and the live-tree assertion make the failure immediate (runner exit 2), never silent.

## Migration Plan

1. Add the boundary assertions first and watch the live-tree test red on HEAD.
2. Register the door and watch both the unit assertions and the live tree green.
3. Run the e2e lane and the spec + checks lanes; run `pnpm backlog:prove-red` from the reverse patch.

## Open Questions

none.
