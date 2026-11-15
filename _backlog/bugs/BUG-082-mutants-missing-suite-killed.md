---
status: 修就绪
opened: 2026-11-16
severity: P2
fix: mutant-suite-preflight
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

- 永久回归: `tests/checks/` :: `a missing mutant suite is a config error, not KILLED`
- A missing suite exits non-zero with the mutant id and path, and does not write a
  `KILLED` row or a green report; a surviving/killed mutant keeps its current output.
- Boundary: `--list`, `--only`, the dirty-tree refusal, and the report shape.

## 红绿证据

未落地：修复后补先红/后绿/变异。

## 修复关联

- `checks/mutants/run.mjs` (`runSuite`, result mapping)
- `tests/checks/` (new runner guard)
- `docs/testing.md` / `docs/evaluation.md` (mutant baseline meaning)
