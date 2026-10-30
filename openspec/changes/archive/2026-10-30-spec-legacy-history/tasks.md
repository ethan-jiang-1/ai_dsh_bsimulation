# Tasks

## 1. Align the legacy history

- [x] 1.1 Edit the legacy `Purpose`; it owns the v7/v8 forms, not a current-only protocol.
- [x] 1.2 REMOVE + ADD the reference-move requirement as `A v7 case keeps its root shims`.
- [x] 1.3 MODIFIED `The v8 structure gate follows the current phase`; drop the duplicate 19-file sentence.
- [x] 1.4 MODIFIED the captured-research requirement; replace `(I5)` with the assessment owner.

## 2. Verify and record

- [x] 2.1 Move the reference-move trace row to the new title and keep the proof.
- [x] 2.2 Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; record the result.
- [x] 2.3 Archive with the reconciliation issue linked; record the archive in the issue.

## Delivery Record

- 外部行为: No runtime behavior; the legacy text now names observable v7/v8 contracts and the assessment owner.
- 影响面: `openspec/specs/legacy-runs/spec.md` (including Purpose) and `openspec/specs/simulation-basis/spec.md`; one trace row rename; no gate or migration change.
- 实际跑了什么: `pnpm openspec:check` (PASS); `pnpm verify` (PASS, 13 gates); `pnpm test` (740 pass, 0 fail).
- 未执行的检查: none; no product behavior or live observation is claimed.

## Deviation Register

- none: the delta only removes a false claim, a duplicate, and an I5 label; no behavior or proof changed.
