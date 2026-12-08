---
status: 修就绪
opened: 2026-12-09
severity: P0
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-655: The structure gate never compares CURRENT.md's - Gate: line, so a weakened gate set passes

## 症状

`CURRENT.md` carries `- Gate: reviewed: authorize + structure + brief + assessment + scenario`. Rewriting it to `- Gate: reviewed: structure`, deleting it, or replacing it with a closed-phase set leaves `bsim check --gate structure` at PASS (exit 0) and the phase gate set green.

Contract: `openspec/specs/run/gates/spec.md:124-129` — "its `- Gate:` line SHALL match the exact gate set returned by `phaseGates(run_type, target)`" and the scenario "WHEN `CURRENT.md` ... disagrees with `phaseGates` THEN `bsim check --gate structure` fails naming the drift".

## 根因

`compassErrors` lists the derived lines it compares (`phase`, `run_type`, `language`, `iteration`, `schema`, `active_decision`, `active_candidate`) and its duplicate-key loop filters `^[a-z_]+$`, so the capitalised `Gate` line is skipped by both; `navigation.ts` renders it as prose and no gate reads that text back. The compass is the operator's only statement of which gates a phase advance enforces. Boundary: every other derived line keeps its current comparison, and `bsim advance`'s own gate evaluation is unchanged. Falsifier: after the fix, the weakened line must fail structure while the correct line passes.

## 复现

```sh
copy a green reviewed quick_review run, rewrite its `- Gate:` line to `- Gate: reviewed: structure`, then:
`node packages/bizsim-pack/scripts/bsim/cli.mjs check <run> --gate structure` -> observed `PASS structure` (exit 0). Expected: `FAIL structure` naming the drift.
```

## 本该红的检查

The structure gate's negative tests cover duplicate `- phase:`, posture and `## Question` drift, but no test rewrites the `- Gate:` line, so the requirement's own example was never exercised.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-656, BUG-657, BUG-658, BUG-659, BUG-660, BUG-661, BUG-662, BUG-663, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

`- Gate:` must equal the `phaseGates(run_type, target)` list exactly (order-insensitive set comparison); a weakened, extra, or missing line fails `structure` naming the drift; a correct line passes and every other compass check is unchanged. Boundary: the same check must not fire on the closed-phase list when it matches.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `the structure gate fails when CURRENT.md advertises a weaker gate set than phaseGates`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/structure.ts` (`compassErrors`), `packages/bizsim-pack/src/lib/navigation.ts`, `tests/lib/gates/gate-strength.spec.ts`
