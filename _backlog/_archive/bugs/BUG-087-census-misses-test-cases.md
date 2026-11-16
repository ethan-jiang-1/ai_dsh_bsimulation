---
status: 已修
opened: 2026-11-16
severity: P2
fix: census-case-baseline
review: agent
reviewed: 2026-11-16
reviewer: subagent:2be22ac6-2f14-4fdc-b44f-b57495605809
review_note: backlog:prove-red BUG-087-census-misses-test-cases RED then GREEN; independent review PASS
---

# BUG-087: The suite census pins paths but not test cases

## 症状

The suite census fixed BUG-079's silent suite loss, but a suite can lose test
cases while all selection gates stay green. Removing one whole `test(...)` block
from `tests/lib/run/run.spec.mjs`:

```text
test( count: 24 -> 23
node --test tests/lib/run/run.spec.mjs        -> 23 pass
node --test tests/checks/suite-discovery.test.mjs -> 8 pass
node checks/test/run.mjs --list               -> spec 66, checks 54, e2e 48, entry 1
```

The path and lane are unchanged, so `censusErrors` is silent. A move that drops
a test body (or a botched merge that keeps the file) is invisible to the
census, the discovery guard, and `--list`.

Contract: `checks/test/suite-census.json` is the tracked baseline for the suite
set; the pending migration's AC6 asks “the same `test(` count per moved file”.
A suite census that only counts files is not that baseline.

## 根因

`writeCensus` records `{ rel: lane }`; `censusErrors` compares only those two
fields. There is no per-file case count or test-name list, and the runner has
no JUnit baseline. `suite-discovery` asserts the live tree matches the census,
and the census is path/lane only.

Boundary to keep green: a legitimate test rename or count change must be an
explicit census update (`pnpm test:census` or a documented count bump); a moved
suite keeps its path/lane; the `--list` output shape is unchanged.

## 复现

In a clean worktree at HEAD, delete the `unknown run type is rejected` block
from `tests/lib/run/run.spec.mjs`:

```sh
python3 - <<'PY'
p='tests/lib/run/run.spec.mjs'
s=open(p).read()
start=s.index("test('unknown run type is rejected'")
nxt=s.index("\ntest(", start+1)
open(p,'w').write(s[:start]+s[nxt+1:])
PY
node --test tests/lib/run/run.spec.mjs
node --test tests/checks/suite-discovery.test.mjs
node checks/test/run.mjs --list
```

Evidence: `runtime/tmp/explore/hunt10/census-suite.log`,
`census-discovery.log`, `census-list.log` (worktree
`runtime/tmp/explore/census-probe`).

## 本该红的检查

`none: P2.` The census test covers removed suites, lane changes, and new suites;
it does not compare case counts. `suite-discovery`’s live-tree assertion is
path/lane only.

## 修复编组

- 编组: solo
- 不并组: BUG-079 was the suite set; this is the per-suite case baseline.

## 修好判据

- 永久回归: `tests/checks/suite-discovery.test.mjs` :: `the census pins each suite's case count`
- A suite whose `test(` count or test-name list differs from the census fails
  with the file and the expected/observed count; a legitimate update goes
  through `pnpm test:census`.
- Boundary: path/lane checks from BUG-079; skip-is-red; the JUnit report shape.

## 红绿证据

- 先红: `node --test --test-name-pattern "the census pins each suite's case count" tests/checks/suite-discovery.test.mjs` → `not ok 1`; before the count schema the temp count mismatch was rejected as an invalid schema, and with the reverse patch (count comparison removed) the test fails because no `census 1, live 2` error is produced. The real removed-block sighting removed one `test(...)` from `run.spec.mjs`: the live-tree test failed with `suite test count changed: tests/lib/run/run.spec.mjs (census 24, live 23)`, and `node checks/test/run.mjs --list` exited 2 with the same message.
- 后绿: restoring the block returns `--list` to exit 0; the named test → `ok 1`; the census holds 169 schema-2 entries with per-suite counts; `pnpm test:checks` (54 files) and `pnpm test` (169 files) pass; `pnpm openspec:check` passes.
- 变异: `pnpm backlog:prove-red BUG-087-census-misses-test-cases` → RED, then GREEN.
- diff (count comparison removed; the named test fails on the missing count error):

```diff
diff --git a/checks/test/lanes.mjs b/checks/test/lanes.mjs
index a8c0b84..7e6bfbd 100644
--- a/checks/test/lanes.mjs
+++ b/checks/test/lanes.mjs
@@ -242,10 +242,6 @@ export function censusErrors(root) {
     if (liveLane !== entry.lane) {
       errors.push(`suite changed lane: ${rel} (census ${entry.lane}, live ${liveLane}); run pnpm test:census to accept the move`);
     }
-    const count = testCount(fs.readFileSync(path.join(root, rel), 'utf8'));
-    if (entry.tests !== count) {
-      errors.push(`suite test count changed: ${rel} (census ${entry.tests}, live ${count}); run pnpm test:census`);
-    }
   }
   for (const [rel, lane] of live) {
     if (!Object.hasOwn(census, rel)) {
```

## 修复关联

- `checks/test/lanes.mjs` (`censusErrors`, `writeCensus`)
- `checks/test/suite-census.json`
- `checks/test/run.mjs`
- `tests/checks/suite-discovery.test.mjs`
- `_backlog/_archive/issues/2026-11-15-test-tree-carrier-migration.md` AC6 (the same “test( count” baseline; card archived 2026-11-16)
