---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-666: The final gate silently skips the outcome check when the H2 option is unknown

## 症状

Changing the H2 `candidate_disposition` option to `accept` and setting `- outcome_kind: rejected` in FINAL.md (then re-pinning the region digests) passes `bsim check --gate final`: the outcome contradicts the disposition and no gate notices.

Contract: `openspec/specs/artifacts/decision-brief/spec.md:27-34` — `FINAL.md` carries an `outcome_kind` derived from the latest `candidate_disposition` (`adopt|revise|alternative|reject`) and "A missing or mismatched outcome (such as `reject` producing `adopted`) SHALL fail the final gate".

## 根因

`checkFinal` computes `const expected = OUTCOME[disposition.option]; if (!expected) return`, so an unknown option disables the check instead of failing closed, and no gate validates the disposition option against `DECISION_OPTIONS`. Boundary: a known option keeps its outcome comparison, and the digest/region checks are unchanged. Falsifier: after the fix the unknown option must fail naming it while a known mismatched outcome keeps failing.

## 复现

```sh
copy a closed run, change the `candidate_disposition` row option to `accept`, set `- outcome_kind: rejected` in FINAL.md, re-pin the two region digests, then `bsim check <run> --gate final` -> observed `PASS final` (exit 0).
```

## 本该红的检查

The final tests cover a known mismatched outcome; none uses an option outside the enum, so the early return was never exercised.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-658, BUG-659, BUG-660, BUG-661, BUG-662, BUG-663, BUG-664, BUG-665, BUG-667
- primary: BUG-655

## 修好判据

A `candidate_disposition` option outside `adopt|revise|alternative|reject` fails the final gate naming the invalid option, and a known option keeps its outcome comparison. Boundary: the digest reconciliation and the region checks are unchanged.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `an unknown candidate disposition option fails the final gate instead of skipping the outcome`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/final.ts`, `packages/bizsim-pack/src/shared/contracts.ts`, `tests/lib/gates/gate-strength.spec.ts`
