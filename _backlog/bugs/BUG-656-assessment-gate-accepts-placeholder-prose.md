---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-656: The assessment gate accepts placeholder-only prose: Core conclusion TBD and Human decisions TODO pass

## 症状

`ASSESSMENT.md` with `## Core conclusion` body `TBD` (and `## Human decisions needed` body `TODO`) passes `bsim check --gate assessment` and the whole reviewed gate set.

Contract: `CHARTER.md:24` — "wrong types, wrong columns, and prose where a section is required must fail"; the gate's own error strings are "## Core conclusion is empty" / "## Human decisions needed is empty" (`src/lib/gates/assessment.ts:167,169`).

## 根因

`hasSectionContent` treats any line containing an alphanumeric character as content, and `isPlaceholderText` (already used by `final.ts`/`frame.ts`) is never applied to these sections. So a single `TBD` satisfies a required prose section. Boundary: a substantive sentence keeps passing, and the missing-section errors are unchanged. Falsifier: after the fix, `TBD` must fail assessment while a real conclusion passes.

## 复现

```sh
copy a green reviewed run, replace the `## Core conclusion` body with `TBD`, then `bsim check <run> --gate assessment` -> observed `PASS assessment` (exit 0). Same with `## Human decisions needed` = `TODO`.
```

## 本该红的检查

The assessment negative tests mutate enum/row shapes, not the prose sections' bodies, so the placeholder class had no red shape on this gate.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-657, BUG-658, BUG-659, BUG-660, BUG-661, BUG-662, BUG-663, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

A required prose section whose body is only placeholders (`TBD`/`TODO`/`...`/`<fill in>`) fails assessment naming the section; a substantive body passes. Boundary: the enum and column checks are unchanged.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `the assessment gate rejects placeholder-only core conclusion and human decision prose`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/assessment.ts`, `tests/lib/gates/gate-strength.spec.ts`
