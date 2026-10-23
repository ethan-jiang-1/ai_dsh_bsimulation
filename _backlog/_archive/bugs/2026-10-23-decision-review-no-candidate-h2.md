# BUG: decision_review cannot record H2 on the finalize/no-candidate path

> 严重级别: P1 | 发现: 2026-10-23 | 状态: 已修 
> 修复: none (0-change implementation fix)

## 症状

A real `decision_review` at `reviewed` with H1 `finalize` and no candidates
cannot record the H2 disposition. `bsim decide <run> --type candidate_disposition
--option adopt` fails with `candidate_disposition requires an active candidate`,
so the FINAL gate cannot see an H2 row and the run cannot close.

## 根因

`packages/bizsim-pack/src/lib/ledger.mjs` unconditionally required
`state.active_candidate` for every `decision_review` candidate_disposition. That
conflates the candidates route with the finalize/no-candidate path. The case
manual and the C2 fixture already use `candidate_disposition adopt` with
`candidate=none` for a non-candidate run.

## 复现

1. `runs/case-acme-ai-cost` at `reviewed`, H1 `review_route finalize` (DEC-003),
   `active_candidate: null`.
2. `bsim decide <run> --type candidate_disposition --option adopt --owner human`.
3. Before the fix: `candidate_disposition requires an active candidate`. After:
   `DEC-004` with `candidate=none`, and the FINAL gate can run.

## 修好判据

- A `decision_review` with H1 `finalize` and no active candidate records
  `candidate_disposition adopt` with `candidate=none`.
- The candidates route still requires an active candidate; the non-decision
  branch still rejects a named candidate.
- `tests/lib/h2-no-candidate.test.mjs` covers the finalize/no-candidate path;
  `pnpm test`/`pnpm verify` green.

## 修复关联

- none: 0-change implementation fix; the run-protocol/case manual already
  describe the no-candidate H2. Keyless test:
  `tests/lib/h2-no-candidate.test.mjs`. Real-run evidence: DEC-004 on
  `runs/case-acme-ai-cost`.
