# Tasks

## 1. A desktop surface that can see the defect

- [x] 1.1 Red: register `casesDesktopLongToken` at 1280×900 with a 400-character
  title; assert the master's `scrollWidth <= clientWidth` and that every row action
  is inside the viewport. Removing the three CSS rules must make it fail (the matrix
  cannot, which is why this surface exists).
- [x] 1.2 (a standalone `casesLongTokenReplay` was simpler than extracting)  `renderCasesSurface` from `casesMobileErrorReplay` and keep the 390
  view byte-identical in behaviour.
- [x] 1.3 Wire the view in the three places (`VALID_VIEWS`, `want()` map,
  destructured return) and run `pnpm test:page`.

## 2. Sighting

- [ ] 2.1 Real entry: `pnpm test:page` over the real client bundle at 1280×900.
- [ ] 2.2 Falsifier: remove the CSS rules and the new check goes false.

## Delivery Record

- 外部行为: 见验收
- 影响面: `probes/e2e/dom-replay.ts`, `probes/e2e/dom-replay-geometry.ts`, `tests/checks/e2e/dom-replay-geometry.test.ts`
- 验收面: L0
- 证据等级: controlled observation
- 失败类: layout regression that no static check can see.
- 选层理由: 布局只存在于真实浏览器，jsdom 没有 layout；因此用既有的 CDP 页面探针而不是单测
- 台阶: n/a
- 实际跑了什么:
  - `pnpm test:page` **with** the three CSS rules → exit 0, `zeroMasterOverflow: true`, `actionsInsideViewport: true`
  - `pnpm test:page` **without** them (rebuilt client) → exit 1, `zeroMasterOverflow: false`, `actionsInsideViewport: false`
  - `pnpm test` → 303 files green; `pnpm verify --strict-warnings` → 32 gates PASS
- 证据坐标: `probes/e2e/dom-replay.ts` `casesLongTokenReplay`, reported as `report.casesLongToken.checks.zeroMasterOverflow` / `.actionsInsideViewport` (now part of the probe's verdict through `optionalOutputs`)
- 先红检查: removing the three CSS rules makes `zeroMasterOverflow` and `actionsInsideViewport` false and the probe exits 1 — measured. The earlier matrix attempts could not do this, which is why this view exists
- 未执行的检查: `pnpm verify:ci` — CI/release own it

## Deviation Register

- none

## Measured status (round 51)

`casesLongTokenReplay` renders the real Cases list at 1280×900 with a 400-character title and reports `{ masterClient, masterScroll, openRight }`; it is wired into `VALID_VIEWS`, the `want()` map, and the destructured return, and `pnpm test:page --views casesLongToken` produces `hasMetrics: true`.

**But it is not yet a regression**: `pnpm test:page` exits 0 **with and without** the three CSS rules, because the probe's exit status reflects `view.ok` (no crash), not the per-surface `checks`. The observation exists; the assertion that consumes it does not.

Next: make the new surface's checks part of the probe's verdict (as `surfaceMatrix`'s `zeroCardOverflow` is meant to be), or assert the reported `checks` from a test that reads `runtime/e2e/dom/report.json`. Until one of those is in place, BUG-766 stays unproven and this change stays open.

## Round 53: `prove-red` cannot certify a layout fix (measured)

`pnpm backlog:prove-red BUG-766-cases-long-token-overflow` fails by construction:

- the reverse patch that reintroduces the defect is the **three CSS rules**;
- the named coordinate must be a `tests|checks/**` file, and the only such file is the pure evaluator `evaluateCardOverflow`, which is fed literal widths and therefore still passes with the CSS reverted (`prove-red` reports "the named test passed with the reverse patch applied");
- pointing the coordinate at the probe is not possible: `permanentRegression` only accepts `tests|checks/**`, and a browser probe cannot run inside `pnpm test`.

So the defect class is outside `prove-red`'s reach: it is a **rendered-layout** property, and the repo's page-evidence lane (`test:page`) is the only place it can be observed. The honest evidence is the pair recorded in the card:

| condition | `pnpm test:page` | `zeroMasterOverflow` | `actionsInsideViewport` |
|---|---|---|---|
| three CSS rules present | exit 0 | true | true |
| rules removed, client rebuilt | exit 1 | false | false |

**Decision needed (human or reviewer):** either (a) 766 closes on the page-evidence pair and `prove-red` is recorded as structurally inapplicable for this class (a precedent worth putting in `docs/engineering/testing.md`), or (b) 766 stays `已落修` and unclosed, like it did across C3. What must not happen is a fabricated `prove-red` coordinate.
