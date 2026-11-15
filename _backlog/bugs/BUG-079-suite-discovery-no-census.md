---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: suite-set-census
---

# BUG-079: A suite can disappear and `suite-discovery` stays green

## 症状

Hiding one suite is enough to lose evidence without a red gate:

```sh
mv tests/lib/run/run.spec.mjs tests/lib/run/run.spec.mjs.hidden
node --import ./checks/test/preload.mjs --test tests/checks/suite-discovery.test.mjs
# 5 pass / 0 fail
node checks/test/run.mjs --list
# spec: 65 file(s)   (was 66)
```

No gate names the missing file or the changed suite set. The same happens if a move
updates an import but drops the suite, or if a `git mv` lands in a non-suite suffix.

Contract: `tests/checks/suite-discovery.test.mjs` is the discovery guard; its live-tree
test says “every suite file lands in a lane” and the runner is the one place that
selects evidence. `tests/README.md` / `docs/testing.md` describe the suite set; the
pending carrier migration’s AC6 relies on “the same suites” after a move.

## 根因

`discover` walks the files that exist. The live-tree assertion only checks
`files.length > 100`, so losing 1–68 suites is invisible; `doc-structure` checks that
present suites are mapped, not that a previously present suite is still there. There is
no tracked suite census (path + lane, or a count per lane) for a move to diff against.

Boundary to keep green: legitimate additions must be expressible (a new census entry or
a deliberate count update); a moved suite must keep its lane; no test should need to
read the product tree at import time.

## 复现

```sh
cp tests/lib/run/run.spec.mjs /tmp/run.spec.mjs.bak
mv tests/lib/run/run.spec.mjs tests/lib/run/run.spec.mjs.hidden
node --import ./checks/test/preload.mjs --test tests/checks/suite-discovery.test.mjs
node checks/test/run.mjs --list
mv tests/lib/run/run.spec.mjs.hidden tests/lib/run/run.spec.mjs
```

Evidence: `runtime/tmp/explore/move-audit/probe-hidden-suite.log` (5 pass) and
`probe-hidden-list.log` (spec 65).

## 本该红的检查

`none: P2.` A lost file leaves no file to inspect, so the missing check is a baseline
(census) rather than a red assertion on the moved file. The existing guard only asserts
the files it can see.

## 修复编组

- 编组: solo
- 不并组: BUG-080 is the suffix/lane grammar; this is the suite set baseline.

## 修好判据

- 永久回归: `tests/checks/suite-discovery.test.mjs` :: `the live tree matches the tracked suite census`
- A removed suite, a suite whose lane changed, and a new suite absent from the census each
  fail with the file path and lane.
- Boundary: the census is derived from a tracked file, not from the live tree, so it can
  detect a loss; `pnpm test:<lane>` and `--list` keep their current output shape.

## 红绿证据

未落地：修复后补先红/后绿/变异。

## 修复关联

- `checks/test/lanes.mjs` (`discover`, `assignLane`)
- `tests/checks/suite-discovery.test.mjs`
- `tests/README.md`, `docs/testing.md`
- `_backlog/issues/2026-11-15-test-tree-carrier-migration.md` AC6 (same concern)
