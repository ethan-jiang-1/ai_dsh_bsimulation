# Tasks

## 1. Receipt module

- [x] 1.1 Add `present-receipt.mjs` with a schema-1 append/read/match API and a case-relative path normalizer; verify write/read, path traversal rejection, and a mismatched session.
- [x] 1.2 Add the receipt to the case data card and the run template README; verify the data-contract test names `logs/present.jsonl`.

## 2. Host listener

- [x] 2.1 Subscribe to `session/event` in `apply(ctx)` and write a receipt for `deliverables/presented`; verify a temp case receives one row and an outside-case file writes nothing.
- [x] 2.2 Make the listener best-effort: read-only case, malformed state, and a missing host service do not throw; verify with a fake ctx and a read-only directory.
- [x] 2.3 Add a host-boundary delta and a unit test that the half imports only public packages.

## 3. Publish

- [x] 3.1 Make `publish` check a matching receipt first, then the log, and fail with both locations when neither exists; verify a moved case publishes with a receipt and fails without one.
- [x] 3.2 Reject a receipt for another session or path and keep the log fallback; verify four cases: receipt-only, log-only, both, mismatch.
- [x] 3.3 Record which source satisfied the gate in `logs/checks.md`; verify the detail names `receipt` or `session log`.

## 4. Documentation and closeout

- [x] 4.1 Update the install manual, README Data, and `70-feedback-and-traces.md`; verify the documented moved-case behavior.
- [x] 4.2 Add the delivery record and deviation register after the narrowest checks run.


## Delivery Record

- 外部行为: The host half writes a case-relative `logs/present.jsonl` receipt on `deliverables/presented`; `bsim publish` prefers a matching receipt and falls back to the log; a moved case with a receipt publishes.
- 影响面: src/index.js, src/host/receipts.mjs, src/lib/present-receipt.mjs, publish, data card, manual, run-protocol/host-boundary deltas.
- 实际跑了什么: `pnpm verify` (13 gates PASS), `pnpm test` (515 pass), `pnpm test:coverage` (94.32 lines / 78.60 branches / 95.26 functions), `pnpm openspec:check` PASS, `pnpm run release:smoke` (profile/shared/standalone PASS), `pnpm export-dist` (0.1.6 tarball + manual); focused `tests/lib/present-receipt.test.mjs` (4), `tests/lib/host-receipt.test.mjs` (4), `tests/lib/publish.test.mjs` (15).
- 未执行的检查: a live model turn that triggers the host receipt; a Windows host half.

## Deviation Register

- The receipt is a forgeable checkpoint, not a signature; no historical backfill, and the log remains primary when readable.
