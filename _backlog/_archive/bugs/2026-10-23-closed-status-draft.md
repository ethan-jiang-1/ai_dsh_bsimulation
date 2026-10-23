# BUG: closed run status remains draft_by_agent

> 严重级别: P2 | 发现: 2026-10-23 | 状态: 已修 
> 修复: none (0-change implementation fix)

## 症状

A `closed` run shows `status: draft_by_agent` in `bsim status`/`CURRENT.md`; the
agent has finished and the FINAL is adopted. The status is misleading in the
post-T-004 E2E (`runs/case-acme-ai-cost`).

## 根因

`packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` set
`status = target === 'reviewed' ? 'human_review_needed' : 'draft_by_agent'` for
every advance, including `closed`. The terminal phase kept the agent-working
label.

## 修好判据

- An advance to `closed` records `status: accepted_working_view` (already an
  allowed STATUS) while the phase is `closed`.
- `tests/lib/did-settlement.test.mjs` and `tests/cli/lifecycle.test.mjs` cover
  the closed status; `pnpm test`/`pnpm verify` green.
- The existing T-004 state is not hand-edited (one state writer); its phase is
  terminal and its old status label is a documented residual.

## 修复关联

- none: 0-change; tests `tests/lib/did-settlement.test.mjs :: a closed run
  records accepted_working_view` and `tests/cli/lifecycle.test.mjs :: a closed
  run publishes after present...`. E2E evidence
  `_backlog/_archive/research/evidence/2026-10-23-e2e-post-t004/`.
