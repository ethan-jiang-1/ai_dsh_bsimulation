# Design: fix-directory-picker-timeout-classification

## Context

- Checked rejected: `openspec/rejected/cockpit.md` (`R-037`..`R-046` — none violated; keeps `uiWorkspace` optional via `ctx.get` per `R-041`, keeps all UI strings in `dictionaries-{zh,en}*.mjs` with key parity per `R-042`, builds `client/client.js` via `rolldown` per `R-043`, and keeps browser-free deterministic contract suites in `pnpm test` per `R-046`).

## Goals / Non-Goals

- **Goal**: Let default directory picking (`importFolderForSession` and `Cases` `pickProject`) wait as long as the human keeps the native OS modal dialog open (`timeoutMs = 0`, matching DSH's `NativeDirectoryFlow` and `DirectoryPickerController.pick`), while preserving `picking` busy-state + concurrent-click protection and clean retry/recovery when an explicit `pickTimeoutMs` is provided or when the picker rejects with `no-picker` / error.
- **Goal**: Graduate the duplicated timeout budget and error classification out of both callers into one shared owner (`async-guard.mjs`: `resolvePickerTimeoutMs`, `classifyPickerError`), keeping `helpers.mjs` under the 400-line client module budget.
- **Non-Goal**: Modifying `vendor/dsh/`, removing `createLatestAction` generation suppression on explicit timeouts/resets, or adding new backend routes.

## Decisions

1. **Single owner in `async-guard.mjs` (`resolvePickerTimeoutMs` & `classifyPickerError`)**:
   - `resolvePickerTimeoutMs(explicitMs)` returns `explicitMs` when it is a finite positive number and `0` otherwise (so `createLatestAction.run` arms no timer by default).
   - `classifyPickerError(error)` returns `'no-picker'` when `error?.code === 'no-picker'`, `'timeout'` when `error?.code === 'timeout'`, and `'error'` otherwise.
2. **Caller behavior in `intake-actions.mjs` & `cases.mjs`**:
   - `importFolderForSession`: maps `'no-picker'` -> `{ code: 'no-picker', error: tr(t, 'intake.err.noPicker') }`, `'timeout'` -> `{ code: 'picker-timeout', error: tr(t, 'intake.err.pickerTimeout') }`, `'error'` -> `{ code: 'network', error: err.message }`. `intakeErrorKey('picker-timeout')` returns `'intake.err.pickerTimeout'`.
   - `Cases`: maps `'no-picker'` -> `tr(t, 'cases.pickUnavailable')`, `'timeout'` -> `tr(t, 'cases.pickTimeout')`, `'error'` -> `error.message`.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake` (`importFolderForSession`) | n/a | n/a | n/a | n/a | `picking` stays disabled/waiting >30s by default; explicit timeout shows `intake.err.pickerTimeout`; `no-picker` shows `intake.err.noPicker`; import inserts `manifestRel` |
| `Cases` empty state (`pickProject`) | n/a (empty list) | n/a | n/a | n/a | `cases.picking` stays disabled/waiting >30s by default; explicit timeout shows `cases.pickTimeout`; `no-picker` shows `cases.pickUnavailable` |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-directory-picker-native` (`NativeDirectoryFlow`) | `vendor/dsh/packages/client/ui-directory-picker-native/src/client/flow.ts` (`pick()`) | No client timeout on native OS picker; waits for human pick or `null` cancel |
| `@deepseek-ai/dsh-api-workspace-controller` (`DirectoryPickerController`) | `vendor/dsh/packages/api/workspace-controller/src/directory-picker.ts` (`@Remote('pick')`) | Rejects immediately with `directory-picker/unavailable` when host serves `"browse"`; aborts only on caller signal |
| `@deepseek-ai/dsh-client-ui-workspace` (`UiWorkspaceService`) | `vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts` (`pickDirectory()`) | Wraps `this.directoryPicker.pick()` with no client timeout |

- [x] Failure & degraded error paths (`no-picker`, explicit `timeout`, generic rejection) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (`createLatestAction` + `picking` busy state + retry recovery)
- [ ] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (no layout/CSS changes; cue banner structure unchanged)
- [ ] Keyboard Enter / Escape focus retention verified (no modal/focus handler changes)

## Alternatives

- Raising the default timeout from `10000` to e.g. `60000`: rejected because any finite wall-clock timer on a human OS modal dialog still fails whenever the user takes longer (e.g. searching folders or stepping away) and still drops the post-timeout selection as stale.
- Promote to openspec/rejected/: no (local timeout default & error classification bugfix within existing cockpit/ui contract)

## Risks / Trade-offs

- If an environment's native picker hangs indefinitely without rejecting, the user stays in `picking` until the dialog closes or the session/plugin resets (`resetIntakeState` / `Cases` unmount cancels `createLatestAction`). This matches DSH's own `NativeDirectoryFlow` behavior and eliminates false "unsupported environment" errors on normal human selections.

## Migration Plan

none
