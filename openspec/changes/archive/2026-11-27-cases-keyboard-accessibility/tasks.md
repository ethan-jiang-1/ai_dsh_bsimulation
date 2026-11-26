# Tasks

## 1. Make Cases cards keyboard-accessible and dismiss preview reliably on Escape

- [x] 1.1 Write red test `Cases card supports keyboard activation and Escape dismisses preview without internal focus` in `tests/contracts/cockpit-cases-client.spec.mjs`
- [x] 1.2 Add `tabIndex`, `role`, `aria-pressed`, guarded `onKeyDown` to `CaseCard` and document `Escape` listener to `Cases` in `surfaces/cases.mjs`, add `.bsim-case:focus-visible` in `shell.mjs`, and rebuild `client.js`
- [x] 1.3 Update `checks/test/suite-census.json` (`pnpm test:census`) and add `docs/spec-trace.md` row on archive closeout

## 2. Sighting

- [x] 2.1 Real entry: `Tab` focuses `.bsim-case` cards cleanly with focus ring, `Enter`/`Space` selects preview, and `Escape` dismisses `CaseDetailPane` even when focus is on `document.body`
- [x] 2.2 Falsifier: revert via `pnpm backlog:prove-red BUG-288-cases-keyboard-accessibility-and-escape-broken` and verify RED then GREEN

## Delivery Record

- 外部行为: `CaseCard` 支持 `Tab` 聚焦（`:focus-visible` 焦点环）、`role="button"`、`aria-pressed` 与 `Enter`/`Space` 激活（不误触内部按钮），`Cases` 选中状态下无论焦点位于何处按 `Escape` 均可靠收起预览画布。
- 影响面: `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/shell.mjs`, `packages/bizsim-pack/src/client/client.js`, `checks/test/suite-census.json`, `tests/contracts/cockpit-cases-client.spec.mjs`
- 验收面: L0
- 证据等级: deterministic test
- 实际跑了什么: `pnpm build:client && pnpm test:census && pnpm typecheck && node --test tests/contracts/cockpit-cases-client.spec.mjs tests/contracts/cockpit-surface.spec.mjs tests/contracts/cockpit-client.spec.mjs tests/contracts/client-modules.spec.mjs tests/lib/cockpit/cases-current-run.spec.mjs tests/lib/cockpit/reachability.spec.mjs`
- 证据坐标: `tests/contracts/cockpit-cases-client.spec.mjs` (`Cases card supports keyboard activation and Escape dismisses preview without internal focus`)
- 先红检查: RED observed (missing `.bsim-case:focus-visible`, `tabIndex`, and document `Escape` listener), re-verified via `pnpm backlog:prove-red BUG-288-cases-keyboard-accessibility-and-escape-broken`
- 未执行的检查: none (L0 Cases keyboard accessibility contract scope)

## Deviation Register

- none: keeps `<div role="button">` around the inner Open button instead of invalid nested `<button>` tags.
