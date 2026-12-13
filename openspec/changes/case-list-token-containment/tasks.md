# Tasks

## 1. A desktop surface that can see the defect

- [ ] 1.1 Red: register `casesDesktopLongToken` at 1280×900 with a 400-character
  title; assert the master's `scrollWidth <= clientWidth` and that every row action
  is inside the viewport. Removing the three CSS rules must make it fail (the matrix
  cannot, which is why this surface exists).
- [ ] 1.2 Extract `renderCasesSurface` from `casesMobileErrorReplay` and keep the 390
  view byte-identical in behaviour.
- [ ] 1.3 Wire the view in the three places (`VALID_VIEWS`, `want()` map,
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
- 实际跑了什么: `pnpm test:page` (measured: exits 0 with and without the CSS on the matrix surface, which is why this view is needed)
- 证据坐标: the `casesDesktopLongToken` surface's `zeroMasterOverflow` and `actionsInside` checks in the probe output
- 先红检查: removing the three CSS rules must make the new check false; the matrix run recorded above proves the previous surface could not
- 未执行的检查: `pnpm verify:ci` — CI/release own it

## Deviation Register

- none
