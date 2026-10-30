# Tasks

## 1. Align the Basis lifecycle

- [x] 1.1 MODIFIED `Every run owns one Basis ledger`; scope presence from the `basis` phase.
- [x] 1.2 MODIFIED `Every Basis source has an id and a ledger`; first write seeds `SRC-1`, init does not write it.
- [x] 1.3 MODIFIED `Source readiness and sensitivity are declared`; delegate the restricted web guard to `run-protocol`.
- [x] 1.4 MODIFIED `Basis rows resolve source ids`; remove the I5 deferral.

## 2. Verify and record

- [x] 2.1 Confirm the four trace rows and their proofs are unchanged.
- [x] 2.2 Run `pnpm openspec:check`, `pnpm verify`, and `pnpm test`; record the result.
- [x] 2.3 Archive with the reconciliation issue linked; record the archive in the issue.

## Delivery Record

- 外部行为: No runtime behavior; the Basis text now names the `basis` phase, the first ledger write, and the run-protocol guard owner.
- 影响面: `openspec/specs/simulation-basis/spec.md` after archive; no code, trace-row, or gate change.
- 实际跑了什么: `pnpm openspec:check` (PASS); `pnpm verify` (PASS, 13 gates); `pnpm test` (740 pass, 0 fail).
- 未执行的检查: none; no product behavior or live observation is claimed.

## Deviation Register

- none: the delta only removes stale phase, I5, and duplicate-owner text; no behavior or proof changed.
