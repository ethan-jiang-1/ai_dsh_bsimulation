# Proposal: 2026-10-27-case-root-resolution

## Why

After setup, `bsim list` in a fresh shell without `BSIM_CASES` falls back to
`./runs`, not the configured case root. The setup record already knows the root
but the read path does not consult it. Separately, `bsim init` only refuses the
pack and the profiles tree; an agent that passes a path under
`$DSH_HOME/sessions`, `$DSH_HOME/bizsim`, or `workspace-documents` can pollute
the host's own state.

## What Changes

- One `resolveCasesRoot` owns the order: positional root, `BSIM_CASES`, the
  unique setup record's `casesRoot`, then `./runs` with a warning.
- With more than one profile record and no explicit/env root, the resolver
  fails and names the profiles instead of guessing.
- `bsim list` and `bsim index` use the resolver; `bsim index` keeps its
  generated-file guard.
- One `assertCaseRoot` owns the protected roots (pack, profiles, sessions,
  `bizsim`, `workspace-documents`, and the home root); `init`, `list`, and
  `index` use it where a write is possible.
- 明确不做：no home registry, no directory scan for projects, no change to
  `bsim init`'s explicit-path argument, and no automatic creation of a root.

## Capabilities

### New Capabilities

- none: `deployment` owns the data root and `run-protocol` owns `bsim init`.

### Modified Capabilities

- `deployment`: case-root discovery consults the setup record.
- `run-protocol`: a case cannot be created inside a DSH-owned root.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`,
  `packages/bizsim-pack/src/lib/init.mjs`,
  `packages/bizsim-pack/scripts/bsim/env.mjs`, and the list/index/init tests.
- Compatibility: an explicit root and `BSIM_CASES` behave as before; the setup
  record is a new fallback; a single record is unambiguous, multiple records
  require an explicit choice.
- Acceptance: a setup-only shell lists the configured root; a multi-profile
  shell without env fails with a named list; `init` refuses sessions/bizsim/
  workspace-documents; `pnpm verify` and `pnpm test` are green.

## Decomposition

- source_issue: `2026-10-27-case-root-resolution`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one "case root has one resolver" contract; discovery and the
  protected-root guard must agree on the same set of roots.
- not_split_because: a resolver without guards still lets init write into
  session state; guards without a resolver still leave list on `./runs`.
- landing_order: resolver -> list/index -> guard -> init/index -> tests/docs.

## Change Focus

- primary owner: `deployment` case-root discovery, with `run-protocol` for init
- seam: config
- bounded question: in a shell with no `BSIM_CASES`, which directory does
  `bsim list` use, and which directories may never hold a case?
- adjacent contracts: `deployment` setup record, `run-protocol` case layout
- evidence seam: a temp home/setup plus a shell without `BSIM_CASES`
- not in scope: scanning, auto-registration, a second home registry
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md` + one `run-protocol` delta
- discovery entry: `bsim list` / `bsim index` / `bsim init`
- earliest capture layer: `resolveCasesRoot` + `assertCaseRoot`
