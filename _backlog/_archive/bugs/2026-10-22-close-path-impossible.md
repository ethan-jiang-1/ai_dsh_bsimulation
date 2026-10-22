# BUG-001: no legal path reaches `closed`

> 严重级别: P0 | 发现: 2026-10-22 | 状态: 已修
> 修复: 2026-10-22-acceptance-satisfiable

## 症状

`bsim advance <run> --to closed` cannot succeed for any run that satisfies the
documented delivery order (write FINAL -> close -> present -> publish).

```text
bsim: gates failed [structure]: structure: deliverables/FINAL.md exists before closed
```

Without `deliverables/FINAL.md` the same advance fails on the `final` gate.

## 根因

Two normative requirements contradict each other, and both are evaluated before
the phase switch:

- `openspec/specs/decision-brief/spec.md:11-19` — a non-terminal run SHALL NOT
  contain FINAL; the structure gate fails if it does.
- `openspec/specs/run-protocol/spec.md:75-80` — every run SHALL pass structure
  **and final** before `closed`.

`phaseGates()` returns both (`src/lib/check.mjs:33`), so the acceptance set is
unsatisfiable. The spec has only the negative scenario "Closing without FINAL"
(`run-protocol/spec.md:95-98`); no scenario states that a compliant run can
close.

Introduced by `a0066b4` (2026-10-22 14:53), after the only closed run
(`runs/sample-1`, 2026-10-21 17:14) was recorded. That run now fails `structure`
for a second reason (`basis_digest` null), so the terminal step has no live
evidence.

## 复现

```sh
T=$(mktemp -d); R="$T/run"; B=packages/bizsim-pack/scripts/bsim/cli.mjs
node $B init "$R" --bp tests/fixtures/bp/sample.md --type quick_review
# fill scenarios, advance to reviewed, write FINAL with all 12 sections
node $B advance "$R" --to closed      # exit 2, structure: FINAL exists before closed
```

## 修好判据

- One command sequence reaches `closed` and then `publish` on a fresh bundle.
- A run at `reviewed`/`validated` without FINAL still cannot close.
- `pnpm test` contains that end-to-end sequence and fails when either gate is
  removed.
- `decision-brief` and `run-protocol` state one compatible rule; the four docs
  that describe the order (`61-run-playbook`, `50-run-state`, `workspace/AGENTS`,
  `NODES`) match it.

## 修复关联

- change: `2026-10-22-acceptance-satisfiable` (archived 2026-10-22)
- proof: `tests/cli/lifecycle.test.mjs` reaches `closed` for a `quick_review` and a
  `decision_review`; removing the `final` gate or the H2 row makes it red.
