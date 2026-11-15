---
status: 已修
opened: 2026-11-16
severity: P2
fix: mutant-suite-preflight
review: agent
reviewed: 2026-11-16
reviewer: subagent:8704534d-91b0-48cd-b06b-a17bb9899882
review_note: backlog:prove-red BUG-082-mutants-missing-suite-killed RED then GREEN; independent review PASS
---

# BUG-082: A missing mutant suite is reported KILLED

## 症状

Point a canonical mutant at a suite path that does not exist and run it:

```text
mutants: 1/1 killed
KILLED    M1 fence-blind heading (tests/lib/gates/does-not-exist.spec.mjs)
```

Exit code 0. A missing suite did not run at all, yet the baseline reports the mutant as
killed — the strongest possible false green.

Contract: `checks/mutants/run.mjs` says each mutant is run against “the narrowest suite
that should notice it”; `KILLED` means that suite distinguished the mutation. A suite
that does not exist cannot notice anything.

## 根因

`runSuite` uses `spawnSync(process.execPath, ['--test', suite])` and returns
`result.status === 0`. A missing file makes Node exit non-zero, which the caller records
as `KILLED` (`checks/mutants/run.mjs`, `runSuite` and the result mapping). There is no
`existsSync`, no “suite failed to start” classification, and no config-level failure;
the same happens for a typo, a moved suite, or a suite whose suffix changed.

Boundary to keep green: a real surviving mutant (suite passes after the mutation) still
reports `SURVIVED`; a real killed mutant still reports `KILLED`; the dirty-tree refusal
and `--only` selection are unchanged.

## 复现

In a clean worktree at HEAD, change M1’s `suite` to
`tests/lib/gates/<missing>.spec.mjs`, commit the probe, and run:

```sh
node checks/mutants/run.mjs --only M1
# mutants: 1/1 killed
# KILLED    M1 fence-blind heading (tests/lib/gates/does-not-exist.spec.mjs)
```

Evidence: `runtime/tmp/explore/move-audit/probe-mutant-missing-suite.log` (the probe
worktree was `runtime/tmp/explore/mutants-probe`; the file was restored after).

## 本该红的检查

`none: P2.` `tests/checks` has no test for a missing mutant suite; `spec-trace` only
checks the internal-helper naming of `mutant.suite`, not that the path exists or that a
startup failure is distinct from a kill.

## 修复编组

- 编组: solo
- 不并组: BUG-081 is the proof fence; this is the mutation runner’s kill classification.

## 修好判据

- 永久回归: `tests/checks/mutants.test.mjs` :: `a missing mutant suite is a config error, not KILLED`
- A missing suite exits non-zero with the mutant id and path, and does not write a
  `KILLED` row or a green report; a surviving/killed mutant keeps its current output.
- Boundary: `--list`, `--only`, the dirty-tree refusal, and the report shape.

## 红绿证据

- 先红: `tests/checks/mutants.test.mjs` landed before the runner export and failed at import with `does not provide an export named 'suiteConfigErrors'`. With the reverse patch applied (the export stays; the validation body returns `[]`), the named test fails with `0 !== 1`; the pre-fix runner's mapping records any non-zero suite status as `KILLED`, so a missing suite was a false kill.
- 后绿: `node --test tests/checks/mutants.test.mjs` → 1 pass / 0 fail; `pnpm test:checks` → 54 files pass; `pnpm test:mutants` on the clean tree → `14/14 killed` with the real KILLED rows; `pnpm openspec:check` → PASS.
- 变异: `pnpm backlog:prove-red BUG-082-mutants-missing-suite-killed` → RED, then GREEN.
- diff (fixed → disabled preflight; the export stays so the test fails on its assertion):

```diff
diff --git a/checks/mutants/run.mjs b/checks/mutants/run.mjs
index 6618749..eaa6067 100644
--- a/checks/mutants/run.mjs
+++ b/checks/mutants/run.mjs
@@ -161,21 +161,8 @@ function runSuite(suite) {
  * injects a defect. A missing path cannot distinguish anything, so it is a
  * configuration error, not a kill.
  */
-export function suiteConfigErrors(mutants, root = ROOT) {
-  const errors = [];
-  for (const mutant of mutants) {
-    const rel = String(mutant.suite ?? '').replaceAll('\\', '/').replace(/^\.\//, '');
-    let stat = null;
-    try {
-      stat = fs.statSync(path.join(root, rel));
-    } catch {
-      stat = null;
-    }
-    if (!stat?.isFile()) {
-      errors.push(`${mutant.id} ${mutant.name}: mutant suite is not a regular file: ${rel}`);
-    }
-  }
-  return errors;
+export function suiteConfigErrors() {
+  return [];
 }
 
 function apply(mutant) {
```

## 修复关联

- `checks/mutants/run.mjs` (`suiteConfigErrors`, `runSuite`, result mapping)
- `tests/checks/mutants.test.mjs` (new config guard)
- `docs/testing.md` (mutant baseline meaning)
