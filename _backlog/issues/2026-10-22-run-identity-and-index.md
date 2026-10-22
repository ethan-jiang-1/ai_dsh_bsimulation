# Issue: Give each run an immutable record and an index

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The old Harness published a `RUN_RECORD.md` and a project `INDEX.md`; a new
agent could list runs, see which BP revision and question each used, and continue
one without guessing the latest. The current `run_id` is the directory basename,
`state.json` has no schema/harness version, and there is no `bsim list` or run
index. `checks/audit/runs.mjs` is a dev-only read-only enumeration; `runs/` is
gitignored; continuation is filesystem archaeology.

Expected: each new run writes a write-once identity record with its id, schema
version, created-with version, run type, BP hash, and created_at; `state.json`
validates the same identity fields; `bsim list` shows runs with phase, status,
updated_at, schema, and the current decision question without choosing a
"latest"; the playbook explains how to continue an existing run and why it must
not guess the latest. Legacy runs without a schema version are marked, never
silently upgraded.

## 当前情况

- `packages/bizsim-pack/src/lib/init.mjs` sets `run_id` to
  `path.basename(dir)` and writes `RUN.md`; `state.mjs` validates only a
  non-empty `run_id`.
- `packages/bizsim-pack/src/lib/state.mjs` has no `run_schema_version` or
  `created_with`; `created_at` exists but has no provenance meaning.
- `packages/bizsim-pack/scripts/bsim/cli.mjs` has no `list`/`index` command;
  `checks/audit/runs.mjs` is a dev tool, not a product surface.
- `.gitignore` ignores `runs/*`, so an index inside `runs/` is local data, not a
  committed catalog. That is acceptable for product data, but the index must be
  regenerable.
- `docs/guides/61-run-playbook.md` starts a new run and never says how to
  continue an existing one.
- The old evidence is
  `<old-harness>/_project-review/_simulation_runs/INDEX.md`
  and `RUN_RECORD.md`; `START_HERE.md` "Continue an Existing Run"; `COMMANDS.md`
  "never guess the latest".
- The project-runtime comparison calls this high severity and additive: it can
  land before any project layer.

## 决议

**Run identity stays the directory slug; add a write-once `RUN_RECORD.md` and a
read-only `bsim list`.** The record is a projection of the identity fields
written at init, not a second state authority: `state.json` remains the only
mutable state and cross-checks the record. `run_schema_version` is introduced
here as the global run-contract version; I2–I7 bump it. There is no UUID
`run_key` in v1.

Decisions:

- **Identity:** `run_id` = directory basename at init. A rename that leaves
  `state.run_id` and the basename mismatched is **warned**, not auto-reidentified.
  A UUID would survive a rename but add a second identifier; rename is not a real
  workflow yet.
- **Record carrier:** `RUN_RECORD.md` with a small `## Identity` table
  (`run_id`, `run_schema_version`, `created_with`, `created_at`, `run_type`,
  `bp_sha256`). It is written once by `init` and never rewritten by `bsim`. A
  hand edit is detected by the state cross-check, not by a digest.
- **Question:** the record does **not** duplicate the decision question. The
  question stays on the human page `RUN.md` (`## Decision question`); `bsim list`
  reads it and prints `(H0 pending)` while it is the init placeholder. This keeps
  the record write-once and the question single-owner. After I3 the question is
  also available from `frame/GOAL.md`; the list prefers the frame when present.
- **Index:** `bsim list` prints a table and supports `--json`; `bsim index`
  regenerates `runs/INDEX.md` from the same records. The index is derived data
  and never becomes state. No command selects a "latest" run.
- **Version:** new runs get `run_schema_version: 1`; a run without the field is
  `legacy`. A gate declares `min_schema`; a gate above the run's version is
  reported as `legacy: skipped (requires vN)` and **never PASS**. Old gates still
  run. There is no migration engine; a run that needs the new contract starts a
  new run.
- **`created_with`:** the pack version (`dsh-bizsim-pack@0.1.0`), not a git hash;
  it answers "which pack created this run", not "which commit is current".

## 方案与取舍

- Do not add a project runtime just to get an index; a per-run identity record
  plus a regenerated `runs/INDEX.md` is enough for one user.
- The record is write-once and derived from the init inputs; the state is the
  authority. A mismatch fails `bsim check`, but the record is never the thing
  `bsim` advances.
- Keep `runs/` gitignored; the record is product data. If a run is published, the
  FINAL is the public artifact, not the whole bundle.
- A UUID `run_key` is rejected for v1: it would add a second identifier and a
  second rename path before rename is a real workflow. The warning is enough.
- `bsim list` must not sort-and-pick; it lists all runs. The human chooses.
- The record does not carry the question: a write-once record cannot hold a
  value that is only known at H0; the question belongs to `RUN.md`/`frame/GOAL.md`.

## 未决问题

None blocking. The change design owns the exact `RUN_RECORD.md` table parser and
the `bsim list` column widths; both are mechanical. The legacy policy is fixed:
missing version = legacy, skipped gate ≠ PASS, no migration.

## 下一步

One `run-protocol`/CLI change, additive. Red tests first:

- a fresh run writes `RUN_RECORD.md` once with id/schema/created_with/BP hash;
- `state.json` validates the identity fields; a record/state mismatch fails;
- `bsim list` shows phase/status/updated_at/schema and does not choose a latest;
  `--json` is stable for probes;
- a renamed run directory is warned, not silently re-identified;
- a legacy run (no `run_schema_version`) is listed as legacy and a `min_schema`
  gate is skipped with a named reason, not PASS;
- `bsim index` regenerates a derived `runs/INDEX.md` and never writes
  `state.json`;
- the playbook’s continuation path reads the record + `CURRENT.md`, then proposes
  one safe action.

## 验收标准

- `bsim init` writes a write-once run record with `run_id`, schema version,
  created-with version, created_at, run type, and BP hash.
- `state.json` carries and validates `run_schema_version` and `created_with` for
  new runs; a missing version is legacy, not an error.
- `bsim list` prints runs with phase, status, updated_at, schema, and the current
  question (or `(H0 pending)`); it never silently chooses a latest run.
- `bsim index` (or the list command) regenerates a Markdown/JSON index from the
  run records; it never writes state.
- A rename mismatch warns; a legacy run is marked and a new gate is skipped,
  never passed.
- The playbook has a "continue an existing run" path that reads the record and
  `CURRENT.md`, then proposes one safe action.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; the negative tests
  cover the record mismatch, the rename warning, and the legacy skip.

## 依赖与顺序

- Depends on: I0b (flat-run decision) so the record does not grow project fields.
- Unlocks: I2 (schema version for the source ledger), I3 (schema version for the
  frame), I5 (schema version for D-ID/FINAL), I8 (a stable run identity for
  rerun routing).
- This is the pilot issue: it is the only promoted issue that adds a capability
  without changing an existing contract.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §2–§4.

## Change map

- change_count: 1
- changes: 2026-10-22-run-record-and-index
- why_this_many: identity, record, list, and continuation are one navigation
  contract; splitting them would create a record no one can query
- not_split_because: an index without a record is stale; a record without a list
  is still archaeology
- landing_order: 1/1

## 落地关联

- change: `2026-10-22-run-record-and-index` (archived 2026-10-22)
