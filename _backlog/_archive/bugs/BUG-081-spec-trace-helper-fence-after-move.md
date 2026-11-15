---
status: 已修
opened: 2026-11-16
severity: P2
fix: proof-seam-fence
review: agent
reviewed: 2026-11-16
reviewer: subagent:40bee87a-e36e-4105-8b73-ed43b1c8e7e9
review_note: backlog:prove-red BUG-081-spec-trace-helper-fence-after-move RED then GREEN; independent review PASS
---

# BUG-081: The run-gates helper fence no longer covers `env` at `tests/cli`

## 症状

`18cd741` moved `env.spec.mjs` from `tests/lib/core/` to `tests/cli/env.spec.mjs`. After that
move, a `run-gates` proof can point at this internal helper suite and the fence passes:

```text
| run-gates | PEV gate requires a passing verdict |
  `tests/cli/env.spec.mjs` :: resolveHome follows flags, env, and the default |
```

`node --test tests/contracts/spec-trace.spec.mjs` -> 5 pass / 0 fail, including
`run-gates proofs and canonical mutants exercise public gate/CLI seams, never an
internal helper suite`.

Contract: that test owns the “run-gates proofs must use a public gate/CLI seam” fence.
`INTERNAL_HELPER_SUITES` still lists `env`; the fence’s own comment says the list is
“by name, not by directory” because the tree regrouped once already.

## 根因

`internalHelperSuites` (`tests/contracts/spec-trace.spec.mjs`) extracts only matches of
`/[\w./-]*tests\/lib\/[\w./-]+\.(?:spec|e2e)\.mjs/`. The set membership is by basename,
but the path regex is `tests/lib`-scoped, so a moved internal helper outside `tests/lib`
is never extracted and never compared. `env` was moved to `tests/cli` precisely because
its subject is `scripts/bsim/env.mjs`, so the fence lost that member silently.

Boundary to keep green: `tests/cli/calc.e2e.mjs` is a public CLI seam and must remain
allowed even though `calc` is also in the set; `tests/lib/method/calc.spec.mjs` is an
internal helper and must stay rejected.

## 复现

```sh
python3 - <<'PY'
p='docs/spec-trace.md'
s=open(p).read()
old='| run-gates | PEV gate requires a passing verdict | `tests/lib/run/comparison-set.e2e.mjs` :: the third failed attempt exhausts the retry cap and terminal-blocks the route |'
new='| run-gates | PEV gate requires a passing verdict | `tests/cli/env.spec.mjs` :: resolveHome follows flags, env, and the default |'
open(p,'w').write(s.replace(old,new,1))
PY
node --test tests/contracts/spec-trace.spec.mjs
# 5 pass / 0 fail
git checkout -- docs/spec-trace.md
```

Evidence: `runtime/tmp/explore/move-audit/probe-spec-trace-env.log`.

## 本该红的检查

`none: P2.` The fence’s unit cases use `tests/lib/core/` paths; there is no case for a
moved internal-helper suite outside `tests/lib`, and no case that separates an internal
`.spec.mjs` from a public `.e2e.mjs` with the same basename.

## 修复编组

- 编组: solo
- 不并组: BUG-079/080 are lane discovery; this is proof-seam validation.

## 修好判据

- 永久回归: `tests/contracts/spec-trace.spec.mjs` :: `the helper fence follows an internal suite moved outside tests/lib`
- A `run-gates` proof at any `tests/**` path whose basename is in the set and which is an
  in-process `.spec.mjs` fails; `tests/cli/calc.e2e.mjs` passes; the original `tests/lib`
  cases still fail.
- Boundary: `calc` public e2e, `env` internal spec, other `INTERNAL_HELPER_SUITES`.

## 红绿证据

- 先红: `node --test --test-name-pattern "the helper fence follows an internal suite moved outside tests/lib" tests/contracts/spec-trace.spec.mjs` → `not ok 1` with `0 !== 1`: `seamProofErrors` returned no error for a run-gates row at `tests/cli/env.spec.mjs`. Re-running the same test with the reverse patch applied to the fixed gate gives the same assertion failure.
- 后绿: the same command → `ok 1`; `node --test tests/contracts/spec-trace.spec.mjs` → 6 pass / 0 fail; `pnpm openspec:check` → PASS. `tests/cli/calc.e2e.mjs` remains allowed and `tests/lib/method/calc.spec.mjs` remains rejected.
- 变异: `pnpm backlog:prove-red BUG-081-spec-trace-helper-fence-after-move` → RED, then GREEN.
- diff (fixed → buggy; the export stays so the test fails on its assertion, not on a missing module):

```diff
diff --git a/checks/gates/openspec.mjs b/checks/gates/openspec.mjs
index b20dde9..da29ab2 100644
--- a/checks/gates/openspec.mjs
+++ b/checks/gates/openspec.mjs
@@ -376,12 +376,8 @@ const INTERNAL_HELPER_SUITES = new Set([
  * in-process `.spec.mjs` is still an internal helper.
  */
 export function internalHelperSuites(text) {
-  const paths = [...String(text).matchAll(/[\w./-]*tests\/[\w./-]+\.(?:spec|e2e)\.mjs/g)].map((match) => match[0]);
-  return paths.filter((suite) => {
-    const name = suite.split('/').pop().replace(/\.(?:spec|e2e)\.mjs$/, '');
-    if (!INTERNAL_HELPER_SUITES.has(name)) return false;
-    return !(suite.startsWith('tests/cli/') && suite.endsWith('.e2e.mjs'));
-  });
+  const paths = [...String(text).matchAll(/[\w./-]*tests\/lib\/[\w./-]+\.(?:spec|e2e)\.mjs/g)].map((match) => match[0]);
+  return paths.filter((suite) => INTERNAL_HELPER_SUITES.has(suite.split('/').pop().replace(/\.(?:spec|e2e)\.mjs$/, '')));
 }
 
 /** Reject `run-gates` trace rows or mutant suites that point at an internal helper suite. */
diff --git a/openspec/AGENTS.md b/openspec/AGENTS.md
index 7353338..942e786 100644
--- a/openspec/AGENTS.md
+++ b/openspec/AGENTS.md
@@ -34,7 +34,7 @@ prompt cache, not the manual.
   and reconciles `影响面` with actual changed files (no phantom untouched files, no omitted core files);
   issue `--close` itemizes every `ACk: <coordinate>`; skipped checks are named, never hidden.
 - **证明层级:** `run-gates` rows in `docs/spec-trace.md` and `checks/mutants/run.mjs` suites must target
-  public gate/CLI suites, never an internal helper suite (matched by basename anywhere under `tests/`; `tests/cli/*.e2e.mjs` is the public CLI exception).
+  public gate/CLI suites, never an internal helper suite (matched by name under `tests/lib/`: the former `tests/lib/core/` set).
 - **卡关闭 ≠ 批准:** `待落地` is not authorization; `protected` needs human `Approval` before apply.
 - **review level:** `protected → user`, `contract with a delta → agent|user`,
   `skip_specs/0-change → skipped` with a note. Guarded seams (`gate|protocol|state` or `CHARTER.md` / `checks/gates/`) require `review: user` or `reviewer: subagent:<id>`.
```

## 修复关联

- `checks/gates/openspec.mjs` (`internalHelperSuites`, `seamProofErrors`)
- `tests/contracts/spec-trace.spec.mjs` (`internalHelperSuites`, gate integration)
- `openspec/AGENTS.md` (proof-seam wording)
- `docs/spec-trace.md` (proof paths)
- `tests/cli/env.spec.mjs` (moved by `18cd741`)
