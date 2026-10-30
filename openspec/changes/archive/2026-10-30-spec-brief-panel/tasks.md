# Tasks

## 1. Align the brief and panel text

- [x] 1.1 MODIFIED `FINAL carries a source map and settled judgments`; drop the duplicate FINAL timing sentence.
- [x] 1.2 MODIFIED `The decision pack degrades explicitly instead of inventing`; use the pack's actual markers.
- [x] 1.3 MODIFIED `Rubric precedes verdicts`; the unfilled brief is not an init scaffold.

## 2. Verify and record

- [x] 2.1 Confirm the three trace rows and their proofs are unchanged.
- [x] 2.2 Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; record the result.
- [x] 2.3 Archive with the reconciliation issue linked; record the archive in the issue.

## Delivery Record

- 外部行为: No runtime behavior; the brief and panel text now match the pack markers and the real brief path.
- 影响面: `openspec/specs/decision-brief/spec.md` and `openspec/specs/expert-panel/spec.md`; no code, trace-row, or gate change.
- 实际跑了什么: `pnpm openspec:check` (PASS); `pnpm verify` (PASS, 13 gates); `pnpm test` (740 pass, 0 fail).
- 未执行的检查: none; no product behavior or live observation is claimed.

## Deviation Register

- none: the delta only removes a duplicate and a paraphrase; no behavior or proof changed.
