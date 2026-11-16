---
status: 已修
opened: 2026-11-16
severity: P2
fix: proof-title-identity
review: agent
reviewed: 2026-11-16
reviewer: subagent:effa8bea-5bd2-42c7-8899-acbc519ae691
review_note: backlog:prove-red BUG-090-spec-trace-substring-proof RED then GREEN; independent review PASS after the comment-case fix
---

# BUG-090: A proof can name a substring instead of a test

## 症状

`docs/spec-trace.md` proofs must name a test; the guard checks
`read(file).includes(testName)`, so a substring passes. Replace one proof's
test name with `trace gate`:

```text
| run-gates | The trace gate reports child session evidence |
  `tests/lib/evidence/trace.spec.mjs` :: trace gate |
```

`node --test tests/contracts/spec-trace.spec.mjs` → 6 pass / 0 fail. There is no
test named `trace gate`; the string only appears inside longer test titles. A
proof can also be satisfied by a comment or by a different test whose title
contains the string.

Contract: the assertion says “every proof names an existing test”; a substring
is not a test name. The trace table is the contract-to-evidence map, so a
wrong-but-substring proof hides an untested requirement.

## 根因

`tests/contracts/spec-trace.spec.mjs` validates the file with `fs.existsSync`
and then `read(file).includes(testName)`. It never extracts `test('...')`
titles or requires an exact title. `docs/spec-trace.md` proof cells are free
text after `::`; the guard is the only validator.

Boundary to keep green: real test titles with punctuation and backticks; the
`human:` and `gate:` proof forms; every current proof row.

## 复现

```sh
python3 - <<'PY'
p='docs/spec-trace.md'
s=open(p).read()
old='| run-gates | The trace gate reports child session evidence | `tests/lib/evidence/trace.spec.mjs` :: trace gate rejects a role-clone child in a full run |'
new='| run-gates | The trace gate reports child session evidence | `tests/lib/evidence/trace.spec.mjs` :: trace gate |'
open(p,'w').write(s.replace(old,new,1))
PY
node --test tests/contracts/spec-trace.spec.mjs
git checkout -- docs/spec-trace.md
```

Evidence: `runtime/tmp/explore/hunt10/spec-trace-substring.log` (6 pass).

## 本该红的检查

`none: P2.` `tests/checks/openspec-flow.test.mjs` covers the proof grammar and
the helper fence; neither extracts test titles or checks exact membership. The
current proof check is a substring check, not a name check.

## 修复编组

- 编组: solo
- 不并组: BUG-081/089 are the proof-seam/archive fences; this is proof identity.

## 修好判据

- 永久回归: `tests/contracts/spec-trace.spec.mjs` :: `a proof must name a real test title`
- A substring/comment/prefix fails with the requirement and the file; a real
  title (including punctuation) passes; `gate:` and `human:` forms unchanged.
- Boundary: every current trace row; the run-protocol map; the helper fence.

## 红绿证据

- 先红: the pre-fix `read(file).includes` accepted a proof of `trace gate`; `node --test --test-name-pattern "a proof must name a real test title" tests/contracts/spec-trace.spec.mjs` failed because `proofTitleErrors` returned no error for the substring. With the reverse patch (exact title membership replaced by `includes`) the same test fails at the same assertion. The real doctored row `tests/lib/evidence/trace.spec.mjs :: trace gate` made the trace test fail with `does not name an exact test title` and `pnpm openspec:check` exit 1.
- 后绿: the new test → `ok 1`; it covers a substring, a commented-out `test(...)` (not a title), an exact title, and the `gate:`/`human:` forms, and asserts that the error names the requirement and file; it also runs `proofTitleErrors(root)` over the real table. All 186 current rows name exact titles. The doctored row is rejected by both the trace test and `pnpm openspec:check`; restoring it is green. `pnpm test:spec` (66 files), `pnpm test:checks` (54 files), and `pnpm openspec:check` pass.
- 变异: `pnpm backlog:prove-red BUG-090-spec-trace-substring-proof` → RED, then GREEN.
- diff (exact membership reverted to `includes`; the new test fails on the substring):

```diff
diff --git a/checks/gates/openspec.mjs b/checks/gates/openspec.mjs
index b185f21..7e86bcf 100644
--- a/checks/gates/openspec.mjs
+++ b/checks/gates/openspec.mjs
@@ -421,7 +421,7 @@ export function proofTitleErrors(root) {
       errors.push(`docs/spec-trace.md: ${requirement} names a missing file ${file}`);
       continue;
     }
-    if (!testTitles(fs.readFileSync(target, 'utf8')).includes(title)) {
+    if (!fs.readFileSync(target, 'utf8').includes(title)) {
       errors.push(`docs/spec-trace.md: ${requirement} does not name an exact test title in ${file}: ${title}`);
     }
   }
```

## 修复关联

- `tests/contracts/spec-trace.spec.mjs`
- `docs/spec-trace.md`
- `checks/gates/openspec.mjs`
