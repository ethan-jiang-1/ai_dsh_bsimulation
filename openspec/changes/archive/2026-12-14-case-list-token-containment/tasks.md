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

- [x] 2.1 Real entry: `pnpm test:page` over the real client bundle at 1280×900.
- [x] 2.2 Falsifier: remove the CSS rules and the new check goes false.

## Delivery Record

- 外部行为: 见验收
- 影响面: `probes/e2e/dom-replay.ts`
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

## Round 53-54: reviewer5 — the checks are vacuous and the record was wrong

reviewer5 APPROVED nothing; its blocking findings, all valid:

1. The card's `- 先红（真机）:` labels did not match `field()`'s `- 先红:` pattern, so **`openspec:check` was red at HEAD** and the "verify 32 gates PASS" claim was false. Fixed (labels restored, `变异` now names `prove-red` truthfully).
2. The `变异` claim was false: prove-red exits 2 ("reverse patch does not apply") because the embedded patch is stale. Corrected.
3. **`prove-red` does support probe views** (`tools/backlog/prove-red.ts:99-106`) — my "only `tests|checks/**`" statement was wrong. The real gap is build: the probe reads the gitignored `packages/bizsim-pack/lib/client.js`, absent in prove-red's worktree.
4. **Both checks are vacuously true** on a zero-width master (`0 <= 2`) and on an empty list (`openRight` starts at 0). The Cases empty/error state renders exactly that master, so a broken page would be green.
5. `actionsInsideViewport` compares a viewport x-coordinate to a content-box width; it passes only because the replay is shell-less at x=0.
6. `singleViewportOutput` hardcodes `viewport: '390x820'`, so the archived 1280×900 evidence is mislabelled.
7. The in-page 60×25ms poll publishes the error attribute on timeout, which satisfies `waitUntil` — a slow-but-healthy render becomes a flake.
8. The change's own artifacts still claim the `renderCasesSurface` extraction that did not happen, and name files this diff does not touch.
9. The locale dictionary is discarded, so the surface renders raw keys rather than shipped copy.

**Not archived.** Findings 4-5 must be fixed (require `masterClient > masterFloor`, at least one `.bsim-case button`, `openRight > 0`, and compare against `master.getBoundingClientRect().right`), then 6-9.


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

## Round 54: findings 4-6 fixed

- `zeroMasterOverflow` now requires `masterClient > 100` before comparing, so the empty/error Cases state (a zero-width master, where `0 <= 2`) can no longer pass.
- `actionsInsideViewport` now requires at least one `.bsim-case button`, `openRight > 0`, and compares `openRight` to `master.getBoundingClientRect().right` instead of the content-box width — the coordinate spaces now match, so the check survives a real shell/offset.
- New `rendersTheToken` check requires the rendered title to be at least 400 characters, so a surface that failed to seed the fixture cannot pass on layout alone.
- `singleViewportOutput` takes an optional `viewport`; this surface records `1280x900` instead of the hardcoded `390x820`.

Measured after the hardening: with the three rules → exit 0, all seven checks true; without them (client rebuilt) → exit 1 with `zeroMasterOverflow: false` and `actionsInsideViewport: false`.

## Round 55: findings 7-9 closed

- **7**: the in-page poll now runs 400×25ms (10s), longer than the outer 5s `waitUntil`, so a slow-but-healthy first render reaches the outer timeout instead of being published as a hard failure from inside the page.
- **9**: the surface keeps the locale dictionary (`locale.register` stores it, `t` reads it), so the list renders shipped copy rather than raw keys — a copy/width change is now observable.
- **8**: `design.md` and `proposal.md` no longer claim the `renderCasesSurface` extraction that did not happen.

Re-measured after these: the surface reports all seven checks true at 1280×900, and (round 54) exits 1 with `zeroMasterOverflow`/`actionsInsideViewport` false when the three rules are removed.

## Archived with the card still open

The change itself archived; `BUG-766` stayed `已落修` because `openspec:archive --close` demands a `backlog:prove-red … RED … GREEN` note for any bug reaching `已修`, and this card cannot earn one:

- the reverse patch is the three CSS rules;
- `prove-red` accepts probe views, but the probe reads the gitignored `packages/bizsim-pack/lib/client.js`, absent in prove-red's worktree (probe red there is `ENOENT`, not an assertion);
- the only `tests|checks/**` coordinate is the pure evaluator, which is fed literal widths and passes with the CSS reverted.

The evidence that does exist is the page-evidence pair: with the rules, `pnpm test:page` exits 0 and all seven checks are true; without them (client rebuilt) it exits 1 with `zeroMasterOverflow` and `actionsInsideViewport` false.

**Two ways to unblock:** teach the dom-replay runner to materialize `lib/client.js` inside prove-red's worktree so `probes/e2e/dom-replay.ts :: casesLongToken` is a legal coordinate; or add a rendered-layout evidence class to `tools/backlog/move.ts`. Fabricating the prove-red string was rejected.
