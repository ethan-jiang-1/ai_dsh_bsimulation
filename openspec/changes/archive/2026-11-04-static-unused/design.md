# Design

## Context

`static-shapes` is a lax `tsc --checkJs`: `--strict false`,
`--noImplicitAny false`, no client/vendor. It catches unknown properties and
bad call options. The `tsc` invocation has no unused-name flags, so dead locals
and imports are invisible.

A one-time `tsc --noUnusedLocals --noUnusedParameters` scan found 8 entries;
after removing them the product is at 0.

## Goals / Non-Goals

**Goals:**

- fail the existing shape gate on an unused local or parameter;
- keep one `tsc` invocation and one report row;
- keep the real product at 0;
- make an intentionally unused parameter explicit as `_name`.

**Non-Goals:**

- `--strict` or a type migration;
- lint rules such as unused expressions or unreachable code;
- checking the generated client or vendor;
- a new gate.

## Decisions

### D1 — flags on the existing gate

Add `--noUnusedLocals` and `--noUnusedParameters` to the current args. `tsc`
reports TS6133/TS6196; the gate's existing `error TS\d+` filter already keeps
them. No new file, gate, or report row.

### D2 — negative fixture

Add a `bad.mjs` with `const unused = 1; export const value = 2;` and assert
`TS6133`. Keep the clean fixture; the real product is covered by `verify`.

## Alternatives

- **New `unused` gate.** Rejected: a second tsc run for a check the shape gate
  already pays for.
- **Periodic manual scan.** Rejected: it regresses between scans.
- **Lint dependency.** Rejected: no new toolchain; tsc is already the shape
  authority.

## Risks / Trade-offs

- A callback parameter that is intentionally unused now fails; the convention is
  `_name`. Current tree has none.
- `--noUnusedParameters` can be noisy in public API stubs; the pack is not a
  typed API and the current tree is clean.
- The gate remains a shape check, not full type safety.

## Migration Plan

No product/schema change. Existing code is clean; a future unused name fails with
a file/line TS6133, and is fixed by removing it or prefixing `_`.
