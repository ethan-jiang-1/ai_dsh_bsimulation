# Bug: a failed `bsim check` leaves no trace in the run bundle

> 立卡: 2026-10-22 | 状态: 已修 | 类型: Bug | 严重级别: 中 | 毕业门: 已过 | 可关闭: 否

## 症状

A standalone `bsim check <run> --gate <g>` that fails exits 1 with named errors,
but appends nothing to `logs/checks.md`. Only `init` (`src/lib/init.mjs:50`),
`advance` (`scripts/bsim/commands/lifecycle.mjs:51,60`), and `publish`
(`src/lib/publish.mjs:8,59`) write the ledger, so a run bundle carries no record
of a failed inspection. A fresh agent must re-run the gate to see the symptom:
the "reproduce from the bundle" feedback loop has a hole exactly where it hurts.

## 根因

The check command (`scripts/bsim/commands/check.mjs`) never calls
`appendCheckLog`; the ledger was designed around transitions, not inspections.
Two doc drifts compound it: `docs/design/50-run-state.md` says "check is
read-only" without qualification, and the `docs/design/70` writer table omits
`init` and `publish` as checks.md writers.

## 复现

Observed during the fresh-agent sweep
(`_backlog/_archive/research/2026-10-22-fresh-agent-sweep/2026-10-22-fresh-agent-sweep.md`, dimension 6, finding 1):

1. `bsim check runs/sample-2 --gate panel` → exit 1, two named errors.
2. `cat runs/sample-2/logs/checks.md` → no row for the failed check.

## 修好判据

- A failing standalone `check` appends a FAIL row `check:<gate>` to
  `logs/checks.md` naming the errors; a passing check appends nothing (advance
  already records gate results at transition time).
- `state.json` and `CURRENT.md` stay byte-identical across any `check`.
- Red test first; docs state the precise writer set (50/70/workspace AGENTS).

## 修复关联

- change: `2026-10-22-check-failure-audit-row`

## Change map

- change_count: 1
- changes: 2026-10-22-check-failure-audit-row
- why_this_many: one observable behavior in one capability (`run-protocol`),
  one landing, one red test
- not_split_because: the doc writer-table corrections describe the same
  contract this change creates; splitting them would publish a table that
  disagrees with the code in between
- landing_order: 1/1

## 落地关联

- change: 2026-10-22-check-failure-audit-row (2026-10-22, applied)
