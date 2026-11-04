# Proposal: 2026-11-04-case-creation-hardening

## Why

`bsim init` writes the run set (the `runs/` directory, `.gitignore`, and the
`.bizsim.json` marker) before it validates `--slug`. A rejected invocation
therefore leaves product-shaped residue in a user's project, contradicting the
command's own comment at `commands/lifecycle.mjs:34-35`. The same seam also lets
`bsim adopt` copy straight into the final `case-*` directory: a thrown copy or a
killed process leaves a half case, and only a count mismatch rolls back.

The rules that should prevent this are duplicated: the slug pattern appears in
`init`, `adopt`, and the cockpit route; `RUN_TYPES` has a canonical list plus
two copies. This is one contract question with two write paths, not two
independent behaviors.

## What Changes

- `bsim init` validates workspace, slug, BP, and run type before it creates any
  run-set file; a rejected invocation leaves the workspace unchanged.
- `bsim adopt` copies into a staging directory, verifies the copy, writes the
  migration record inside staging, and renames once; an exception or a failed
  verification leaves no `case-*` and no staging directory.
- One module owns the case-input rules: slug pattern/default, run-type
  validation, and the run-set directory/`.gitignore` preparation. `init`,
  `adopt`, and the cockpit route call it; the `.bizsim.json` marker stays
  init's write because only init creates a run set before a case exists.
- The cockpit keeps its own claim protocol; this change does not merge claim and
  rename.
- 明确不做：a schema/version bump, a second state writer, a change to the
  run-set marker format, a full `createCase` merge, or any change to a valid
  create's artifacts.

## Capabilities

### New Capabilities

- none: `deployment` already owns workspace writes and case creation outside the
  pack.

### Modified Capabilities

- `deployment`: a rejected case write leaves the workspace unchanged; `adopt`
  is staged and verified before it becomes visible.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`,
  `packages/bizsim-pack/src/lib/init.mjs`,
  `packages/bizsim-pack/src/cockpit/new-case.mjs`, new `case-create.mjs` and
  `case-adopt.mjs` under `packages/bizsim-pack/src/lib/`, and their tests.
- Compatibility: `run_schema_version` unchanged; a valid `init`/`adopt` produces
  the same bundle; the marker is still written by `init` and still one-shot.
- Acceptance: the bug's repro exits non-zero with no `runs/` on a fresh
  workspace; a fault-injected `adopt` leaves no `case-*`; a concurrent init has
  exactly one winner.

## Decomposition

- source_issue: `2026-11-04-init-writes-before-validation`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one observable guarantee (no residue on rejection) across the
  two case-write paths; both paths share the same creation seam and the same
  test surface.
- not_split_because: splitting `init` from `adopt` would land a half fix and
  leave the same duplicated rules in two places.
- landing_order: none

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` +
  `src/lib/init.mjs`
- seam: state
- bounded question: can a rejected or failed case write leave product-shaped
  residue in the workspace?
- adjacent contracts: `deployment` workspace-write refusal, `run-protocol`
  `bsim init` seeding and the single state writer
- evidence seam: `tests/cli/init-workspace.test.mjs`,
  `tests/cli/adopt.test.mjs`, a fault-injected copy in `tests/lib/case/`
- not in scope: merging the cockpit claim protocol with init's atomic rename;
  changing the run-set marker or `.gitignore` bytes
- triggered policies: `openspec/policies/evidence-and-claims.md` (red test
  first), `openspec/policies/simple-reliable-control.md` (one owner)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `bsim init`/`bsim adopt` help + `tests/cli/`
- earliest capture layer: `tests/cli/init-workspace.test.mjs` +
  `tests/cli/adopt.test.mjs`
