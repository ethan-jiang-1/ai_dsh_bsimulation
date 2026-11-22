# Proposal: cli-target-integrity

## Why

Two commands act on a target the caller did not name:

- `bsim clean <homeB> --yes` (a positional the command does not take) and
  `bsim clean --yes` (no `--home`) both clean the **ambient** home and delete
  *its* setup record; `bsim index <runs>` writes `INDEX.md` into the resolved
  default run set ([BUG-207](../../../_backlog/bugs/BUG-207-cli-target-fallback.md)).
- `bsim restore --to /tmp/elsewhere` and `bsim migrate-case <old> /tmp/x` create
  a case bundle **outside** any `<workspace>/runs/`, where `bsim list` and the
  cockpit can never see it
  ([BUG-209](../../../_backlog/bugs/BUG-209-restore-target-outside-runset.md)).

No command validates its positional arity, and `clean`/`uninstall` fall back to
`DSH_HOME` when their documented `--home` is absent.

## 可观察断言

- 入口: `bsim clean <path> --yes`, `bsim clean --yes`, `bsim index <path>`,
  `bsim restore <archived> --to <outside>`, `bsim migrate-case <old> <outside>`.
- 看到: each refuses, names the offending argument or the missing `--home`, the
  named target is untouched, and no case is created outside a run set.
- 反例: remove the arity guard; `every command refuses a positional it does not
  take` goes red and `clean` deletes the ambient home's record again.

## What Changes

- `parseCommand`'s callers gain one arity rule: every command declares
  `positionalMax`, and an extra positional is an error naming the argument.
- `clean` and `uninstall` require an explicit `--home` (their usage already says
  so) and keep `--yes` / global-home refusals first.
- `restore --to` and `migrate-case` require the target to be a case leaf under a
  run set (`<workspace>/runs/<case>`), after the protected-root check.
- 明确不做：no new flag, no change to legal invocations, no change to the
  protected-root list, no change to `import` (its own target rule is recorded as
  a residual).

## Capabilities

### New Capabilities

- none: `deployment` owns the command surface and the run-set location.

### Modified Capabilities

- `deployment`: adds the rule that a command acts on the target it declares.

## Impact

- Owner files: `packages/bizsim-pack/scripts/bsim/args.mjs`,
  `packages/bizsim-pack/scripts/bsim/cli.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/*.mjs`,
  `packages/bizsim-pack/src/lib/paths.mjs`,
  `packages/bizsim-pack/src/lib/case-archive.mjs`,
  `tests/cli/command-arity.e2e.mjs`, `tests/cli/target-argument.e2e.mjs`,
  `tests/cli/commands-errors.e2e.mjs`, `tests/cli/init-workspace.e2e.mjs`,
  `tests/lib/case/case-archive.spec.mjs`, `checks/test/suite-census.json`,
  `checks/release/artifact-manifest.json`, `_dist/安装手册.md`.
- Compatibility: every documented invocation behaves as before; `--home` is now
  truly required for `clean`/`uninstall`; `--to` must land in a run set.
- Acceptance: the two named regressions red then green; a legal invocation of
  each command still works; the arity table matches every usage line.

## Decomposition

- source_issue: `BUG-207-cli-target-fallback`
- change_count: 1
- this_change: none
- carried_issues: `BUG-209-restore-target-outside-runset`
- why_this_many: one rule: a command acts only on the target it declares.
- not_split_because: the argument rule and the target-location rule are the two
  halves of "the target is what the caller named"; splitting leaves one half.
- landing_order: 1/1.

## Change Focus

- primary owner: `scripts/bsim/args.mjs` + `cli.mjs` (arity), `lib/paths.mjs`
  (`assertRunSetChild`)
- seam: state
- bounded question: which target may a command act on, and what makes it explicit?
- adjacent contracts: the `--yes` and global-home refusals; the protected-root
  list; the case-archive location rule.
- evidence seam: the real CLI (exit code, stderr, untouched targets).
- not in scope: `import`'s target rule (residual), the callers' output format.
- triggered policies: `CHARTER.md` (one writer; a write stays in the run set)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `assertPositionalLimit` + `assertRunSetChild`
- discovery entry: `bsim --help` and each command's usage line
- earliest capture layer: the argument parser
