# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/case/case-export.spec.mjs` :: `a symlink --out inside the case is refused`
- [x] 1.2 `tests/cli/adopt.e2e.mjs` :: `a missing caseDir is a usage error even inside a run`
- [x] 1.3 `tests/cli/commands-errors.e2e.mjs` :: `a boolean flag does not consume the next positional`
- [x] 1.4 `tests/cli/runs.e2e.mjs` :: `list and index refuse a run bundle as workspace`
- [x] 1.5 `tests/cli/runs.e2e.mjs` :: `a valueless --workspace is a usage error`
- [x] 1.6 `tests/lib/case/case-archive.spec.mjs` :: `a failed purge audit leaves the case and names the failure`
- [x] 1.7 `tests/lib/cockpit/cockpit.e2e.mjs` :: `final refuses a symlink outside the case and non-GET methods`

## 2. Implementation

- [x] 2.1 `case-export.mjs`: lexical containment + symlink target refusal
- [x] 2.2 `args.mjs`: the boolean flag set
- [x] 2.3 `adopt.mjs`: a missing `<caseDir>` is usage
- [x] 2.4 `runs.mjs`: a valueless `--workspace` is usage
- [x] 2.5 `workspace.mjs`: a run bundle is refused
- [x] 2.6 `case-archive.mjs`: audit before delete
- [x] 2.7 `routes.mjs`: GET-only, regular file

## 3. Sighting

- [x] 3.1 Real entry: the seven commands/routes run through their real entries
- [x] 3.2 Falsifier: restore any one guard; its named regression goes red

## 4. Landing

- [x] 4.1 `pnpm test:census`
- [x] 4.2 `pnpm backlog:prove-red` for BUG-168/169/170/171/172/173/174
- [x] 4.3 `pnpm test:spec`, `pnpm test:e2e`, `pnpm export-dist` re-cut, `pnpm verify:fast`

## Delivery Record

- 外部行为: `bsim export --out` judges the target by its own path and refuses a symlink (the outside file and the link are untouched); `bsim adopt` requires `<caseDir>` and a boolean `--move` does not consume it; `list`/`index` refuse a run bundle and a valueless `--workspace` is a usage error; a failed purge audit leaves the archived case and sidecar; and `/bizsim/final` serves only a GET of a regular file inside the case.
- 影响面: `packages/bizsim-pack/src/lib/case-export.mjs`, `packages/bizsim-pack/src/lib/case-archive.mjs`, `packages/bizsim-pack/src/lib/workspace.mjs`, `packages/bizsim-pack/scripts/bsim/args.mjs`, `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`, `packages/bizsim-pack/scripts/bsim/commands/runs.mjs`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `tests/lib/case/case-export.spec.mjs`, `tests/lib/case/case-archive.spec.mjs`, `tests/cli/adopt.e2e.mjs`, `tests/cli/commands-errors.e2e.mjs`, `tests/cli/runs.e2e.mjs`, `tests/lib/cockpit/cockpit.e2e.mjs`, `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`, `_dist/安装手册.md`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: the seven tests run by name before the fix (all red) and after (all green); `pnpm test:spec` (77 files), `pnpm test:e2e` (47 files), `pnpm test:census` (175 suites); `pnpm export-dist` re-cut; `pnpm verify:fast`; `pnpm backlog:prove-red` for BUG-168/169/170/171/172/173/174.
- 证据坐标: `tests/lib/case/case-export.spec.mjs` :: `a symlink --out inside the case is refused`; `tests/cli/adopt.e2e.mjs` :: `a missing caseDir is a usage error even inside a run`; `tests/cli/commands-errors.e2e.mjs` :: `a boolean flag does not consume the next positional`; `tests/cli/runs.e2e.mjs` :: `list and index refuse a run bundle as workspace`, `a valueless --workspace is a usage error`; `tests/lib/case/case-archive.spec.mjs` :: `a failed purge audit leaves the case and names the failure`; `tests/lib/cockpit/cockpit.e2e.mjs` :: `final refuses a symlink outside the case and non-GET methods`.
- 先红检查: before the fix the symlink `--out` was replaced by a tar inside the case, adopt moved the cwd run, `--move` ate the case positional, list/index wrote `<run>/runs/INDEX.md`, a valueless `--workspace` listed an ancestor, the purge lost the case before the audit failed, and the FINAL route served `TOP-SECRET-OUTSIDE-THE-CASE` to GET/POST/HEAD.
- 未执行的检查: full `pnpm verify` (including `pack-install`) at the branch close; no L1-L4 face (CLI/route boundaries).

## Review and corrections

The independent review found the export symlink guard was gated on `existsSync` (a dangling link slipped through), the run-bundle refusal keyed on `state.json` alone (a project with its own state file was misrefused), and the lstat branch had no red proof. All fixed: the target is lstatted unconditionally, a run bundle also needs `RUN_RECORD.md`, and the 168 test covers a dangling link outside the case.

## Deviation Register

- deviations: the old `adopt` test asserted the cwd resolution; it now asserts the usage error (the card's contract). The run-bundle refusal reuses the resolver's message, so `workspaceOfInput` and `assertWorkspace` name the same parent.
