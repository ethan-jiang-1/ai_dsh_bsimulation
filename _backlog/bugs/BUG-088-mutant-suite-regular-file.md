---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: mutant-runner-config
---

# BUG-088: A regular non-suite mutant target is still reported KILLED

## 症状

The mutant preflight added for BUG-082 checks that `mutant.suite` is a regular
file, not that it is a test suite. Point M1 at an existing regular file that is
not a suite:

```text
mutants: 1/1 killed
KILLED    M1 fence-blind heading (tests/README.md)
```

Exit code 0. `node --test tests/README.md` fails to load, which the runner reads
as a killed mutant. The original false green remains for every regular file
that is not a suite (a README, a JSON file, a source module).

Contract: `checks/mutants/run.mjs` says each mutant runs against “the narrowest
suite that should notice it”; `KILLED` means the suite distinguished the
mutation. A non-suite file cannot.

## 根因

`suiteConfigErrors` checks only `stat.isFile()`. `runSuite` still uses
`spawnSync(process.execPath, ['--test', suite])` and treats any non-zero exit as
a kill. A regular non-suite path passes preflight, Node fails to load it, and
the result is `KILLED`. The preflight needs the lane/suite grammar
(`isSuiteFile`/`assignLane`) or the runner must distinguish a startup failure
from a failing assertion.

Boundary to keep green: a real `.spec.mjs`/`.e2e.mjs` suite; a missing path
still exits 2 (BUG-082); a genuine surviving mutant still reports SURVIVED.

## 复现

In the clean worktree `runtime/tmp/explore/mutants-head`, change M1's `suite` to
`tests/README.md`, commit the probe, and run:

```sh
node checks/mutants/run.mjs --only M1
# mutants: 1/1 killed
# KILLED    M1 fence-blind heading (tests/README.md)
```

Evidence: `runtime/tmp/explore/hunt10/mutant-nonsuite.log`.

## 本该红的检查

`none: P2.` The BUG-082 fix test covers a missing path and a directory, not a
regular file with a non-suite suffix. `spec-trace` checks mutant suite names for
the internal-helper fence, not suite grammar.

## 修复编组

- 编组: cluster
- 共同契约: the mutant runner rejects an invalid selection before running: the suite must be a suite file and --only must match exactly one mutant
- 同组: BUG-092-mutant-unknown-only-green
- 不并组: none: no other open card shares the mutant selection contract
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/checks/` :: `a mutant suite must be a suite file, not any regular file`
- A non-suite regular file exits non-zero with the mutant id and path before a
  mutation; a real suite still reports SURVIVED/KILLED.
- Boundary: missing path (BUG-082), directories, `.spec`/`.e2e` suites, the
  dirty-tree refusal.

## 红绿证据

未落地：修复后补先红/后绿/变异。

## 修复关联

- `checks/mutants/run.mjs` (`suiteConfigErrors`, `runSuite`)
- `checks/test/lanes.mjs` (`isSuiteFile`, `assignLane`)
- `tests/checks/` (new runner guard)
- `docs/testing.md`
