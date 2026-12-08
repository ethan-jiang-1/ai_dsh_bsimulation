---
status: 修就绪
opened: 2026-12-09
severity: P1
fix: run-gate-strength-and-data-errors
family: run-gate-strength
---

# BUG-663: The sources gate never cross-checks the markdown and JSON views, so readiness can disagree

## 症状

`BASIS.md ## Sources` says `reference_only` while `basis/sources.json` says `evidence_ready` for the same SRC id, and `bsim check --gate sources` passes; the assessment gate then settles D-IDs on it.

Contract: `openspec/specs/artifacts/basis/spec.md:29` — both views name identical unique `SRC-*` ids with `kind`, `locator`, `owner`, `sha256`, `readiness`, `sensitivity`; :38 — both views validated "with one shared predicate".

## 根因

`checkSourceTable` validates each view separately and compares only SRC-1's sha256 across them; `kind`/`locator`/`owner`/`readiness`/`sensitivity` are enum-checked per view but never compared. Boundary: identical views keep passing and the enum/duplicate-id checks are unchanged. Falsifier: after the fix, a readiness disagreement must fail naming the field and both values while identical views pass.

## 复现

```sh
copy a green reviewed run, set the `## Sources` SRC-1 readiness cell to `reference_only` (JSON stays `evidence_ready`), then `bsim check <run> --gate sources` -> observed `PASS sources` (exit 0).
```

## 本该红的检查

The sources tests assert per-view enums and SRC-1's sha256; no test mutates one view's field and expects a comparison failure.

## 修复编组

- 编组: cluster
- 共同契约: A run gate must go red on the artifact shape it claims to judge, and every gate failure is data (artifact + class), never a raw fs exception or a silent early return.
- 同组: BUG-655, BUG-656, BUG-657, BUG-658, BUG-659, BUG-660, BUG-661, BUG-662, BUG-664, BUG-665, BUG-666, BUG-667
- primary: BUG-655

## 修好判据

Every field the spec lists (`kind`, `locator`, `owner`, `sha256`, `readiness`, `sensitivity`) is compared across the two views and a disagreement fails naming the id and field; identical views pass. Boundary: the ordering and SRC-1-bp rules are unchanged.
- 永久回归: `tests/lib/gates/gate-strength.spec.ts` :: `a readiness disagreement between BASIS.md and sources.json fails the sources gate`

## 红绿证据

<!-- 已落修时填：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

`packages/bizsim-pack/src/lib/gates/sources.ts`, `tests/lib/gates/gate-strength.spec.ts`
