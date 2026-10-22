# Tasks

## 1. Red tests

- [x] 1.1 `tests/lib/failure-rerun.test.mjs`: a block request leaves status
  unchanged; a human `block` blocks advance and other decisions; `resume` clears;
  `supersede` is terminal.
- [x] 1.2 `bsim rerun` archives evidence, increments iteration, returns to
  `basis`, clears the digest/active candidate, keeps input/basis; a legacy run
  and an early run are refused.
- [x] 1.3 Feedback routes are finite; an unknown route writes no row.

## 2. Implementation

- [x] 2.1 `ledger.mjs`: `block_disposition`, blocked/terminal guards, feedback
  route, `pendingBlockRequest`.
- [x] 2.2 `commands/ledger.mjs`: `bsim block`, feedback `--route`.
- [x] 2.3 `commands/rerun.mjs` + CLI.
- [x] 2.4 `lifecycle.mjs`: status warning, blocked/superseded advance/publish.
- [x] 2.5 `FEEDBACK.md` route column.

## 3. Docs

- [x] 3.1 playbook failure/rerun/H-node tables; design/50/70;
  `workspace/AGENTS.md`, `workspace/NODES.md`; `docs/decisions.md` (D26).
- [x] 3.2 `docs/spec-trace.md`: rows after the archive.

## Delivery Record

- 外部行为: `bsim block` writes a human-decision feedback request without
  changing status; a human `block_disposition block|resume|supersede` sets/clears
  a block or makes the run terminal; `advance`/other decisions fail while
  blocked; `bsim rerun` archives evidence to `history/iter-<old>/`, increments
  the iteration, and returns to `basis`; feedback routes are finite.
- 影响面: `ledger.mjs`, `commands/{ledger,rerun,lifecycle}.mjs`, the feedback
  template, playbook/NODES/design, docs, tests. Additive; rerun needs v4+; no
  state migration.
- 实际跑了什么: `pnpm test` — 270 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS; failure-rerun tests cover block, resume,
  supersede, rerun, legacy, and feedback routes.
- 未执行的检查: no real long run/rerun; no session replay; the playbook tables are
  reviewed by a human, not a gate.

## Deviation Register

- `bsim block` uses `source: system` for the agent request (the row is still
  `human_decision`/`pending`); the human decision is the only status change.
- `rerun` keeps `session_id`; a new execution can attach a new session. The card
  did not require clearing it.
- No run-contract bump: the commands are additive and rerun checks v4+.
