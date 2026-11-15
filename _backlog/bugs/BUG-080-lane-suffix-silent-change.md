---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: lane-suffix-misdeclaration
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

未落地：修复后补先红/后绿/变异。

## 修复关联

- `checks/test/lanes.mjs` (`misdeclaration`, `spawnsProcess`)
- `tests/checks/suite-discovery.test.mjs`
- `docs/testing.md` lane definitions
