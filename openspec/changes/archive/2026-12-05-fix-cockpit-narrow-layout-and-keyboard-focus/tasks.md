# Tasks

## 1. Narrow layout and keyboard focus fixes

- [x] 1.1 Added failing contract tests in `tests/contracts/cockpit-client.spec.mjs` covering `BUG-577` (`.bsim-doc-actions-bar` wrapping/containment) and `BUG-578` (`AskOptions` persistent `buttonRef`, matching key, and `Escape` handler) (`2/2` observed RED).
- [x] 1.2 Updated `.bsim-doc-actions-bar` responsive CSS in `packages/bizsim-pack/src/client/studio-styles.mjs`, forwarded `onKeyDown` in `packages/bizsim-pack/src/client/dsh-primitives.mjs`, unified `AskOptions` fold button ref + `Escape` collapse in `packages/bizsim-pack/src/client/primitives.mjs`, and rebuilt `packages/bizsim-pack/client/client.js`.
- [x] 1.3 Added `evaluateDocActionsGeometry` + live Chrome 390px split doc-actions check in `probes/e2e/dom-replay.mjs` and `tests/checks/e2e/dom-replay-geometry.test.mjs`, verified via `pnpm test:page` (`docActionsClean: true`, `ok: true`), `cockpit-client.spec.mjs`, and `pnpm test:bilingual`.

## 2. Sighting

- [x] 2.1 Real entry: `CaseDocActions` (`packages/bizsim-pack/src/client/surfaces/doc-actions.mjs` + `packages/bizsim-pack/src/client/studio-styles.mjs`) in Chrome 390px split replay (`probes/e2e/dom-replay.mjs`), and `AskOptions` (`packages/bizsim-pack/src/client/primitives.mjs`).
- [x] 2.2 Falsifier: Reverting `.bsim-doc-actions-bar` wrap/shrink CSS or `AskOptions` `buttonRef`/`Escape` fails both tests via `pnpm backlog:prove-red`.

## Delivery Record

- 外部行为: Document actions in a 390px split header wrap cleanly inside viewport bounds with zero horizontal overflow; toggling `AskOptions` keeps keyboard focus on one persistent control and collapses + refocuses on `Escape`.
- 影响面: `packages/bizsim-pack/src/client/studio-styles.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/src/client/primitives.mjs`, `packages/bizsim-pack/src/client/dsh-primitives.mjs`, `packages/bizsim-pack/client/client.js`, `probes/e2e/dom-replay.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `tests/checks/e2e/dom-replay-geometry.test.mjs`, `checks/test/suite-census.json`, `_backlog/bugs/BUG-577-narrow-doc-actions-offscreen.md`, `_backlog/bugs/BUG-578-ask-fold-focus-loss-and-escape.md`
- 验收面: L2
- 证据等级: deterministic test
- 失败类: CSS horizontal viewport clipping / React key-swap focus drop
- 选层理由: `tests/contracts/cockpit-client.spec.mjs` checks CSS properties and React hook/ref/Escape wiring deterministically in Node, while `probes/e2e/dom-replay.mjs` (`pnpm test:page`) mounts the real built bundle at `390x820` inside headless Chromium to verify actual bounding boxes.
- 台阶: 4
- 实际跑了什么: `pnpm build:client`, `pnpm test:census`, `node --import ./checks/test/preload.mjs --test tests/contracts/cockpit-client.spec.mjs tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-documents.spec.mjs tests/checks/e2e/dom-replay-geometry.test.mjs`, `pnpm test:page` (`ok: true`, `docActionsClean: true`), `pnpm test:bilingual` (`138/138` pass)
- 证据坐标: `tests/contracts/cockpit-client.spec.mjs:3778-3862`, `probes/e2e/dom-replay.mjs:587-615`, `tests/checks/e2e/dom-replay-geometry.test.mjs:65-87`
- 先红检查: `node --import ./checks/test/preload.mjs --test --test-name-pattern="390px split document actions stay inside the viewport|ask fold keeps focus on the replacement control and closes on Escape" tests/contracts/cockpit-client.spec.mjs` -> 2 failed prior to implementation; 2 passed after implementation.
- 未执行的检查: full repo settlement (`pnpm test`, `pnpm verify --strict-warnings`, `pnpm export-dist`, `pnpm test:mutants --record-baseline`) runs right after Change 6 archives.

## Deviation Register

- none: implementation and verification match the planned `seam: ui` cluster cleanly.
