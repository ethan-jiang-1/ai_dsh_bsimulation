# Design: fix-intake-settings-watcher-and-cases-sync

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-550` | Typing non-empty custom pace or pressing `Enter` without blur | `SettingsEntry` claims Custom before save; `Enter` does not submit | `tests/contracts/cockpit-settings-client.spec.mjs` |
| `BUG-553` | Desktop `__DSH_DIRECTORY_PICKER__` present or `browse` mode returns `directory-picker/unavailable` | Picker bypasses desktop bridge or shows raw RPC error as `'network'` | `tests/contracts/cockpit-intake-concierge.spec.mjs` |
| `BUG-555` | File writes inside `<cwd>/runs/case-<slug>/**` under DSH `depth: 0` watcher | Root `cwd` watcher receives zero `change` events on run artifacts | `tests/contracts/cockpit-client.spec.mjs` |
| `BUG-558` | Custom input rendered with `DshInput` (`PRIMITIVES.Input`) inside `.bsim-field` | Inner `<input>` gets double border/padding and overflows `32px` wrapper | `tests/contracts/cockpit-settings-client.spec.mjs` |
| `BUG-561` | Clicking Import folder while `uiWorkspace.pickDirectory()` is pending or stalled | No `picking` state or disabled lock; duplicate calls stack and hang indefinitely | `tests/contracts/cockpit-intake-concierge.spec.mjs` |
| `BUG-568` | `legacy` or `not_ready` case still contains parsed `brief.call.recommendation` | Cases row and ambient chips badge `"Go"`/`"No go"` directly contradicting `"Not ready"`/`"Legacy"` | `tests/contracts/cockpit-surface.spec.mjs` |
| `BUG-571` | `POST /bizsim/run-settings` returns HTTP 500 or `GET` fails | Radio remains checked optimistically with no rollback or retry control | `tests/contracts/cockpit-settings-client.spec.mjs` |
| `BUG-573` | `useCases` loads and refreshes `Cases` across sessions | Drops `recommendation` from `passiveBySession` and never updates `noCase`/seeded slots | `tests/contracts/cockpit-surface.spec.mjs` |

## Context

- Checked rejected: `openspec/rejected/cockpit.md` (`R-037`..`R-046`). Compliant: read-only projections, native `PRIMITIVES.Input` preserved, `rolldown` single bundle `client.js`, no browser-run tests in `pnpm test` (`R-046`).

## Goals / Non-Goals

- **Goal**: Keep settings labels and radio state aligned with disk truth (`persisted`) + retryable failures, preserve native `PRIMITIVES.Input` geometry, route directory pickers safely through Desktop bridge / `no-picker` / busy timeout locks, gate `recommendation` to `ready`/`ready_with_gaps`, keep `passiveBySession` fresh with recommendation, and point `workspaceFiles.changes` at real `runPath` artifact levels.
- **Non-Goal**: Modifying `vendor/dsh/` (`fs-local` `depth: 0` or `directory-picker`), adding custom recursive polling, or exposing uncontained directory scans (`R-045`).

## Decisions

1. **Settings truth, `Enter` submit, rollback & single-border `DshInput` (`packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/shell.mjs`)**:
   - In `settingsEntryLabel`, read `view.persisted !== undefined ? view.persisted : view.settings`, preserving existing unit-mock callers without `persisted` while blocking uncommitted drafts on live views.
   - Add `onKeyDown` `Enter` handling in `SettingsGroup` for non-empty custom text.
   - Omit `className: 'bsim-input'` on `SettingsGroup`'s `DshInput` (`DshInput` adds `bsim-input` itself in fallback mode) and narrow `.bsim-field input` in `packages/bizsim-pack/src/client/shell.mjs` to `.bsim-field input.bsim-input`.
   - Roll back `current.settings = current.persisted` and capture `current.failedDraft = next` on `saveSettings` failure in `packages/bizsim-pack/src/client/settings.mjs`; show `.bsim-state--error` and `settings.retry` button on `saveError` and `error` in `packages/bizsim-pack/src/client/surfaces/settings.mjs` (keys in `packages/bizsim-pack/src/client/dictionaries-zh-intake.mjs` and `packages/bizsim-pack/src/client/dictionaries-en-intake.mjs`).
2. **Unified Desktop/browse picker & `picking` guard (`packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/surfaces/intake-actions.mjs`, `packages/bizsim-pack/src/client/surfaces/actions.mjs`, `packages/bizsim-pack/src/client/surfaces/quickstart.mjs`)**:
   - Share `pickDirectoryFromHost(ctx)` in `packages/bizsim-pack/src/client/helpers.mjs`: prefer `globalThis.__DSH_DIRECTORY_PICKER__.pick()`, classify `directory-picker/unavailable` / `serves "browse"` errors with `.code = 'no-picker'`, and reuse across both `importFolderForSession` and `chooseProject`.
   - Set `picking` busy state immediately in `importFolderForSession`, guard against concurrent clicks, apply generation-checked timeout recovery (`pickTimeoutMs`, default `10000`) to `no-picker` error, reset idle on cancel, and reflect `picking` / `importing` busy disable + copy in `ImportFolderEntry` and `QuickstartDock`.
3. **Readiness-gated `recommendation` & `passiveBySession` refresh (`packages/bizsim-pack/src/cockpit/cases.mjs`, `packages/bizsim-pack/src/client/surfaces/ambient.mjs`, `packages/bizsim-pack/src/client/store.mjs`)**:
   - Export/apply `ready`/`ready_with_gaps` gate before emitting `recommendation` in `briefMetaOf` (`packages/bizsim-pack/src/cockpit/cases.mjs`) and `callSummaryTag` (`packages/bizsim-pack/src/client/surfaces/ambient.mjs`).
   - Track `passiveSeeded` map in `packages/bizsim-pack/src/client/store.mjs` so `useCases` updates `noCase` and previously seeded slots with readiness + gated `brief.call.recommendation` while never overwriting full `/bizsim/projection` data.
4. **Depth-0 `runPath` artifact watching (`packages/bizsim-pack/src/client/enhancements.mjs`, `packages/bizsim-pack/src/client/store.mjs`)**:
   - Re-evaluate `watchWorkspaceFiles` targets when projection data delivers `run.path`: watch `<runPath>` and key artifact subdirs (`assessment`, `basis`, `scenarios`, `deliverables`, `panel`) so `fs-local` `depth: 0` delivers live `change` frames on case writes; fall back to `dir` while `run.path` is not yet loaded so pre-case listeners still bind cleanly.

## Alternatives

- Polling `setInterval` faster than `2s`: rejected (wastes host requests instead of fixing `depth: 0` watch targets).
- Rendering custom non-native directory modal in BizSim: rejected (DSH owns workspace dialogs; classifying `browse`/unavailable as `'no-picker'` gives clear localized drag-drop guidance without raw RPC leaks).
- Promote to openspec/rejected/: no (all fixes enforce existing cockpit/ui and cockpit/projection contracts)

## Risks / Trade-offs

- Switching watchers from `dir` to `runPath` subdirs creates up to 6 lightweight watches per active case session and tears them down via the stream disposer on unsubscribe.
- `pickTimeoutMs` defaults to `10000` in browser sessions and is injectable via `opts.pickTimeoutMs` for sub-50ms deterministic contract tests.

## Migration Plan

none
