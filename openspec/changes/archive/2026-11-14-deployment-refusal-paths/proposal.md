# Proposal: deployment-refusal-paths

## Why

Two rejection/move paths cross the deployment boundary this repo already owns:

- [`BUG-056`](../../../_backlog/bugs/BUG-056-init-bp-unreadable-leaves-run-set.md): `bsim init` validates that the BP exists and is a file, but not that it is readable; the failed read happens after `ensureRunsDir`, leaving `runs/.bizsim.json` and `.gitignore`.
- [`BUG-062`](../../../_backlog/bugs/BUG-062-restore-sidecar-basename-escapes-runs.md): `bsim restore` joins the sidecar's `original_basename` without `path.basename` or a runs-root check, so an edited sidecar can move a case out of `<workspace>/runs`.

`BUG-065` (`setup` creates the bare profile before the pack preflight) was triaged
as **not a bug**: the current deployment spec and D97 explicitly allow creating
the bare web profile when missing, and the failed run writes no setup record. It
is closed `不修`, not carried here.

## 可观察断言

- 入口: `bsim init --bp <unreadable-file>` on a fresh workspace; `bsim restore <archived>` after editing the sidecar's `original_basename`.
- 看到: the init exits non-zero with no `runs/`; the restore either stays inside `<workspace>/runs` with a sanitized basename or refuses without moving the case.
- 反例: remove the readability precheck or `path.basename`; the two named e2e tests go red.

## What Changes

- `bsim init` probes the BP's readability before `ensureRunsDir`/marker; a rejected init leaves no run-set file.
- `bsim restore` derives the default target from `path.basename(original)` and requires the target's parent to stay inside the original runs root; explicit `--to` keeps the existing boundary checks.
- 明确不做：changing what a valid BP is, adding a new flag, changing the archive sidecar schema, or changing the allowed bare-profile behavior.

## Capabilities

### New Capabilities

- none: `deployment` owns init/restore boundaries.

### Modified Capabilities

- `deployment`: the rejected-init precheck and the restore default target.

## Impact

- Owner files: `scripts/bsim/commands/lifecycle.mjs`, `src/lib/case-archive.mjs`, `tests/cli/case-creation.e2e.mjs`, `tests/cli/archive.e2e.mjs`.
- Compatibility: a readable BP and a normal sidecar behave exactly as before; malformed input is refused before the move/write.
- Acceptance: two red-first e2e tests, `pnpm test`, `pnpm verify:fast`, and `pnpm backlog:prove-red` for both bugs.

## Decomposition

- source_issue: `BUG-056-init-bp-unreadable-leaves-run-set`
- change_count: 1
- this_change: none
- carried_issues: `BUG-062-restore-sidecar-basename-escapes-runs`
- why_this_many: one deployment rejection/move boundary; the two paths share the "refuse before writing/moving" rule.
- not_split_because: splitting them would create two carriers for the same boundary and two reviews of the same invariant.
- landing_order: not applicable (one change).

## Change Focus

- primary owner: `deployment` (init/restore)
- seam: protocol
- bounded question: What does a rejected init or restore leave behind?
- adjacent contracts: `assertCaseRoot`, `ensureRunsDir`, archive sidecar.
- evidence seam: CLI e2e with temp workspaces.
- not in scope: setup profile creation, BP content validation, archive schema.
- triggered policies: none.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `bsim init` precheck and `restoreCase`'s default-target derivation
- discovery entry: `bsim init`, `bsim restore`
- earliest capture layer: CLI tests
