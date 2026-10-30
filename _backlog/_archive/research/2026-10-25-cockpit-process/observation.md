---
topic: run provenance surface
intent: Live evidence for the bounded process document and the read-only process tab (cockpit-process)
---

> Screenshots for this note are committed alongside it; the measurements remain
> the durable record. Run residue (logs, `state.json`, session ids) stays local.

# Run provenance live check — 2026-10-25

Evidence for the `cockpit-process` change (issue `2026-10-24-cockpit-process-view`). The
document is read-only and lazy; the tab reuses the landed shell and tokens.

## Environment

- Dev Web GUI `http://127.0.0.1:3110`, `DSH_HOME=runtime/harness-home`, profile
  `bizsim`, locale `zh`.
- Headless Chrome, CDP `127.0.0.1:9222`; theme switched through the GUI's own
  control.
- Run: `runs/case-acme-lead` (v9, `decision_review`, closed,
  `accepted_working_view`), opened through a Lead session in that workspace.

## Document

`?detail=process` on the existing route returns `bizsim-process/1`:

| Field | Value for this run |
|---|---|
| phases | intake→reviewed `done`, candidates/validated `skipped` (finalize), closed `current` |
| gates | 20 gate names with attempts and failures (`check:frame` 2 attempts / 2 fails) |
| verdicts | 3 lenses: finance conditional 4, operations_delivery conditional 3, outsider_board conditional 4 |
| PEV | `iter-1`, `pass`, 3 findings — all MINOR |
| HITL | 7 records (`DEC-001`…`DEC-007`), owner operator/user |
| checks | 116 rows (cap 200, not truncated) |
| scope | `mixed`: 6 operator / 1 human; status `accepted_working_view` |
| payload | base projection 31.7 KB; process detail 15.9 KB |

## Surface

Measured at the tab body; every width reports `overflowX: 0` and a scrolling
body (`overflow-y: auto`).

| viewport | phases | verdicts | body sh/ch | sections |
|---|---|---|---|---|
| 1280×757 (docked) | 8 | 3 | 2077 / 681 | 阶段 · 评审意见 · 验证 · 人工决策 · 校验历史 · 缺口 |
| 920×757 (docked) | 8 | 3 | 2352 / 681 | same |
| 575×757 (fullscreen) | 8 | 3 | 2077 / 681 | same |
| 390×757 (fullscreen) | 8 | 3 | 2545 / 681 | same |
| 320×757 (fullscreen) | 8 | 3 | 2890 / 681 | same |
| 1280×757 dark | 8 | 3 | 2077 / 681 | same |

The first screen carries the scope tag (`混合：6 模拟 / 1 人工`) and
`不是真实董事会决定`; the rail shows gate attempts, so a 13-failure
`check:basis` history is visible without being the headline. The footer is
opaque so the FINAL link does not sit on top of prose.

- **Keyboard**: Tab reaches the FINAL link with a 2px brand outline.
- **Reduced motion**: with `prefers-reduced-motion: reduce` emulated, a
  `.bsim-skeleton-line` reports `animation-name: none`.
- Console errors: 0.

## Other runs (same builder, keyless sample)

| run | schema | phase | phases | verdicts | PEV | HITL | scope |
|---|---|---|---|---|---|---|---|
| case-acme-lead | 9 | closed | finalize skips | 3 | pass | 7 | mixed |
| case-acme-2 | 9 | closed | finalize skips | 5 | pass | 5 | human |
| sample-3 | 7 | reviewed | quick_review n/a | 3 | — | 4 | simulated |

A legacy run (`schema < 9`) renders the existing legacy state block instead of
the detail; the tab never claims provenance for a bundle the cockpit marks
legacy.

## Boundaries

- Read-only: no control writes a run file; two keyless reads leave the bundle
  byte-identical; the base projection shape is unchanged (the keyless test pins
  its five keys).
- The detail is lazy (`detail=process`) and fetched on mount/focus, never on the
  2s poll.
- No DAG/canvas, no model identity, no answer control, no second route.
- Not claimed: a real-model run, a 5-option ask, or floating panels.
