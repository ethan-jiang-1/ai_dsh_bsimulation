# Issue: Give each run an immutable record and an index

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The old Harness published a `RUN_RECORD.md` and a project `INDEX.md`; a new
agent could list runs, see which BP revision and question each used, and continue
one without guessing the latest. The current `run_id` is the directory basename,
`state.json` has no schema/harness version, and there is no `bsim list` or run
index. `checks/audit/runs.mjs` is a dev-only read-only enumeration; `runs/` is
gitignored; continuation is filesystem archaeology.

Expected: each run writes a write-once record with its id, schema version,
created-with version, BP hash, question, and created_at; `bsim` can list runs
with phase/status/updated_at; the playbook explains how to continue an existing
run and why it must not guess the latest.

## 当前情况

- `packages/bizsim-pack/src/lib/init.mjs` sets `run_id` to
  `path.basename(dir)` and writes `RUN.md`; `state.mjs` validates only a
  non-empty `run_id`.
- `packages/bizsim-pack/src/lib/state.mjs` has no `run_schema_version`,
  `created_with_harness_version`, or `created_at` semantics beyond ISO strings.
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

## 未决问题

- Run identity: keep `run_id` as the directory slug and add a write-once
  `run_key` UUID, or make `run_id` a UUID? The former preserves paths and tests;
  the latter survives rename. A rename that leaves state/run_dir mismatched
  should at least warn.
- Record carrier: `RUN.md` is already the human page; add a small
  `RUN_RECORD.md` (JSON front matter or a table) or extend `state.json`? A
  write-once record plus mutable state is the old split; keep it minimal.
- Index: `bsim list` printing a table, `bsim index` regenerating
  `runs/INDEX.md`, or both? A JSON `--json` output is useful for probes.
- Version fields: `run_schema_version: 1` and `created_with` (pack version or
  git short hash) are enough; do not add four-surface version sync.
- Continuation: read the record, then `CURRENT.md`, then one safe action; never
  infer the latest run from mtime.

## 下一步

One `run-protocol`/CLI change, additive. Red tests:

- a fresh run writes a record with id/schema/created_with/BP hash;
- `bsim list` shows phase/status/updated_at and does not pick a "latest";
- a renamed run directory is detected or warned, not silently re-identified;
- the playbook's continuation route reads the record, not mtime.

## 方案与取舍

- Do not add a project runtime just to get an index; a per-run record plus a
  regenerated `runs/INDEX.md` is enough for one user.
- The index is derived data; it must not become a second state authority.
- Keep `runs/` gitignored; the record is product data. If a run is published,
  the FINAL is the public artifact, not the whole bundle.
- A UUID `run_key` is optional; the warning on a slug/state mismatch may be
  enough until rename becomes a real workflow.

## 验收标准

- `bsim init` writes a write-once run record with `run_id`, schema version,
  created-with version, created_at, BP hash, and question.
- `state.json` validates the record fields; a mismatch fails.
- `bsim list` prints runs with phase, status, updated_at, and question; it does
  not silently choose a latest run.
- `bsim index` (or the list command) regenerates a Markdown/JSON index from the
  run records; it never writes state.
- The playbook has a "continue an existing run" path that reads the record and
  CURRENT, then proposes one safe action.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green.

## Change map

- change_count: 1
- changes: 2026-10-22-run-record-and-index
- why_this_many: identity, record, list, and continuation are one navigation
  contract; splitting them would create a record no one can query
- not_split_because: an index without a record is stale; a record without a list
  is still archaeology
- landing_order: 1/1

## 落地关联

- change: none yet
