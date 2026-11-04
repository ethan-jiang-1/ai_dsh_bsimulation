# Design

## Context

`pack-install` (`checks/release/install.mjs` → `checkPackInstall`) is the real
install gate:

- packs a tarball with `pnpm pack`;
- installs it into a clean profile and runs the profile/standalone smokes;
- checks the packed surface.

`the removed install-gate test` called the same function so `pnpm test`
had a real install. The test added 24.3s and duplicated the gate, but it kept
the spec-trace rows pointing at a test.

`tests/contracts/spec-trace.test.mjs` currently accepts only
`` `path` :: test name`` or `human: reason`. The gate list is local to
`runAllGates`, so the guard cannot validate a gate name.

## Goals / Non-Goals

**Goals:**

- one real install execution: `pack-install` in `pnpm verify`;
- a spec-trace proof form for a registered gate;
- `pnpm test` no longer packs/installs;
- keep the two install requirements traced.

**Non-Goals:**

- a new gate or a change to `pack-install`;
- a verify-report cache/reuse (removed in D107);
- a test-only copy of the gate in another suite;
- changing the spec-trace human-review path.

## Decisions

### D1 — export the gate list

Move the default gate array to `export const GATE_LIST` and have
`runAllGates` use it. The spec-trace test imports the names and rejects a
`gate:` proof that is not registered. One list, no second mapping.

### D2 — gate proof is first-class

`docs/spec-trace.md` may name `gate: <name>` when the registered gate is the
deterministic proof. The guard validates the name; the gate's own result is the
assertion. A path/test proof still requires the file to exist and contain the
test name.

### D3 — delete the duplicate test

Remove `the removed install-gate test`. `pnpm test` covers install logic
through `tests/installation/*`; `pnpm verify` is the only real tarball install.
The docs no longer claim the suite re-runs it.

## Alternatives

- **Keep the test.** Rejected: 24.3s per suite + CI duplicate for a gate that
  already ran in the same boundary.
- **Test reads a fresh verify report.** Rejected: that is the cache/tree/time
  window removed in D107; it also makes the test depend on ordering.
- **Point spec-trace at `checkPackInstall` in `install.mjs`.** Rejected: the
  guard would treat a source file as a test and could pass on a string match;
  a registered gate is the honest proof.
- **Remove the two distribution requirements' install proof.** Rejected: loses
  the trace; the gate is the proof.

## Risks / Trade-offs

- **`pnpm test` no longer installs.** The full boundary (`pnpm verify` +
  `pnpm test`) still does; CI runs `verify` + `test:coverage`, so install is
  covered. A developer who runs only `pnpm test` will not exercise it — that is
  the intentional single owner.
- **Gate proof can go stale** if a gate is renamed. The guard imports the
  exported list and fails an unregistered name; renaming the gate is one diff.
- **Test count drops by one.** The gate's negative fixtures and the real
  `pack-install` gate cover the failure shape; no behavioral test is removed.

## Migration Plan

No data/schema change. `pnpm verify` still runs `pack-install`. The spec-trace
rows change from a test path to `gate: pack-install`; no product code changes.
