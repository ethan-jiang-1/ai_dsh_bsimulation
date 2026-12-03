# Design: client-lifecycle-and-case-scoping

## Context

`packages/bizsim-pack/src/client/async-guard.mjs` defines a single generation/sequence guard for client async surfaces, and `resetStore()`/`resetSettings()` clear module caches on Cordis plugin dispose. Five client paths bypassed those invariants:
1. `Brief` depended on `view.failure` and `view.data` (new object refs every 2s poll), re-firing `POST /bizsim/cases` every 2s for unbound sessions (`BUG-407`).
2. `settings.mjs::subscribeSettings` called `listener` unconditionally in `loadSettings().then(...)` after unsubscribe or `resetSettings()` (`BUG-408`).
3. `actions.mjs::triggerAutoOpenWhenMounted` left its `sidebarRight.mounted` subscription and retry timer unhooked from `onStoreReset` (`BUG-409`).
4. `store.mjs::useCases` and `quickstart.mjs::readHostDefaultPreset` wrote post-reset responses back into `passiveBySession` and `resolvedHostDefaultPreset` (`BUG-410`).
5. `doc-actions.mjs::cachedBriefText` scanned `store` without matching `runRoot`, copying another case's brief to clipboard and reporting `Copied` (`BUG-412`).

## Goals / Non-Goals

- **Goals:**
  - Eliminate 2s `POST /bizsim/cases` poll amplification in `Brief` while preserving retryability for refused `POST /bizsim/session/enter` binds.
  - Enforce active-subscription and generation checks across `subscribeSettings`, `useCases`, `readHostDefaultPreset`, and `settings` retry/locale continuations.
  - Clean up pending `sidebarRight.mounted` auto-open subscriptions and timers on `resetStore()` and on same-sidebar replacement.
  - Strictly scope `CaseDocActions` cached brief fallback to normalized `runRoot` and suppress clipboard writes on miss.
- **Non-Goals:**
  - Changing C7b UI state routing, dictionary completeness, or HTTP error copy (`BUG-352`, `BUG-372`, `BUG-411`, `BUG-413`, `BUG-414`).

## Decisions

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-407` | Unbound session receiving 2s `no-run` projection polls | `POST /bizsim/cases` fires on every 2s poll | `tests/contracts/cockpit-async-interleaving.spec.mjs :: Brief unbound session does not repoll POST /bizsim/cases on repeated 2s projection polls` |
| `BUG-408` | Unsubscribe or `resetSettings()` before `loadSettings()` settles | Late `/ws/A` overwrites `/ws/B` or fires post-reset callback | `tests/contracts/cockpit-async-interleaving.spec.mjs :: subscribeSettings suppresses late loadSettings callbacks after unsubscribe or resetSettings` |
| `BUG-409` | `resetStore()` while `triggerAutoOpenWhenMounted` awaits `mounted` | Residual subscription calls `openTab` after dispose | `tests/contracts/cockpit-async-interleaving.spec.mjs :: openCase pending sidebarRight.mounted auto-open cleans up on resetStore and does not leak across dispose` |
| `BUG-410` | `resetStore()` / `resetQuickstartState()` with in-flight `useCases` / `agentPresets.list` | Stale responses repopulate `passiveBySession` / `resolvedHostDefaultPreset` | `tests/contracts/cockpit-async-interleaving.spec.mjs :: useCases and QuickstartDock readHostDefaultPreset drop in-flight responses settled after reset` |
| `BUG-412` | `/bizsim/final` 404/empty for `case-B` while `case-A` is cached | Copies `case-A`'s brief to clipboard and reports `Copied` | `tests/contracts/cockpit-expert-onboarding.spec.mjs :: CaseDocActions cachedBriefText scopes fallback strictly to runRoot and refuses cross-case copy` |

1. **Bounded bind retry in `Brief`**: Only a refused/failed `POST /bizsim/session/enter` schedules a `POLL_MS` retry timer via `bindRetry` state (cancelled on unmount/change); an unbound session with no matching case does not repoll `/bizsim/cases`.
2. **Generation-guarded caches & cleanups**: Reuse `async-guard.mjs` (`storeGeneration`, `settingsGeneration`, `quickstartGeneration`) and `onStoreReset` so plugin dispose invalidates every pending async callback and subscription uniformly.
3. **Run-scoped `CaseDocActions`**: Match `normalizeRunKey(p.run.path)` or non-session `key` strictly against `normalizeRunKey(runRoot)`; return `null` on miss so `copyOnePager` skips `dshWriteClipboard` and renders `docActions.emptyFinal`.

## Alternatives

- **Throttling `POST /bizsim/cases` on the host**: Rejected because the bug is client-side over-triggering on every 2s projection poll.
- **Copying `docActions.emptyFinal` text to clipboard**: Rejected because overwriting the clipboard with an error message while showing `Copied` misleads users.

## Risks / Trade-offs

- `tests/contracts/cockpit-first-screen.spec.mjs` updated from pinning the buggy `[..., view.failure, view.data]` dep array to pinning `[props.sessionId, cwd, noCase, bindRetry]` + `scheduleBindRetry()`.
- `actions.mjs` retry timers remain ref'd (cleaned up by `cleanup()` and `onStoreReset`) so existing deferred-adoption backoff tests keep Node's event loop alive until `openTab` succeeds.
