# Design

## Context

When DSH starts in an isolated or fresh `$DSH_HOME` whose active session points at `$DSH_HOME/workspaces/default`, `SettingsEntry` mounts and fetches `GET /bizsim/run-settings?workspace=.../workspaces/default`. The route calls `assertWorkspace`, which refuses any path inside `$DSH_HOME` with HTTP `400`. The client turns that `400` into `view.error`, causing `SettingsEntry` to display `设置 · 未读取` (`Settings · Unavailable`) before any project is chosen or any file fails.

## Goals / Non-Goals

- **Goal:** Classify `$DSH_HOME/workspaces/...` on `GET /bizsim/run-settings` as `{ settings: null, code: 'dsh-default-workspace' }` (`200`), and render neutral `Settings` / `设置` + `noWorkspace` prompt in the client without writing any file.
- **Non-Goal:** Allowing `POST /bizsim/run-settings` or creating `runs/` inside `$DSH_HOME`.

## Decisions

1. Route (`packages/bizsim-pack/src/cockpit/routes.mjs`): Add `isDshDefaultWorkspace(raw)` checking `insidePath(homeRoot, target) && insidePath(path.join(homeRoot, 'workspaces'), target)` across `BSIM_HOME`/`DSH_HOME` and `dshHomeRoots()`. Only the `GET` branch returns `200 { settings: null, code: 'dsh-default-workspace' }`; `POST` still runs `workspaceOfRequest` (`400`), and other `$DSH_HOME` subtrees (`profiles/`, `sessions/`, `bizsim/`, `workspace-documents/`) still return `400`.
2. Client (`settings.mjs` & `surfaces/settings.mjs`): Track `unavailable` separately from `error`. When `GET` returns `{ settings: null, code: 'dsh-default-workspace' }`, set `unavailable = data.code`, `error = null`, `settings = null`. `SettingsEntry` naturally falls back to base `settings.entry` (`设置` / `Settings`), suppresses quick-pace `POST`s while `unavailable` is set, and `SettingsTab` shows `settings.noWorkspace`.

## Alternatives

- Whitelist `$DSH_HOME/workspaces/*` inside `assertWorkspace`: rejected because `assertWorkspace` is the write boundary for `init`, `setup`, and `POST /bizsim/run-settings`, and runs must never be created inside `$DSH_HOME`.

## Risks / Trade-offs

- None; external workspaces and corrupt `_run-settings.json` (`500 settings-unreadable`) are untouched.

## Migration Plan

- None.
