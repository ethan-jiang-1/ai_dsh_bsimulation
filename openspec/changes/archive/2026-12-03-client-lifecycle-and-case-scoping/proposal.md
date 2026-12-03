# Proposal: client-lifecycle-and-case-scoping

## Why

Five client-side async lifecycle, dispose-cleanup, and case-scoping defects (`BUG-407`, `BUG-408`, `BUG-409`, `BUG-410`, `BUG-412`, Family F9a) violate the existing `cockpit/ui` lifecycle and case-scoping invariants: unbound `Brief` sessions repoll `POST /bizsim/cases` every 2s, `subscribeSettings` wakes unsubscribed/reset listeners, `triggerAutoOpenWhenMounted` leaks `sidebarRight.mounted` subscriptions across `resetStore()`, `useCases` and `readHostDefaultPreset` repopulate caches after reset, and `CaseDocActions` copies another case's cached brief on `/bizsim/final` miss.

## 可观察断言

- 入口: `Brief`, `subscribeSettings`, `openCase` + `resetStore`, `useCases`, `QuickstartDock` + `resetQuickstartState`, `CaseDocActions`
- 看到:
  - An unbound session with `Brief` open receiving repeated 2s `200 { code: 'no-run', run: null }` projection polls calls `POST /bizsim/cases` at most once per `(sessionId, cwd)` transition to `no-case`, while refused `POST /bizsim/session/enter` binds still clear `bindRef` and retry on a bounded timer.
  - Unsubscribing or calling `resetSettings()` before `loadSettings()` settles suppresses late listener notifications so a slow `/ws/A` response never overwrites `/ws/B` or fires post-reset callbacks.
  - `resetStore()` unsubscribes any pending `sidebarRight.mounted` auto-open listener and cancels its retry timer so `sidebarRight.openTab` is never called after dispose.
  - In-flight `useCases` and `readHostDefaultPreset` promises settling after `resetStore()` / `resetQuickstartState()` are dropped without writing `passiveBySession` or `resolvedHostDefaultPreset`.
  - When `/bizsim/final?run=<case-B>` fails or is empty, `CaseDocActions` only falls back to a cached projection whose normalized `run.path` (or non-session store key) equals `case-B`'s `runRoot`; otherwise it leaves the clipboard untouched and renders `docActions.emptyFinal`.
- 反例: Active settings subscriptions, normal mounted auto-open transitions, normal `useCases`/`QuickstartDock` loads, and same-case `CaseDocActions` fallback continue to work unchanged.

## What Changes

- `packages/bizsim-pack/src/client/surfaces/brief.mjs`: remove `view.failure` and `view.data` from the auto-bind `useEffect` dependency list and retry refused `POST /bizsim/session/enter` binds via a bounded, cleaned-up `bindRetry` timer (`BUG-407`).
- `packages/bizsim-pack/src/client/settings.mjs`: guard `subscribeSettings` `.then` callback with `active`, `settingsGeneration`, and listener membership; snapshot listeners in `notifySettings`; guard `scheduleReadRetry`, `scheduleLocaleRetry`, and `syncSettingsLocale` callbacks against `settingsGeneration` (`BUG-408`).
- `packages/bizsim-pack/src/client/surfaces/actions.mjs`: register pending `triggerAutoOpenWhenMounted` cleanups in `activeAutoOpenCleanups` (drained in `onStoreReset`) and replace prior watchers per `sidebarRight` (`BUG-409`).
- `packages/bizsim-pack/src/client/store.mjs` & `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`: wire `useCases` through `async-guard.mjs` (`storeGeneration`) and add `quickstartGeneration` bumped in `resetQuickstartState()` to drop post-reset `readHostDefaultPreset` responses (`BUG-410`).
- `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`: scope `cachedBriefText(runRoot)` strictly by normalized `runRoot`, suppress clipboard writes on miss (showing `docActions.emptyFinal`), and key copy status by `runRoot` (`BUG-412`).
- `packages/bizsim-pack/client/client.js`: rebuilt via `pnpm build:client`.
- 明确不做：No spec delta, no edits to `vendor/dsh/`, and no C7b UI state routing / bilingual / HTTP-500 copy changes (`BUG-352`, `BUG-372`, `BUG-411`, `BUG-413`, `BUG-414` handled in C7b).

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`, `packages/bizsim-pack/client/client.js`
- Tests: `tests/contracts/cockpit-async-interleaving.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-first-screen.spec.mjs`, `checks/test/suite-census.json`
- Compatibility: Preserves client module 400-line budget, `{ apply, inject }` exports, refused-bind retryability, deferred `sidebarRight.mounted` auto-open, and same-case `CaseDocActions` cached fallback.
- Acceptance: 5/5 new regressions RED before fix and GREEN after; 165/165 client contract tests PASS; 5/5 `pnpm backlog:prove-red` PASS; `pnpm verify:fast` PASS; independent review PASS.

## Decomposition

- source_issue: `BUG-407-brief-unbound-session-polls-cases-every-2s`
- change_count: 1
- this_change: none
- carried_issues: `BUG-408-settings-subscribe-notifies-after-unsubscribe-and-reset`, `BUG-409-actions-autoopen-leaks-mounted-subscription-across-dispose`, `BUG-410-client-async-caches-repopulate-after-dispose`, `BUG-412-doc-actions-copy-final-leaks-other-case-brief`
- why_this_many: All 5 cards belong to Family F9a (client async lifecycle, dispose/reset generation isolation, and case-scoped cache fallback) and share the compiled `packages/bizsim-pack/client/client.js` bundle.
- not_split_because: Grouping the 5 F9a lifecycle/scoping fixes avoids 5 separate bundle rebuilds while keeping UI routing/copy bugs cleanly separated in C7b.
- landing_order: 1/2

## Change Focus

- primary owner: `packages/bizsim-pack/src/client/surfaces/brief.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/store.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`, `packages/bizsim-pack/src/client/surfaces/doc-actions.mjs`
- seam: ui
- bounded question: Ensure every client async continuation, subscription, retry timer, and cached brief fallback respects component unmount, plugin dispose/reset generations, and `runRoot` boundaries.
- adjacent contracts: `cockpit/ui::Unified right-sidebar tab is read-only, discoverable, and session-local`, `cockpit/ui::Blank Lead Quickstart dock and case document actions stay scoped and draft-only`
- evidence seam: `tests/contracts/cockpit-async-interleaving.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/cockpit-first-screen.spec.mjs`
- not in scope: C7b UI state routing, `hitl.*` dictionary completeness, and HTTP 500 error-message localization (`BUG-352`, `BUG-372`, `BUG-411`, `BUG-413`, `BUG-414`).
- triggered policies: `openspec/methods/bug-fix.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/client/async-guard.mjs`
- discovery entry: `tests/contracts/cockpit-async-interleaving.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`
- earliest capture layer: `tests/contracts/cockpit-async-interleaving.spec.mjs`, `tests/contracts/cockpit-expert-onboarding.spec.mjs`, `tests/contracts/client-modules.spec.mjs`
