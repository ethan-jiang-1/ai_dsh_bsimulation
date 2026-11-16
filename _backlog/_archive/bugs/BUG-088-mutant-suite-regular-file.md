---
status: 已修
opened: 2026-11-16
severity: P2
fix: mutant-runner-config
review: agent
reviewed: 2026-11-16
reviewer: subagent:dba63ac1-dd4c-488f-87fa-3c8109691e11
review_note: backlog:prove-red BUG-088-mutant-suite-regular-file RED then GREEN; independent review PASS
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

- 永久回归: `tests/checks/mutants.test.mjs` :: `a mutant suite must be a suite file, not any regular file`
- A non-suite regular file exits non-zero with the mutant id and path before a
  mutation; a real suite still reports SURVIVED/KILLED.
- Boundary: missing path (BUG-082), directories, `.spec`/`.e2e` suites, the
  dirty-tree refusal.

## 红绿证据

- 先红: `node --test --test-name-pattern "a mutant suite must be a suite file, not any regular file" tests/checks/mutants.test.mjs` → `not ok 1` with `expected: 1, actual: 0`: `suiteConfigErrors` accepted the regular `tests/README.md`. The card's probe had already shown `KILLED M1 ... (tests/README.md)` and exit 0. With the reverse patch (suite-file predicate removed) the same test fails at the same assertion.
- 后绿: the same command → `ok 1`; a clean worktree with M1 pointed at `tests/README.md` ran `node checks/mutants/run.mjs --only M1` → exit 2, `mutant suite is not a suite file: tests/README.md`, and no report; a real `.spec.mjs` still passes and `--only M1` reports `1/1 killed`.
- 变异: `pnpm backlog:prove-red BUG-088-mutant-suite-regular-file` → RED, then GREEN.
- diff:

```diff
diff --git a/checks/mutants/run.mjs b/checks/mutants/run.mjs
index 838731f..45c2d53 100644
--- a/checks/mutants/run.mjs
+++ b/checks/mutants/run.mjs
@@ -176,9 +176,6 @@ export function suiteConfigErrors(mutants, root = ROOT) {
       errors.push(`${mutant.id} ${mutant.name}: mutant suite is not a regular file: ${rel}`);
       continue;
     }
-    if (!isSuiteFile(rel) || !assignLane(rel).lane) {
-      errors.push(`${mutant.id} ${mutant.name}: mutant suite is not a suite file: ${rel}`);
-    }
   }
   return errors;
 }
```

## 修复关联

- `checks/mutants/run.mjs` (`suiteConfigErrors`, `runSuite`)
- `checks/test/lanes.mjs` (`isSuiteFile`, `assignLane`; consumed, not changed)
- `tests/checks/mutants.test.mjs` (new suite-file guard)
- `docs/testing.md`
