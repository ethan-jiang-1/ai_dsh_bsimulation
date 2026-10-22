# Design

## Context

`run_id` is the directory basename; `state.json` carries 13 fields and no
schema/created-with provenance. `init.mjs` stages the template tree, writes
state and `RUN.md`, and renames the staging directory. `check.mjs` maps gates to
phases with no run-version awareness. `checks/audit/runs.mjs` is a dev-only
enumeration; there is no product `list`. Three live runs predate any version
field; one (`sample-2`) is a pending human adjudication, so they must not be
silently migrated or made to report PASS on a gate they never satisfied.

## Goals / Non-Goals

Goals: a write-once identity record; a state/record cross-check; a product
`list`/`index` that never chooses a latest; a run schema version and a
version-aware gate set; a legacy run keeps its old gates and is visibly marked.

Non-goals: a project baseline, a migration engine, a UUID, a new evidence gate,
a UI, or any change to `vendor/dsh`.

## Decisions

1. **Record carrier:** `RUN_RECORD.md` with an `## Identity` table (`run_id`,
   `run_schema_version`, `created_with`, `created_at`, `run_type`,
   `bp_sha256`), written once by `init`. A table matches the repo’s Markdown
   tables and avoids a YAML dependency.
2. **Question:** the record does not duplicate the decision question. The
   question stays in `RUN.md` (`## Decision question`); `bsim list` reads it and
   prints `(H0 pending)` while it is the init placeholder. After I3 the frame is
   preferred when present.
3. **Identity:** `run_id` stays the init slug; no UUID. A rename that leaves
   `state.run_id` and the basename mismatched is warned by `bsim status` and
   left alone; `list` reports the state id.
4. **Version:** `run_schema_version` is the run-contract version; I1 writes 1;
   I2–I7 bump it when a required artifact/gate lands. `created_with` is the pack
   version (`dsh-bizsim-pack@0.1.0`), not a git hash.
5. **Legacy:** a run without `run_schema_version` is `legacy`. Each gate declares
   `min_schema`; a gate above the run’s version is skipped and reported as
   `legacy: skipped <gate> (requires vN)`, never PASS. `phaseGates` filters the
   advance set by version. No migration rewrites an existing run.
6. **Index:** `bsim list` is a read-only report; `bsim index` writes
   `<runsRoot>/INDEX.md` and is derived data. Neither writes `state.json` or
   `CURRENT.md`.
7. **Missing/invalid runs:** `list` skips a directory without `state.json`
   (a probe workspace) and reports an invalid bundle without crashing; it exits
   0 because it is a report, not a gate.

## Alternatives

- **UUID `run_key`:** survives a rename, but adds a second identifier and a
  second code path before rename is a real workflow. Rejected for v1.
- **Extend `state.json` only, no record:** the state is mutable; a portable
  identity record and a human-readable provenance page would be lost. Rejected.
- **Write the record at `framed`:** the question would be available, but the
  run would be unidentifiable during intake and a failed H0 would leave no
  record. Rejected; the record is identity, not content.
- **`bsim list` picks the latest by mtime:** the old harness explicitly forbade
  “guess the latest”; mtime is not a contract. Rejected.
- **Migrate all live runs:** rewrites evidence and would contaminate the
  `sample-2` human decision. Rejected; version-gate instead.

## Risks / Trade-offs

- A record/state duplicate can drift: mitigated by the structure-gate
  cross-check; a coherent hand edit is still not detectable (the same honest
  limit as state authorship).
- Adding state fields can break fixtures: optional validation keeps legacy
  runs readable; the test suite is updated with a legacy fixture.
- `list` on a large/odd `runs/` tree: it is read-only and reports invalid rows;
  it never deletes or fixes.
- Version proliferation: only changes that make an artifact/gate required bump
  the version; I8–I10 do not.

## Migration Plan

New runs get v1. Existing runs without the field are legacy: `bsim list` marks
them, `bsim check --gate record` prints `LEGACY` (not PASS), and `advance` uses
only the gates applicable to v0. The live runs are not rewritten; a run that
needs the new contract starts a new run. Later issues add `min_schema` entries
for their gates; no global migration.
