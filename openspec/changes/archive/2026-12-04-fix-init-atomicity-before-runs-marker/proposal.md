# Proposal: fix-init-atomicity-before-runs-marker

## Why

Running `bsim init --question "## Not a valid question"` on a clean workspace exits with code 2 as expected when `writeRunMd` rejects structural Markdown headings inside `--question`, but `lifecycle.mjs` already created `<workspace>/runs/`, `runs/.bizsim.json`, and `runs/.gitignore` beforehand (`BUG-447`).

## 可观察断言

- 入口: `bsim init --workspace <clean-dir> --bp <file> --type quick_review --question "## Not a valid question"`
- 看到: CLI exits 2 with `question would be read as structure` and `<clean-dir>/runs/` does not exist afterward.
- 反例: reverting `ensureRunsDir`/`writeRunSetMarker` back before `initRun` makes `tests/cli/init-workspace.e2e.mjs :: init refuses structural --question without creating runs/ or .bizsim.json` fail red.

## What Changes

- Validate rendered `RUN.md` question structure (`renderValidatedRunMd`) in `packages/bizsim-pack/src/lib/init.mjs` before creating `runs/`.
- Defer `ensureRunsDir` + `writeRunSetMarker` in `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` until `initRun` succeeds when `runs/` did not pre-exist (preserving pre-existing symlinked-marker guards).
- Add regression test in `tests/cli/init-workspace.e2e.mjs`.
- 明确不做：不改变已存在 `runs/` 目录的错误处理与 symlink 拒收行为。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/init.mjs`, `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`
- Compatibility: backward-compatible; existing workspaces with pre-existing `runs/` keep identical symlink checks.
- Acceptance: `tests/cli/init-workspace.e2e.mjs`, `tests/cli/ingest-init.spec.mjs`, `pnpm verify:fast`.

## Decomposition

- source_issue: `BUG-447-init-failed-question-leaves-runs-marker`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: solo contract bug under `platform/deployment::Case creation writes atomically under the workspace run set`
- not_split_because: single atomic init path across `lifecycle.mjs` and `init.mjs`
- landing_order: 1

## Change Focus

- primary owner: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`
- seam: protocol
- bounded question: Does a failed `bsim init` (e.g., structural `--question`) leave a clean workspace with zero `runs/` residue?
- adjacent contracts: `packages/bizsim-pack/src/lib/init.mjs`
- evidence seam: `tests/cli/init-workspace.e2e.mjs`
- not in scope: cockpit UI, `adopt`, `ingest`
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/platform/deployment/spec.md`
- discovery entry: `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs`
- earliest capture layer: `tests/cli/init-workspace.e2e.mjs`
