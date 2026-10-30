# Tasks

## 1. Align the gate text with v10

- [x] 1.1 Write `specs/run-gates/spec.md` with REMOVED `A case at the current schema requires the decision brief` and ADDED `A current-schema case requires the decision brief`.
- [x] 1.2 MODIFIED `The trace gate requires a completed turn with provable provenance`; drop persona and prompt prose.
- [x] 1.3 MODIFIED `The pack gate fails a mismatched agent pack`; add the accepted-identity path.
- [x] 1.4 MODIFIED `Publishing requires a present record`; delegate evidence detail to `run-protocol`.

## 2. Verify and record

- [x] 2.1 Move the brief trace row to the new title and keep the proof.
- [x] 2.2 Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; record the result.
- [x] 2.3 Archive with the reconciliation issue linked; record the archive in the issue.

## Delivery Record

- 外部行为: No runtime behavior; the gate text now names v10, the accepted pack identity, and the run-protocol publish owner.
- 影响面: `openspec/specs/run-gates/spec.md` and one renamed `docs/spec-trace.md` row after archive; no code or gate change.
- 实际跑了什么: `pnpm openspec:check` (PASS); `pnpm verify` (PASS, 13 gates); `pnpm test` (740 pass, 0 fail).
- 未执行的检查: none; no product behavior or live observation is claimed.

## Deviation Register

- none: the delta only removes stale era and duplicate-owner text; no behavior or proof changed.
