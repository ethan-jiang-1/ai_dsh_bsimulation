# Issue: acceptance integrity — advance gates and decision provenance

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Task | 毕业门: 已过 | 可关闭: 是

## 问题与期望结果

`bsim advance` runs one gate chosen by the target phase. `panel`, `structure`,
and `trace` are never consulted by an advance, and `reviewed -> closed` skips
`validated` entirely. A fresh `stress_test` therefore reached `closed` with zero
panel verdicts and zero PEV iterations while `bsim check --gate full` reported
FAIL on the same bundle. Separately, `bsim decide` writes every row as
`owner=user, status=confirmed`, so an operator-supplied answer is
indistinguishable from a human review.

Expected: advancing a run enforces the acceptance gates its run type promises,
a failed gate leaves `state.json` unchanged, and every decision row names who
supplied it.

## 当前情况

- `packages/bizsim-pack/scripts/bsim/cli.mjs:64-70` maps target → one gate:
  `simulated→basis`, `reviewed→assessment`, `validated→pev`, `closed→final`.
- `checked` proof: a fresh `stress_test` reached `closed` with panel=0, PEV=0;
  `bsim check --gate full` on that bundle listed panel/pev failures.
- `packages/bizsim-pack/src/lib/run.mjs:107` hardcodes `user`/`confirmed`.
- `runs/sample-1` H2 rows say “operator-supplied” only in the free-text
  evidence column.
- `openspec/specs/run-protocol/spec.md` already says PEV-A runs for
  `stress_test` and `decision_review`; `docs/design/20-roles.md` says the same.

## 未决问题

- Does a `stress_test` ever get a waiver to skip PEV-A? (Default: no; a run that
  skips PEV-A is a `quick_review`.)
- Does `closed` require `trace`/`present` now, or in a later change? (Deferred:
  present-record enforcement is a separate change; this one wires structure +
  final and the run-type gates.)
- Should `bsim decide` reject an unknown `--type`? (Not in this change.)

## 下一步

One `run-protocol` change with two requirements: (1) phase gate sets derived
from the run type, evaluated as a set, failure leaves state unchanged; (2)
decision provenance (`--owner human|operator`). Red tests first: a stress_test
must be blocked at `reviewed` until panel + PEV-A exist; a quick_review must
still advance; an operator row must not read as `user`.

## 方案与取舍

- Derive gates in `check.mjs` (`phaseGates(runType, target)`) and aggregate them
  there, so the matrix is unit-testable without spawning the CLI.
- Keep `bsim check --gate <name>` single-gate; `advance` uses the set.
- Default `--owner human` preserves existing scripts; `--owner operator` is
  explicit and appears as `owner=operator` in the row.
- Do not add a `--force`: a run that cannot pass its gates is not advanced.

## 验收标准

- `stress_test` at `simulated` with no panel/PEV → `advance --to reviewed`
  fails, names `panel`/`pev`, and leaves phase `simulated`.
- Same run with 3 verdicts + `panel/PANEL.md` + PEV-A `VALIDATE pass` →
  advances to `reviewed`.
- `quick_review` at `simulated` with no panel/PEV → advances to `reviewed`.
- A `stress_test` whose newest PEV-A verdict regresses while at `reviewed`
  cannot advance to `closed`.
- `bsim decide --owner operator` writes `operator`; `--owner human` writes
  `user`; an invalid owner writes nothing and exits non-zero.
- `pnpm verify`, `pnpm test`, `openspec validate --strict` green.

## Change map

- change_count: 1
- changes: run-protocol-acceptance-integrity
- why_this_many: one capability (`run-protocol`), one acceptance seam; the gate
  matrix and provenance must land together because a gate set that can be
  bypassed by an unlabeled decision is not acceptance.
- not_split_because: no second capability; present-record enforcement and
  decision-type validation are separate, later behaviors.
- landing_order: 1/1

## 落地关联

- change: run-protocol-acceptance-integrity
  (archived as `2026-10-22-run-protocol-acceptance-integrity`)
- evidence: `tests/lib/gates.test.mjs`, `tests/cli.test.mjs`; `pnpm verify` 9/9;
  `pnpm test` 32/32; `openspec validate --strict` and `--archived` green
- audit: `_backlog/research/2026-10-22-repo-hygiene-audit.md` findings S1, S4
