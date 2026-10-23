# Tasks

## 1. Red tests

- [x] 1.1 `tests/contracts/cockpit-client.test.mjs`: the tab definition has a
  `BizSim Cockpit` guide entry.
- [x] 1.2 `tests/lib/cockpit.test.mjs`: a reviewed run without `review_route`
  reports `review_route`, not `candidate_disposition`.

## 2. Implementation

- [x] 2.1 `src/client/client.js`: guide entry (order 40, title, description).
- [x] 2.2 `src/cockpit/projection.mjs`: review-route-before-disposition order.

## 3. Docs and live evidence

- [x] 3.1 `docs/design/40` notes the Start-page capsule and HITL order.
- [x] 3.2 Live dev profile screenshots: Start capsule, cockpit pending, cockpit
  FINAL, FINAL route; runtime evidence only.
- [x] 3.3 `docs/spec-trace.md`: row after the archive.

## Delivery Record

- 外部行为: the right-sidebar Start page lists **BizSim Cockpit**; picking it
  opens the read-only tab. A reviewed run with no H1 route reports
  `review_route`; after H1 it reports `candidate_disposition`.
- 影响面: client bundle guide entry, projection HITL order, tests, design/40.
  Additive; no state/route/write change.
- 实际跑了什么: `pnpm test` — 281 pass, 0 fail; `pnpm verify` — 9/9 PASS;
  `pnpm openspec:check` — PASS. A live dev Web profile on 3151 with the linked
  pack showed the capsule and cockpit; screenshots at
  `runtime/cockpit/shots/{05-cockpit-pending,06-start,07-cockpit-final,08-final}.png`.
- 未执行的检查: no automated browser CI; the live run is the evidence.

## Deviation Register

- The fix was found during the user-requested live run, after the cockpit change
  closed; this small change records the post-landing correction.
- The live screenshots use a runtime demo run (`runs/sample-3`), not a
  product run.
