# Proposal: case-move-containment

## Why

Five shipped commands move or create a case by a *lexically* checked target and
then let `path.join` + `mkdirSync` + `renameSync` follow whatever the path
resolves to:

- `bsim archive <runs>/case-x --yes` with `<runs>/.archive` a symlink moves the
  case (and its sidecar) outside the run set ([BUG-216](../../../_backlog/bugs/BUG-216-archive-destination-symlink.md));
- `bsim archive <runs>/case-link --yes` with `case-link` a symlink archives the
  link and writes the audit row into the original case ([BUG-219](../../../_backlog/bugs/BUG-219-archive-symlink-source.md));
- `bsim restore <archived> --to <ws>/link/runs/x` moves the case outside the run
  set it names ([BUG-218](../../../_backlog/bugs/BUG-218-restore-target-parent-symlink.md));
- `bsim import <tar> <ws>/link/case` writes the new case outside the named parent
  ([BUG-217](../../../_backlog/bugs/BUG-217-import-target-parent-symlink.md));
- `bsim migrate-case <old> <ws>/link/runs/case` does the same for a migration
  ([BUG-224](../../../_backlog/bugs/BUG-224-migrate-target-parent-symlink.md));
- `bsim restore <archived>` with a symlinked archived case moves the link and
  writes the restore row into its target
  ([BUG-225](../../../_backlog/bugs/BUG-225-restore-symlink-source.md)).

Every one of them passes `assertCaseTarget`/`assertRunSetChild`, which judge the
spelling (`basename(dirname(target)) === 'runs'`), not the location. Each caller
had to remember a containment duty; five of them did not. `paths.mjs` already owns
G17/G18 for case-internal paths — the case *move* never asked it.

## 可观察断言

- 入口: `bsim archive <runs>/case-x --yes` (symlinked `.archive`),
  `bsim archive <runs>/case-link --yes` (symlinked case),
  `bsim restore <archived> --to <ws>/link/runs/x`,
  `bsim restore <archived>` (symlinked archived case),
  `bsim import <tar> <ws>/link/case`,
  `bsim migrate-case <old> <ws>/link/runs/case`.
- 看到: each command exits non-zero, names the symbolic link and its target, and
  nothing is created or moved outside the named boundary; the source case is
  byte-identical.
- 反例: remove the `assertRealPath` call in `archiveCase`; the named regression
  `archive refuses a symlinked .archive destination` goes red and the case lands
  outside the run set.

## What Changes

- One `assertRealPath(anchor, target)` guard in `lib/paths.mjs` on the G18 walker:
  every existing component the command was named must be a real directory, and a
  symlinked component is refused by name.
- `archiveCase` guards the case source and `.archive`; `restoreCase` guards the
  archived case source and `<workspace>/runs/<case>`; `importCase` guards the
  target parent and leaf; `migrateCase` guards its `<workspace>/runs/<case>` target.
- Two contract clauses: `deployment` (import/migrate/restore targets) and
  `run-protocol` (archive source and destination).
- 明确不做：no canonicalize-and-continue (a second layout is refused, not accepted);
  no new flag; no change to the export symlink refusal or the purge audit leaf
  guard (BUG-214); no Windows-specific branch; no case-internal read change.

## Capabilities

### New Capabilities

- none: `deployment` owns target boundaries and `run-protocol` owns the archive.

### Modified Capabilities

- `deployment`: a case target's named components must be real directories; a
  symlinked parent is refused before writing.
- `run-protocol`: the archive move judges the case source and `.archive` as real
  directories; a symlink at either is refused and nothing moves.

## Impact

- Owner files: `packages/bizsim-pack/src/lib/paths.mjs`,
  `packages/bizsim-pack/src/lib/case-archive.mjs`,
  `packages/bizsim-pack/src/lib/case-export.mjs`,
  `packages/bizsim-pack/scripts/bsim/commands/migrate.mjs`,
  `tests/lib/case/case-archive.spec.mjs`, `tests/lib/case/case-export.spec.mjs`,
  `tests/cli/archive.e2e.mjs`, `tests/cli/export.e2e.mjs`,
  `tests/cli/commands-errors.e2e.mjs`.
- Compatibility: a plain `<workspace>/runs/<case>` still archives, restores,
  imports, and migrates; a missing target parent is still created (as real
  directories). A symlink above the named boundary (an OS alias such as `/tmp` on
  macOS) stays out of scope, so nothing becomes OS-dependent.
- Acceptance: five named regressions red then green; the plain-path cases and the
  BUG-209 run-set refusal stay green.

## Decomposition

- source_issue: `BUG-216-archive-destination-symlink`
- change_count: 1
- this_change: none
- carried_issues: `BUG-217-import-target-parent-symlink`,
  `BUG-218-restore-target-parent-symlink`, `BUG-219-archive-symlink-source`,
  `BUG-224-migrate-target-parent-symlink`, `BUG-225-restore-symlink-source`
- why_this_many: one contract — a case command judges the path components it was
  named, and every named component must be a real directory; six symptoms, one
  guard, one landing.
- not_split_because: the guard and its call sites are one diff; the members differ
  only in which named component is the link (source, destination directory,
  destination parent, archived source, workspace/run-set chain).
- landing_order: 1/1.

## Change Focus

- primary owner: `lib/paths.mjs` (`assertRealPath`)
- seam: state
- bounded question: may a symbolic link relocate a case's source, destination, or
  destination parent?
- adjacent contracts: the purge audit leaf (BUG-214), export's symlink refusal,
  `runSetDir`'s symlinked-`runs` refusal (BUG-193).
- evidence seam: the real `bsim archive|restore|import|migrate-case` commands.
- not in scope: components above the named boundary, case-internal reads (G17/G18
  already cover them), and the export target's lexical check.
- triggered policies: `CHARTER.md` §12 (contained writes), `docs/guides/64-repo-hygiene.md`
  (portable by default: no OS-specific branch).

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `lib/paths.mjs` (`assertRealPath`)
- discovery entry: `bsim archive`, `bsim restore`, `bsim import`, `bsim migrate-case`
- earliest capture layer: the path guard, before any `mkdir`/`rename`
