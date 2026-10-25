# Tasks

## 1. Contract first

- [ ] 1.1 Red test: `buildProcessDetail` returns the eight phases, the gate
      result, three verdicts with dissent, the PEV summary, HITL owners, checks,
      scope, and `truncated`; a broken file lands in `errors[]`.
- [ ] 1.2 Red test: the route serves the detail only with `detail=process`; the
      base projection keeps its shape; two reads leave the run byte-identical.
- [ ] 1.3 Red test: the client registers `bizsim-process` (order 42, localized
      chip/guide) and fetches the detail only for the visible tab.

## 2. Data

- [ ] 2.1 `buildProcessDetail(runDir, state)` with bounds and truncation.
- [ ] 2.2 `?detail=process` on `/bizsim/projection`; 404 for non-run, degraded
      on bad JSON, no writes.
- [ ] 2.3 Fixtures: closed, simulated, quick_review, legacy.

## 3. Surface

- [ ] 3.1 Tab type + guide entry, order 42, chip `过程`/`Process`.
- [ ] 3.2 Rail: eight phases, current expanded, gate/artifacts/HITL per phase.
- [ ] 3.3 Credibility board: lenses + dissent, PEV, HITL, checks history, scope,
      gaps/triggers, FINAL.
- [ ] 3.4 Lazy store entry: fetch on mount/focus/manual, not the 2s poll.
- [ ] 3.5 States: loading skeleton, error block, legacy, truncated.

## 4. Proof

- [ ] 4.1 `pnpm verify`, `pnpm test`, `pnpm openspec:check`.
- [ ] 4.2 Live: 320/390/575/920, light/dark, keyboard, reduced motion; two runs.
- [ ] 4.3 Evidence README + `docs/design/40-cockpit.md`; archive + close the card.

## Delivery Record

- 外部行为: 落修中。
- 影响面: 落修中。
- 实际跑了什么: 落修中。
- 未执行的检查: 落修中。

## Deviation Register

- none: 目前无偏差。
