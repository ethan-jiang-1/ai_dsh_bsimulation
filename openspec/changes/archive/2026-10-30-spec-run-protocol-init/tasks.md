# Tasks

## 1. Align the discovery and H0 text

- [x] 1.1 Write `specs/run-protocol/spec.md` with MODIFIED `A case entry and discovery are relocatable`; delegate the resolver to `deployment`.
- [x] 1.2 Write MODIFIED `The H0 question is the cover question`; keep the existing scenarios and add the submitted-question case.
- [x] 1.3 Confirm `docs/spec-trace.md` still has one row per requirement and both proofs exist.

## 2. Verify and record

- [x] 2.1 Run `pnpm openspec:check` and record the result.
- [x] 2.2 Run `pnpm verify` and `pnpm test`; record the result.
- [x] 2.3 Archive with the reconciliation issue linked; record the archive in the issue.

## Delivery Record

- 外部行为: No runtime behavior; discovery and H0 pending now name their landed owners in `run-protocol`.
- 影响面: `openspec/specs/run-protocol/spec.md` after archive; no code, trace-row, or phase change.
- 实际跑了什么: `pnpm openspec:check` (PASS); `pnpm verify` (PASS, 13 gates); `pnpm test` (740 pass, 0 fail).
- 未执行的检查: none; no product behavior or live observation is claimed.

## Deviation Register

- none: the delta only aligns the text with D71/D84; no behavior or proof changed.
