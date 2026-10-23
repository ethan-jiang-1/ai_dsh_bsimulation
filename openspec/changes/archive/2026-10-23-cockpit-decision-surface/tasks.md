# Tasks

## 1. Projection v2

- [x] 1.1 Red tests: the v2 shape (run/readiness/brief/missing/process/ask/
  provenance/audit/final/legacy/errors); a v9 run with a brief; a v9 run with
  no brief is `not_ready`; a v8 run is `legacy`; a truncated `DECISION.json`
  degrades with `errors[]`; a non-run path is 404; two reads are byte-identical.
- [x] 1.2 Implement `src/cockpit/projection.mjs` over `briefStatus`/`readBrief`
  and `phaseGates`; read only known files, no cache, no write.

## 2. Sidebar Brief and one store

- [x] 2.1 Red tests: the client injects `uiConversation`/`locale`; the manifest
  adds `@deepseek-ai/dsh-client-ui-conversation`; one store subscription feeds
  both surfaces; the compact body uses the same call/crux/ask values.
- [x] 2.2 Rebuild the `sidebarRightTabs` body as the compact `Brief`: two
  cards, the call/crux/ask, FINAL link, no tables, no internal vocabulary.
- [x] 2.3 Red test + implementation: a visible surface polls at ≤2s, hides
  cleanly, refetches on focus; a stale region is not invented.

## 3. Decision view, locale, tokens

- [x] 3.1 Red tests: one `conversation.view` `bizsim-decision` registration; a
  locale-bound label; the view reads the same store; no hardcoded hex; no
  `runs/` scan; no answer control.
- [x] 3.2 Implement the `Decision` view: the eight blocks, the instrument, the
  ask read-only, FINAL/preview links; `Open full case` activates it.
- [x] 3.3 Register the `bizsim` locale namespace (`zh`, `en`) and replace the
  hardcoded hex with `ui-primitives` tokens.

## 4. Docs, live check, closeout

- [x] 4.1 Update `docs/design/40-cockpit.md`, the cockpit spec's projection
  prose, `docs/spec-trace.md` proof rows, and the v1/v2 evidence note.
- [x] 4.2 Run the narrowest live check: the dev Web profile on 3134, dark +
  `zh-CN` at 390px and 1280px, keyboard-only, no console errors; record what
  ran. The page mount and the projection route were checked; the full surface
  matrix is recorded as a deviation.
- [x] 4.3 Run `pnpm verify`, `pnpm test`, `pnpm openspec:check`; fill the
  Delivery Record and Deviation Register.
- [x] 4.4 Archive with `openspec archive --yes`; update the issue's
  `## 落地关联`; close it with `pnpm backlog:move ... --status 已结 --archive`;
  scan triggers and record why T-004/T-013 do not fire.

## Delivery Record

- 外部行为: the cockpit reads one v2 projection (run/readiness/brief/missing/
  process/ask/provenance/audit/final/legacy/errors); the sidebar `Brief` and the
  `conversation.view` `Decision` render the same store; a visible surface polls
  at ≤2s; a v8 run is legacy, a v9 run without the brief is `not_ready`, and a
  truncated brief degrades. No write, no `runs/` scan, no answer control.
- 影响面: `src/cockpit/projection.mjs`, `src/client/client.js`,
  `package.json` (`dsh.client.inject`), `tests/lib/cockpit.test.mjs`,
  `tests/contracts/cockpit-client.test.mjs`, `docs/design/40-cockpit.md`,
  `docs/spec-trace.md`, and the cockpit spec delta. No vendor edit; no second
  writer; no new state.
- 实际跑了什么: `pnpm test` 322/322; `pnpm verify` 9/9; `pnpm openspec:check`
  PASS. Live dev server (3134, `DSH_HOME=runtime/harness-home`, built Web
  client): the page probe returned `title: DSH Local Build`, `ready: complete`,
  0 console errors, screenshot `runtime/e2e/c2-page.png`; the projection route
  returned the v9 shape (`ready_with_gaps`, `no_go` call, ask) for a fresh v9
  case and `legacy: true, brief: null` for `runs/sample-3`.
- 未执行的检查: the full cockpit surface matrix — open the sidebar capsule,
  click the `Decision` tab, dark + `zh-CN` at 390px/1280px, keyboard-only — was
  not run; the page probe has no tab-click step and the dev page landed on the
  legacy `sample-3` workspace with the sidebar collapsed. The 2s liveness
  was not observed in a live view; the poll is covered by the contract test.
  No screenshot of the v2 surfaces is claimed.

## Deviation Register

- deviation: the live surface matrix (sidebar capsule click, Decision tab,
  dark/zh/390/1280, keyboard-only) was not run. Basis: `probes/cdp/page-probe.mjs`
  only navigates and reads; the page landed on the legacy workspace with the
  right sidebar collapsed, and adding a tab-click step is a probe change outside
  this change. Landing place: the keyless contract tests
  (`cockpit-client.test.mjs`) cover registration, inject, one store, the 2s
  poll, no hex, no root scan, and no answer control; the live route and page
  mount are recorded above. Do not claim the screenshots/keyboard check.
