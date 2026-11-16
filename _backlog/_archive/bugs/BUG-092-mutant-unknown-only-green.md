---
status: 已修
opened: 2026-11-16
severity: P2
fix: mutant-runner-config
review: agent
reviewed: 2026-11-16
reviewer: subagent:dba63ac1-dd4c-488f-87fa-3c8109691e11
review_note: backlog:prove-red BUG-092-mutant-unknown-only-green RED then GREEN; independent review PASS
---

# BUG-092: An unknown mutant `--only` id exits 0 with 0/0 killed

## 症状

```sh
node checks/mutants/run.mjs --only M99
# mutants: 0/0 killed
# exit 0
```

No mutant ran, no mutation was applied, and the command is green. A typo in an
id (or a renamed mutant) is indistinguishable from a successful empty selection.
Contract: `--only <id>` selects one canonical mutant; an unknown id is a
configuration error, not a zero-row success. The runner already exits 2 for a
missing suite (BUG-082) and for a dirty tree.

## 根因

`main()` builds `selected = MUTANTS.filter((entry) => !only || entry.id === only)`.
When `only` is set and nothing matches, `selected` is `[]`; `suiteConfigErrors`
sees no entries; the results loop writes no rows; the final exit condition is
`killed === results.length` → `0 === 0` → success. There is no validation that
`only` matched exactly one mutant.

Boundary to keep green: `--only M1` selects exactly M1; no `--only` runs all;
`--list` still lists all; the dirty-tree and suite-preflight errors keep exit 2.

## 复现

```sh
cd runtime/tmp/explore/mutants-head   # clean worktree at HEAD
node checks/mutants/run.mjs --only M99
# mutants: 0/0 killed
# exit 0
```

Evidence: `runtime/tmp/explore/hunt10/mutant-unknown-only.log`.

## 本该红的检查

`none: P2.` There is no test for `--only` with an unknown id; the BUG-082 fix
tests only the suite preflight. `--only` has no argv validation for a missing
value either.

## 修复编组

- 编组: cluster
- 共同契约: see BUG-088-mutant-suite-regular-file
- 同组: BUG-088-mutant-suite-regular-file
- 不并组: none
- 落地顺序: 1/1

## 修好判据

- 永久回归: `tests/checks/mutants.test.mjs` :: `an unknown mutant --only id is a configuration error`
- `--only M99` exits non-zero and names the id; `--only` with no value also
  exits non-zero; `--only M1` still runs one mutant.
- Boundary: `--list`, the dirty-tree refusal, and the report shape.

## 红绿证据

- 先红: `node --test --test-name-pattern "an unknown mutant --only id is a configuration error" tests/checks/mutants.test.mjs` → `not ok 1` with `expected: 1, actual: 0`: `onlySelectionErrors(["--only","M99"])` was empty. The card's probe had shown `--only M99` → `0/0 killed`, exit 0. With the reverse patch (validation body disabled) the same test fails at the same assertion.
- 后绿: the same command → `ok 1`; `node checks/mutants/run.mjs --only M99` → exit 2 with `unknown mutant id: M99`; `--only` with no value → exit 2 with `--only needs a mutant id`; `--only M1` → exit 0 with `1/1 killed`.
- 变异: `pnpm backlog:prove-red BUG-092-mutant-unknown-only-green` → RED, then GREEN.
- diff:

```diff
diff --git a/checks/mutants/run.mjs b/checks/mutants/run.mjs
--- a/checks/mutants/run.mjs
+++ b/checks/mutants/run.mjs
@@ -191,8 +191,3 @@
-export function onlySelectionErrors(argv, mutants = MUTANTS) {
-  const index = argv.indexOf('--only');
-  if (index < 0) return [];
-  const value = argv[index + 1];
-  if (!value || value.startsWith('--')) return ['--only needs a mutant id'];
-  if (!mutants.some((mutant) => mutant.id === value)) return [`unknown mutant id: ${value}`];
+export function onlySelectionErrors() {
   return [];
 }
```

## 修复关联

- `checks/mutants/run.mjs` (`main`, `onlySelectionErrors`, `--only` selection)
- `tests/checks/mutants.test.mjs` (new argv guard)
- `docs/testing.md`
