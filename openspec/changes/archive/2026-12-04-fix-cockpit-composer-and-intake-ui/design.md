# Design: fix-cockpit-composer-and-intake-ui

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| `BUG-448` | Fresh install opens DSH `default` preset on `default-workspace` | Hero shows Lead subtitle while `QuickstartDock` hides `default-workspace` banner | `tests/contracts/cockpit-intake-concierge.spec.mjs :: BizSimHeroMark hides Lead subtitle on non-Lead blank hero while QuickstartDock keeps default-workspace recovery banner visible` |
| `BUG-433` | `390px` blank session composer renders `.modes` + `ImportFolderEntry` + `SettingsEntry` | `.tools` overflows `[data-composer-card]` and overlaps permission button | `tests/contracts/cockpit-shell.spec.mjs :: narrow composer toolbar wraps conversation.input.left controls cleanly without horizontal overflow` |
| `BUG-434` | Clicking `.bsim-pace-toggle` near right edge of `390px` viewport | `.bsim-pace-menu` (`left: 0`) clips past right viewport edge | `tests/contracts/cockpit-settings-client.spec.mjs :: SettingsEntry pace menu flips to right-aligned placement when opened near right viewport edge` |
| `BUG-460` | Selecting `custom` pace in `SettingsTab` with empty `pace_text` | `SettingsEntry` displays unsaved `"Custom"` while disk stays `"auto"` | `tests/contracts/cockpit-settings-client.spec.mjs :: settingsEntryLabel falls back to persisted or auto pace while custom draft text is empty` |
| `BUG-470` | `/pace` invoked when `sessions.list` lacks `sid` or cwd is `default-workspace` | `onSelect` throws `noWorkspace` or fires `POST /bizsim/run-settings` on default ws | `tests/contracts/cockpit-settings-client.spec.mjs :: slash /pace command honors session.cwd fallback and rejects dsh-default-workspace before saving` |
| `BUG-471` | `importFolderForSession` invoked with empty/whitespace `workspace` | Opens native `pickDirectory()` dialog before failing 400 | `tests/contracts/cockpit-intake-concierge.spec.mjs :: importFolderForSession rejects empty workspace before invoking pickDirectory` |
| `BUG-472` | `importFolderForSession` finishes when `insertText` returns `false` | Falls back to `setDraft(refLine)`, overwriting user prompt draft | `tests/contracts/cockpit-intake-concierge.spec.mjs :: importFolderForSession preserves composer draft when insertText returns false` |

## Context

`packages/bizsim-pack/src/client/` mounts via Cordis slots into `vendor/dsh`'s Web UI (`vendor/dsh` remains strictly read-only). Conforms to `cockpit/ui` specs (`Blank Lead Quickstart dock...`, `Client uses DSH native primitives...`, `Unified right-sidebar tab...`).

## Goals / Non-Goals

- Goals: Synchronize blank-hero subtitle with active Lead preset; keep `dsh-default-workspace` switch cue visible on fresh install; wrap narrow composer toolbars and flip `.bsim-pace-menu`; prevent unpersisted empty `custom` labels; align `/pace` cwd/guard semantics; block empty workspace folder pickers; never wipe user drafts when `insertText` declines.
- Non-Goals: Changing DSH's `vendor/dsh` `default` preset policy or `cordis.patch.yml`.

## Decisions

1. Publish session Lead state from `QuickstartDock` via `setHeroLeadActive`/`clearHeroLeadActive` (`surfaces/intake-actions.mjs`, reset on store reset) and pass `trackPreset: true` from `registration.mjs` so root-scoped `conversation.hero.brand.mark` hides `hero.subtitle` off-Lead without breaking direct `BizSimHeroMark({ t, size })` tests. In `QuickstartDock`, still render the `dsh-default-workspace` / intake error cue on non-Lead blank sessions without showing Lead intake pills.
2. Add `[data-composer-card] div:has(> [data-slot="conversation.input.left"]) { flex-wrap: wrap; row-gap: 6px; max-width: 100%; }` + `.bsim-entry-split` width bounds in `shell.mjs`, and flip `.bsim-pace-menu` to `.bsim-pace-menu--end { left: auto; right: 0; }` when `containerRef` bounding rect shows `left + menuWidth > innerWidth - 8`. (Uses `React.useEffect` + toggle check so `tests/helpers/client-hooks.mjs` remains compatible without adding `useLayoutEffect`.)
3. Export `persisted` in `settingsSnapshot` (`settings.mjs`) so `settingsEntryLabel` preserves the persisted pace (or `'auto'`) whenever `pace === 'custom'` has empty `pace_text`. Updated the legacy `{ pace: 'custom' }` expectation in `tests/contracts/cockpit-client.spec.mjs:781` to supply `pace_text: '先看现金流'` plus empty-custom verification.
4. Route `/pace` `onSelect` through `(session && session.cwd) || sessionCwdOf(ctx, sid)` and reject `isDshDefaultWorkspacePath(cwd)` before `updateSettings`/`saveSettingsDraft` (`enhancements.mjs`).
5. Guard empty `workspace` before `pickDirectory()` in `importFolderForSession`, and return `false` instead of calling `setDraft` when `insertText` is present and rejects (`surfaces/intake-actions.mjs`). Updated the stale fallback expectation in `tests/contracts/cockpit-intake-concierge.spec.mjs:505-525` to verify no draft overwrite occurs.

## Alternatives

- Setting `defaultPreset: lead` in `cordis.patch.yml`: rejected by repo architecture (host owns default preset; non-Lead blank hero still needs truthful UI).
- Patching `InputBar.module.css` inside `vendor/dsh`: forbidden by iron law (`vendor` gate).

## Risks / Trade-offs

- When `insertText` returns `false` on a stale/locked composer, the imported folder summary still renders cleanly in `QuickstartDock` (`intake.importReady`) so the user can see and retry without losing typed prompt text.

## Migration Plan

`none`
