# Proposal: run-set-bootstrap-write

## Why

`ensureRunsDir` and `writeRunSetMarker` create `<workspace>/runs/.gitignore` and
`.bizsim.json` with `existsSync` + `writeFileSync`. A dangling symlink is invisible
to `existsSync` (false) and `writeFileSync` follows it, so `bsim init` on a
workspace whose `runs/.gitignore` is a dangling link creates the link target
outside the project
([BUG-203](../../../_backlog/bugs/BUG-203-run-set-bootstrap-follows-symlink.md)).
The run-set containment rule refused a symlinked `runs/` itself but never a
symlink at these two bootstrap names.

## 可观察断言

- 入口: `bsim init` on a workspace whose `runs/.gitignore` (or `.bizsim.json`) is
  a symlink to a nonexistent outside path.
- 看到: the command fails naming the link, the outside path is not created, and
  the link is left untouched; a normal workspace still gets both files once.
- 反例: restore the bare `existsSync`/`writeFileSync`; the named regression goes
  red and the outside path appears with `*`.

## What Changes

- `ensureRunsDir`/`writeRunSetMarker` `lstat` the bootstrap name first: a symlink
  is refused by name; an existing regular file is kept; a missing one is created
  once (`wx`-grade: never rewritten).
- A new `deployment` requirement records the rule and its two scenarios; a
  spec-trace row is added before the archive.
- 明确不做：no new bootstrap file, no change to the run-set refusal for `runs/`
  itself (BUG-193), no change to case creation.

## Capabilities

### New Capabilities

- none: `deployment` already owns workspace writes.

### Modified Capabilities

- `deployment`: adds the run-set bootstrap write rule (`.gitignore`/`.bizsim.json`
  are created, never followed).

## Impact

- Owner files: `packages/bizsim-pack/src/lib/case-create.mjs`,
  `tests/cli/init-workspace.e2e.mjs`, `docs/spec-trace.md`,
  `checks/test/suite-census.json`, `checks/release/artifact-manifest.json`,
  `_dist/安装手册.md`.
- Compatibility: a normal first init writes both files exactly as before; a
  regular existing file is not rewritten; the refusal only adds the symlink case.
- Acceptance: the named regression red then green; the outside path never appears.

## Decomposition

- source_issue: `BUG-203-run-set-bootstrap-follows-symlink`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: one rule (bootstrap files are created, never followed) at one
  owner.
- not_split_because: the two files share the same write path and the same guard.
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/case-create.mjs` (`ensureRunsDir`, `writeRunSetMarker`)
- seam: state
- bounded question: may a bootstrap write follow a symlink at its own name?
- adjacent contracts: the run-set refusal (BUG-193); the `.gitignore` one-shot
  write; the marker never rewritten.
- evidence seam: the real `bsim init` command.
- not in scope: the case readers (already fixed), the predicate (BUG-202), the
  probe/gate attribution (205/206).
- triggered policies: `CHARTER.md` (one state writer; writes stay in the project)

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `lib/case-create.mjs`
- discovery entry: `bsim init`
- earliest capture layer: the bootstrap writer
