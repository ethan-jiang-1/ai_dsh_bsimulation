# Proposal: workspace-launch

## Why

The workspace model is in place in code, but the two surfaces a user actually
reads — the README and the generated install manual — still described a case
root, and nothing could start the product *with* a workspace. This change closes
the distribution face: a start command, doctor rows that name the workspace, and
one manual that describes the model.

## What Changes

- `bsim start [--workspace] [--profile] [--port] [--dsh] [--dry-run]` resolves
  the workspace and execs the native profile with `BSIM_WORKSPACE`.
- `bsim doctor --data` lists `workspace` and `run-set` rows when the record has a
  workspace.
- `README.md` and the generated `_dist/安装手册.md` describe the product model,
  the three ways to name a workspace, `bsim start`, the data card, and the
  0.1.x → 0.2.0 migration; the repository is versioned 0.2.0.
- 明确不做：no second runtime, no port probing, no profile creation in `start`,
  no hand-edited manual.

## Capabilities

### New Capabilities

- none: `deployment` owns start/doctor; `distribution` owns the handoff.

### Modified Capabilities

- `deployment`: a start command and workspace-aware doctor rows.
- `distribution`: the generated handoff describes the workspace model.

## Impact

- Owner files: `scripts/bsim/commands/start.mjs`, `commands/doctor.mjs`,
  `checks/release/export-dist.mjs`, `README.md`, both `package.json` files.
- Compatibility: `dsh --profile bizsim` still works without `bsim start`;
  `--data`/`BSIM_CASES` stay readable and warn (T-022).
- Acceptance: the four scenario sets, `pnpm verify`, `pnpm test`, and a
  regenerated manual.

## Decomposition

- source_issue: `2026-11-01-workspace-launch`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one contract — the launch command, the doctor readback, and the
  two user documents describe the same model; four A/M requirements across two
  capabilities sit inside the ceiling.
- not_split_because: a command without documents, or documents the doctor does
  not check, is exactly the drift this change removes.
- landing_order: start → doctor rows → README → manual template → export-dist

## Change Focus

- primary owner: `scripts/bsim/commands/start.mjs`
- seam: distribution
- bounded question: how does a user launch the product on a chosen workspace, and
  do the documents tell the truth about it
- adjacent contracts: placement/creation (done), entry (page)
- evidence seam: `start --dry-run` tests, the release gate, a regenerated manual
- not in scope: onboarding UI, sandbox write boundary
- triggered policies: _backlog/triggers.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md` + one `distribution` delta
- discovery entry: `bsim start`, `bsim doctor --data`, `README`, `_dist/安装手册.md`
- earliest capture layer: the start command's resolution
