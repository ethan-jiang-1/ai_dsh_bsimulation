---
status: 已修
opened: 2026-11-16
severity: P2
fix: lane-suffix-misdeclaration
review: agent
reviewed: 2026-11-16
reviewer: subagent:ee23acc8-256f-4a72-8102-891e0cdc7dc6
review_note: backlog:prove-red BUG-080-lane-suffix-silent-change RED then GREEN; independent review PASS
---

# BUG-080: Renaming a suite suffix changes its lane with no guard red

## 症状

A pure file rename moves a unit suite into the expensive e2e lane:

```sh
mv tests/lib/method/md.spec.mjs tests/lib/method/md.e2e.mjs
node checks/test/run.mjs --list
# spec: 65 file(s), e2e: 49 file(s)   (was 66 / 48)
node --import ./checks/test/preload.mjs --test tests/checks/suite-discovery.test.mjs
# 5 pass / 0 fail
```

The suite does not spawn a child process; the e2e lane is defined as
“spawns the product” in `docs/testing.md`. No gate reds, so a move that accidentally
renames the suffix changes selection, cost, and the meaning of the red.

Contract: `checks/test/lanes.mjs` is the lane grammar; `.e2e.mjs` is the process lane,
`.spec.mjs` the in-process lane. `misdeclaration` rejects a spec that spawns and a
checks suite with the wrong suffix, but has no reverse rule for e2e.

## 根因

`misdeclaration` (`checks/test/lanes.mjs`) returns `null` for every lane except `spec`
and `checks`; `spawnsProcess` is used only to police spec files. `assignLane` reads the
suffix alone, so a `.spec.mjs` → `.e2e.mjs` rename is a legal lane change by
construction. `suite-discovery` asserts uniqueness and no spec spawn, not that e2e
spawns or that a rename kept the original lane.

Boundary to keep green: a real e2e suite that spawns; a legitimate move that keeps the
suffix; the checks lane’s path-owned suffix rule.

## 复现

```sh
cp tests/lib/method/md.spec.mjs /tmp/md.spec.mjs.bak
mv tests/lib/method/md.spec.mjs tests/lib/method/md.e2e.mjs
node checks/test/run.mjs --list
node --import ./checks/test/preload.mjs --test tests/checks/suite-discovery.test.mjs
mv tests/lib/method/md.e2e.mjs tests/lib/method/md.spec.mjs
```

Evidence: `runtime/tmp/explore/move-audit/probe-suffix-list.log` (65/49) and
`probe-suffix-discovery.log` (5 pass).

## 本该红的检查

`none: P2.` The grammar test covers “a spec that spawns” and “a checks suite with the
wrong suffix”; it never covers “an e2e suite that does not spawn”. A census (BUG-079)
would also catch the lane delta, but the grammar should reject the misdeclaration itself.

## 修复编组

- 编组: solo
- 不并组: BUG-079 is the suite set baseline; this is the per-file lane predicate.

## 修好判据

- 永久回归: `tests/checks/suite-discovery.test.mjs` :: `an e2e suite that never spawns is a misdeclaration`
- A non-spawning `.e2e.mjs` fails `--list` with the file and reason; a spawning `.e2e.mjs`
  stays green; the checks lane rule is unchanged.
- Boundary: pure `suiteName`/`assignLane` callers; BUG-079’s census, if added, must agree.

## 红绿证据

- 先红: `node --test --test-name-pattern "an e2e suite that never spawns is a misdeclaration" tests/checks/suite-discovery.test.mjs` → `not ok 1`; `misdeclaration('tests/lib/method/md.e2e.mjs', 'export const value = 1;')` returned `null` instead of `does not spawn the product`. With the reverse patch (e2e branch removed) the same test fails at the same assertion.
- 后绿: the same test → `ok 1`. A temp-copy probe renamed non-spawning `tests/lib/method/md.spec.mjs` to `md.e2e.mjs`; `node checks/test/run.mjs --list` exited 2 with `tests/lib/method/md.e2e.mjs (does not spawn the product)`; after restoring the rename, `--list` exited 0. `pnpm test:spec` (66 files), `pnpm test:checks` (54 files), and `pnpm openspec:check` pass.
- 变异: `pnpm backlog:prove-red BUG-080-lane-suffix-silent-change` → RED, then GREEN.
- diff (the e2e branch is the reverse mutation; the test fails on its `null` assertion):

```diff
diff --git a/checks/test/lanes.mjs b/checks/test/lanes.mjs
index 554f7f7..b9715f1 100644
--- a/checks/test/lanes.mjs
+++ b/checks/test/lanes.mjs
@@ -157,3 +157,2 @@ export function misdeclaration(rel, text) {
   }
-  if (lane.id === 'e2e' && !spawnsProcess(body)) return 'does not spawn the product';
   return null;
```

## 修复关联

- `checks/test/lanes.mjs` (`misdeclaration`, `spawnsProcess`)
- `checks/test/run.mjs` (grammar-broken message)
- `tests/checks/suite-discovery.test.mjs`
- `docs/testing.md` lane definitions
