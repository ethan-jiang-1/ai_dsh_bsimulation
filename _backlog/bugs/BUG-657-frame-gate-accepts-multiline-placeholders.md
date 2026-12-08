---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-657: The frame gate accepts multi-line placeholder bodies in required GOAL.md prose sections

## 症状

`frame/GOAL.md` with `## Objective` body `- TBD` on two lines (or `TBD` + blank + `TODO`) passes `bsim check --gate frame` and the `framed` gate set; a table-only body also passes.

Contract: `CHARTER.md:24` ("prose where a section is required must fail"); the gate's own error text "frame ## <section> is empty or a placeholder" (`src/lib/gates/frame.ts:101`).

## 根因

`isPlaceholderText` matches one bare token against the whole section body, so a body of several placeholder lines (or a placeholder wrapped in markdown) is not a match. Boundary: single-line placeholders stay rejected and a real prose section still passes. Falsifier: after the fix the multi-line placeholder fails while the substantive section passes.

## 复现

```sh
copy a green reviewed run, set `## Objective` to two `- TBD` lines, then `bsim check <run> --gate frame` -> observed `PASS frame` (exit 0).
```

## 本该红的检查

The frame tests replace a section body with a single token or an empty body; no test uses a multi-line or markdown-wrapped placeholder.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-658, BUG-659, BUG-660, BUG-661, BUG-662, BUG-663, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

Every `FRAME_SECTIONS` prose body composed only of placeholder tokens (with list markers or markdown decoration) fails frame naming the section; a substantive body passes. Boundary: table-only bodies in a prose section are refused, while table sections are unaffected.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `the frame gate rejects a multi-line placeholder objective and decision owner`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/frame.ts`, `tests/lib/gates/gate-strength.spec.ts`
