# Bug: PEV gate accepts `validation_verdict: fail`

> 立卡: 2026-10-22 | 状态: 已修 | 类型: Bug | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

`bsim check --gate pev` passes when the newest `pev/*/iter-*/VALIDATE.md` contains
`validation_verdict: fail`, because the gate checks that the field exists but not
that its value is `pass`. A run can therefore advance past an official failed
PEV-A validation without a human adjudication.

Expected: the PEV gate fails unless the newest iteration's Validator verdict is
`validation_verdict: pass`; a disputed fail can only advance after an explicit
human decision or a fresh independent validation.

## 当前情况

- `runs/sample-2` is at `simulated` (state revision 5).
- `pev/a/iter-1/VALIDATE.md`, `iter-2`, and `iter-3` all say `validation_verdict: fail`.
- `iter-3` raised F-301 CRITICAL; the Lead's DISPOSITION rejects it with a
  direct-simulation disproof (K(0.94) = 63.157, not 52.4088), but the official
  Validator verdict remains `fail`.
- `bsim check . --gate pev` returns PASS (it only checks plan/execute/validate/
  disposition presence and the verdict field).
- `bsim advance . --to simulated` succeeded with `gate basis PASS`; the PEV
  verdict was not a gate at all.
- Full evidence and the human packet: `runs/sample-2/H1-REVIEW.md`; session
  `session-<redacted>`.

## 影响

- A failed PEV-A can be bypassed by a Lead disposition, even when the Validator
  says fail; `pnpm verify`/product gates cannot catch it.
- The H1 review now has to ask the human whether to accept a disproof, reverse
  the phase, or re-run a fourth independent validator.

## 下一步 / 验收标准

- `checkPev` requires the newest iteration's `VALIDATE.md` to match
  `validation_verdict: pass` (and still requires DISPOSITION).
- Add a failing test with `validation_verdict: fail`, and keep the pass test.
- A red test first; then the narrow gate fix; run `pnpm verify` + `pnpm test`.
- Decide separately whether `runs/sample-2` stays at `simulated` or is re-run;
  do not hand-edit `state.json`.

## Change map

- change_count: 1
- changes: pev-gate-requires-pass
- why_this_many: one gate contract (`run-protocol` / PEV), one landing, one
  red test; the H1 review and bug card are evidence, not a second change
- not_split_because: no second capability; the bug card and gate fix must land
  together
- landing_order: 1/1

## 落地关联

- change: pev-gate-requires-pass (2026-10-22, archived as `2026-10-22-pev-gate-requires-pass`)

## Fix

`checkPev` now requires `validation_verdict: pass` on the newest iteration; a
`fail` test was added. `runs/sample-2` correctly fails the gate and remains at
`simulated` for H1 adjudication.
