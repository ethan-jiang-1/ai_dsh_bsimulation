# Design

## Context

- `basisDigest(runDir)` hashes `canonicalBasisText(BASIS.md)`, the raw
  `basis.json`, and `canonicalLedger(sources.json)` (readiness already stripped
  from the JSON ledger).
- `canonicalBasisText` only blanks the readiness cell when a `## Sources` row
  yields at least 8 cells. The `sources` gate requires the 7-column table
  (`source_id | kind | locator | owner | sha256 | readiness | sensitivity`), so
  the branch is unreachable for a conforming run.
- `structure` compares the computed digest to `state.basis_digest` for every
  run after `simulated`; changing the canonicalizer unconditionally would make
  every historical run fail that gate.
- `basis_authorize` is only recordable at `basis`; a published run cannot
  re-authorize.
- Two runs reproduce the leak: `runs/case-acme-lead` and
  `runs/case-acme-ai-cost`.

## Goals / Non-Goals

Goals:

- A versioned digest: new runs canonicalize readiness by header name; existing
  states keep the legacy digest byte-for-byte.
- One place decides the version (`state.basis_digest_version`), and one
  canonicalizer owns both branches.
- Regression coverage for a 7-column table, content changes, and v1 legacy.

Non-Goals:

- No run-schema bump, no migration, no rehash of published runs, no change to
  the source ledger shape, no "hash only the JSON" redesign.

## Decisions

1. **Versioned digest, not a global fix.** `basis_digest_version` is 1
   (legacy, absent) or 2 (header-driven). `newState` writes 2; `readState`
   accepts absent as 1. `basisDigest` reads the state and passes the version to
   `canonicalBasisText`.
2. **Header-driven readiness for v2.** Inside `## Sources`, find the first
   table header containing a `readiness` cell, record its index, and replace
   that cell with `<readiness>` on every `SRC-*` row. If the header is absent,
   fall back to the legacy positional rule so a malformed/legacy table still
   hashes deterministically.
3. **Version 1 is frozen.** Keep the exact `cells.length >= 8` / `cells[5]`
   branch for version 1; do not "fix" it. Historical digests and the
   `structure` gate on existing runs stay valid.
4. **One comparison path.** `authorize`, `structure`, `assessment`, and `pev`
   keep comparing `basisDigest(runDir)` to `state.basis_digest`; only the
   function's internal branch changes.
5. **No schema bump.** The field is an optional state annotation; v9 remains
   current. A v9 run created before this change has no field and is version 1;
   a v9 run created after has version 2. This is a digest-algorithm version,
   not a new required artifact.

## Alternatives

- **Global fix (blank readiness for all).** Rejected: every historical digest
  changes, and `structure` fails on published runs.
- **Run-schema bump to 10.** Rejected as disproportionate: the digest version
  is the only behavioral difference, and the phase contract is unchanged.
- **Hash only `basis.json`/`sources.json`.** Rejected: it would change every
  digest and drop the BASIS.md prose gap record.
- **Add a readiness warning instead of a fix.** Rejected: the leak remains.
