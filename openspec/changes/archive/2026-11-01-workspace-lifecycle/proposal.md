# Proposal: workspace-lifecycle

## Why

Placement and creation now live in a workspace, but four requirements still speak
the case-root language: the archive requirement names the root, and two
run-protocol requirements call the run set a "workspace". A reader of the
authoritative spec cannot tell what the words mean. This change aligns the
lifecycle text with the model and confirms the archive lives inside the run set.

## What Changes

- The archive is `<workspace>/runs/.archive/` (already the structural behaviour);
  the requirement stops naming a case root.
- `bsim list` / `INDEX.md` keep labelling entries `case`; "workspace" in those
  requirements becomes "run set".
- Archive, restore and purge keep their semantics and audit row.
- 明确不做：no import/export change (they take paths), no doctor data-card row,
  no session binding.

## Capabilities

### New Capabilities

- none: `deployment` owns the archive location; `run-protocol` owns the commands
  and the derived index.

### Modified Capabilities

- `deployment`: the archive lives under the workspace's run set.
- `run-protocol`: lifecycle commands and index wording name the run set.

## Impact

- Owner files: `scripts/bsim/commands/archive.mjs` (text only),
  `scripts/bsim/commands/runs.mjs` (index wording), specs.
- Compatibility: paths are unchanged in structure; only the words move.
- Acceptance: the four scenario sets plus the existing archive/index tests.

## Decomposition

- source_issue: `2026-11-01-workspace-placement`
- change_count: 3
- this_change: 3/3
- carried_issues: none
- why_this_many: the four remaining lifecycle requirements fill the ceiling of
  this change; placement and creation already own theirs.
- not_split_because: archive location and index wording are one vocabulary
  correction; splitting them leaves half the spec saying "case root".
- landing_order: `workspace-placement` -> `workspace-creation` -> `workspace-lifecycle`

## Change Focus

- primary owner: `openspec/specs/run-protocol/spec.md` lifecycle block
- seam: protocol
- bounded question: does the authoritative text still mean what the code does
- adjacent contracts: placement (done), launch (doctor card)
- evidence seam: existing archive/index behaviour tests
- not in scope: import/export, doctor inventory, session
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md` + `run-protocol` delta
- discovery entry: `bsim archive|restore|purge`, `bsim index`
- earliest capture layer: the generated index header and the archive path
