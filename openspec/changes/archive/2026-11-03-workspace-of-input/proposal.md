# Proposal: workspace-of-input

## Why

Three implementations answer "which directory is the workspace", and only one of
them knows that a run set is not a workspace:

- `src/lib/workspace.mjs#resolveTarget` classifies a path as `run`, `runSet`, or
  `workspace`; `bsim start` uses it.
- `scripts/bsim/commands/runs.mjs#workspaceAt` (list, index, ...) treats every
  explicit path as a project directory and appends `runs/`.
- `bsim doctor` writes its own `--workspace || BSIM_WORKSPACE || setup` chain and
  does the same.

So passing the run set — a plausible mistake, and the exact directory this
repository keeps its dev runs in — yields a nested `<runSet>/runs` that does not
exist. `bsim list` prints "(no runs)" and `bsim doctor` prints
`PASS run-set: .../runs/runs`. The user reads "my cases are gone" instead of
"you passed the wrong directory".

## What Changes

- `lib/workspace.mjs` gains `workspaceOfInput(value, source)`: it requires a
  directory, refuses a path that qualifies as a run set and not as a workspace
  (naming the parent), and otherwise returns `{ workspace, runSet, source }`.
- `list`/`index`/... and `bsim doctor` call it instead of their own copies;
  doctor renders the refusal as `FAIL workspace`.
- Two negative tests (list and doctor on a run set) and one positive test (the
  project directory and its ancestor still resolve).
- 明确不做：不改 `resolveTarget` 的既有分类（run / runSet / workspace），不改
  `runs/` 的判据（marker 或 `state.json` 子目录），不引入第二套发现规则。

## Capabilities

### New Capabilities

- none: `deployment` owns workspace resolution.

### Modified Capabilities

- `deployment`: one ADDED requirement pinning a single resolver for workspace
  input; existing requirement text is unchanged.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/workspace.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs`,
  `tests/cli/workspace-resolve.test.mjs`, `tests/cli/setup.test.mjs`,
  `docs/spec-trace.md`.
- Compatibility: an input that used to read as empty now fails with a remedy. A
  project directory, its ancestor, and a recorded workspace behave as before.
- Acceptance: the three tests plus `pnpm verify`, `pnpm test`,
  `pnpm openspec:check` green.

## Decomposition

- source_issue: `2026-11-03-run-set-accepted-as-workspace`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one judgement, one function, three call sites.
- not_split_because: fixing one call site would leave the same input with two
  answers, which is the defect.
- landing_order: workspace-of-input

## Change Focus

- primary owner: `openspec/specs/deployment/spec.md` (run-set discovery)
- seam: state
- bounded question: what does a workspace input mean, and who decides?
- adjacent contracts: `run-protocol` (a workspace is not a run), `distribution`
  (where the product writes)
- evidence seam: `tests/cli/workspace-resolve.test.mjs` (a run set refused) and
  `tests/cli/setup.test.mjs` (doctor refuses it)
- not in scope: the classifier itself, the `runs/` marker rules
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/deployment/spec.md`
- discovery entry: `docs/design/10-architecture.md` (workspace, run set, session)
- earliest capture layer: `bsim list --workspace <run set>`
