---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-658: The basis gate accepts a placeholder Readiness Summary and the digest freezes over it

## 症状

`## Readiness Summary` = `TBD` passes `bsim check --gate basis`; `basis_authorize approve` then `bsim advance --to simulated` exits 0 and freezes `state.basis_digest` over the placeholder.

Contract: `CHARTER.md:24`; the gate's own error "## Readiness Summary has no data rows" (`src/lib/gates/basis.ts:215`); `openspec/specs/artifacts/basis/spec.md:43-45` — content changes after the freeze fail the structure gate.

## 根因

`hasSectionContent` counts `TBD` as a data row, so the readiness summary passes before the digest freezes; afterwards an edit is refused as post-freeze drift, making the placeholder permanent. Boundary: a one-row readiness summary keeps passing and the digest/freeze behaviour is unchanged. Falsifier: after the fix `TBD` must fail basis before authorize, while a real row passes and freezes identically.

## 复现

```sh
init a quick_review run, advance to basis, replace `## Readiness Summary` with `TBD`, then `bsim check <run> --gate basis` -> `PASS`; `bsim decide ... basis_authorize approve` -> 0; `bsim advance <run> --to simulated` -> 0 (state.phase=simulated).
```

## 本该红的检查

The basis negative tests cover unknown roles/materiality and digest drift, not a placeholder row in the readiness table.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-659, BUG-660, BUG-661, BUG-662, BUG-663, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

A readiness summary whose rows are only placeholders fails basis before the digest freezes; a real row passes and the freeze is unchanged. Boundary: the digest computation and the post-freeze drift error are untouched.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `the basis gate rejects a placeholder readiness summary before the digest freezes`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/basis.ts`, `tests/lib/gates/gate-strength.spec.ts`
