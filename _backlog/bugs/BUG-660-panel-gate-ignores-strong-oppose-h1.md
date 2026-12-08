---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-660: A strong_oppose panel verdict with no H1 options passes the panel gate

## 症状

A panel verdict rewritten to `strong_oppose` with no H1 option (evidence/rerun/conditional) in `PANEL.md` passes `bsim check --gate panel` and the reviewed set.

Contract: `openspec/specs/artifacts/expert-panel/spec.md:29` — "Any `strong_oppose` verdict SHALL surface H1 options for more evidence, rerun, or conditional progression."

## 根因

`checkChairConsistency` only compares consensus/dissent text and distribution; no code path reads `PANEL.md` or `DECISION.json` for H1 options when a seat says `strong_oppose`. Boundary: a strong_oppose seat with H1 options keeps passing and the consensus/dissent checks are unchanged. Falsifier: after the fix, the same panel without options must fail while one with options passes.

## 复现

```sh
copy a green reviewed run, set cfo verdict to `strong_oppose` with substantive dissent and no H1 option, then `bsim check <run> --gate panel` -> observed `PASS panel` (exit 0).
```

## 本该红的检查

The panel tests assert verdict counts and consensus text; no test pairs a strong_oppose seat with the required H1 option set.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-658, BUG-659, BUG-661, BUG-662, BUG-663, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

Any `strong_oppose` seat whose panel record surfaces no H1 option fails the panel gate naming the seat; a panel with the option passes. Boundary: consensus/dissent and distribution checks are unchanged.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `a strong_oppose verdict without H1 options fails the panel gate`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/panel.ts`, `tests/lib/gates/gate-strength.spec.ts`
