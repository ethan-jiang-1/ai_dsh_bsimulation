# Design

## Context

DSH's `WorkspaceController` (`vendor/dsh/packages/api/workspace-controller/src/default-workspace.ts`) hardcodes `DEFAULT_WORKSPACE_DIRECTORY = 'default-workspace'` under `<Documents>/deepseek-harness/default-workspace`. However, `WorkspaceRegistry.initializeDefault()` (`vendor/dsh/packages/workspace/workspace/src/index.ts`) only creates that directory when both the workspace registry and session history are completely empty, and DSH's Web client (`navigation.ts`) selects an existing workspace from `workspaceRegistry` before ever calling `initializeDefault()`.

Meanwhile, BizSim's `/bizsim/run-settings` route treats `<Documents>/deepseek-harness/default-workspace` as DSH's generic non-BizSim workspace (`code: 'dsh-default-workspace'`), disabling `runs/_run-settings.json` persistence and interface `locale` handoff. In addition, `tools/dev/gui.sh` previously defaulted `BSIM_WORKSPACE` to the repository root rather than an isolated `default-bsim-workspace`.

## Goals / Non-Goals

- Goals:
  - Isolate fresh BizSim homes onto `default-bsim-workspace` (`<Documents>/deepseek-harness/default-bsim-workspace`, or the explicitly configured `BSIM_WORKSPACE` / `setup.json` workspace) via public `ctx.workspaceRegistry` with zero edits to `vendor/dsh/`.
  - Allow full `/bizsim/run-settings` persistence and `locale` handoff inside `default-bsim-workspace` while keeping `dsh-default-workspace` neutral refusal on generic `default-workspace`.
  - Provide a bilingual one-click switch to `default-bsim-workspace` in Cockpit `SettingsTab` (when on `dsh-default-workspace`) and `Cases` empty state, backed by idempotent `POST /bizsim/workspace/default`.
  - Align `tools/dev/gui.sh` default workspace to gitignored `runtime/default-bsim-workspace` so dev sessions never pollute the git repository root or host `~/Documents`.
  - Provide a clean opt-out (`BSIM_AUTO_DEFAULT_WORKSPACE=0`) for hermetic smokes (`checks/release/profile-smoke.mjs`), mirroring D144 (`BSIM_INHERIT_CREDENTIALS=0`).
- Non-Goals:
  - Editing `vendor/dsh/` (a separate upstream host-gap card `_backlog/issues/2026-11-28-dsh-profile-default-workspace-name.md` tracks profile-level `WorkspaceController` configuration).
  - Deleting, renaming, or auto-migrating existing `default-workspace` registrations or historical cases (users retain visibility in `Cases` and migrate via `bsim adopt`).
  - Changing `bsim setup` or `bsim start` CLI defaults when `--workspace` is omitted.

## Decisions

1. **Single path owner with zero raw `node:fs` in `src/host/default-workspace.mjs`**:
   - Define `DEFAULT_BSIM_WORKSPACE_DIR = 'default-bsim-workspace'` and `defaultBsimWorkspacePath({ env, platform, homedir, documentsDir })` resolving `<Documents>/deepseek-harness/default-bsim-workspace` (honoring `BSIM_DOCUMENTS_DIR` override for deterministic testing, then `XDG_DOCUMENTS_DIR` on Linux when absolute, else `path.join(homedir, 'Documents')`).
   - Delegate directory validation and creation exclusively to `assertWorkspace(target, { packRoot, home, create: true })` in `src/lib/workspace.mjs`, keeping zero raw `node:fs` calls outside the approved I/O kernels (CHARTER §12).
2. **Fresh-home bootstrap via public `ctx.workspaceRegistry` + `sessions`**:
   - Wire `installDefaultWorkspaceBootstrap(ctx, config)` in `packages/bizsim-pack/src/index.js` using `ctx.inject(['workspaceRegistry', 'sessions'], ...)` (same deferred-fiber pattern as `installCredentialInheritance`).
   - Only run when `BSIM_AUTO_DEFAULT_WORKSPACE` is not off (`0|false|no|off`), the workspace registry is empty (`list().length === 0`), no archived/live/stored sessions exist (`archivedSessionIds`, `sessions.list()`, `sessionPersistence.list()`).
   - Target precedence: valid existing `BSIM_WORKSPACE` -> valid existing `setup.json#workspace.path` -> created `defaultBsimWorkspacePath(...)`.
   - Use `workspaceRegistry.initializeDefault(async () => target)` when exposed (atomically guards against races and records `defaultWorkspaceId` so deleting it never resurrects `default-workspace`), falling back to `workspaceRegistry.create(target)` on minimal hosts/mocks. All errors log a warning and never break boot.
3. **Bounded `POST /bizsim/workspace/default` route + Cockpit one-click switch**:
   - Register `POST /bizsim/workspace/default` in `registerCockpitRoutes(ctx)`. It refuses non-POST with 405, validates/creates `defaultBsimWorkspacePath(...)` through `assertWorkspace`, checks `workspaceRegistry.resolveByPath(dir)` before calling `workspaceRegistry.create(dir)`, and returns `200 { workspaceId, path, title, created }` (or `503` when `workspaceRegistry` is unavailable, `400` on invalid boundary).
   - Add `useDefaultBsimWorkspace(ctx)` in `packages/bizsim-pack/src/client/surfaces/actions.mjs`: posts `POST /bizsim/workspace/default` and activates the workspace via `uiWorkspace.openWorkspace(workspaceId, undefined, { agentPreset: 'lead' })` (with `sessions.create` + `uiWorkspace.openSession` fallback).
   - Render the bilingual button in `SettingsTab` whenever `view.unavailable === 'dsh-default-workspace'` (preserving the existing `settings.noWorkspace` line so existing copy contracts stay satisfied) and in `Cases` empty state alongside `Choose project folder`.
4. **Dev GUI isolation**:
   - Update `tools/dev/gui.sh` default `workspace` to `$ROOT/runtime/default-bsim-workspace` (created automatically when default is used; explicit `--workspace` still requires an existing directory).

## Alternatives

- **Modify `vendor/dsh` `DEFAULT_WORKSPACE_DIRECTORY`**: Rejected — directly violates CHARTER §1 (`vendor/dsh` is strictly read-only); tracked instead in `_backlog/issues/2026-11-28-dsh-profile-default-workspace-name.md`.
- **Override `workspace-controller.documentsDirectory` in `cordis.patch.yml`**: Rejected — `defaultWorkspaceDirectory()` still appends `/deepseek-harness/default-workspace`, and overriding a host row in the bundle patch violates polite-guest rule D65.
- **Allow `/bizsim/run-settings` writes inside DSH's generic `default-workspace`**: Rejected — leaves BizSim runs exposed to unrelated historical files in `default-workspace` (the exact contamination bug observed in `case-overseas-expansion`) and contradicts the existing `cockpit` spec requirement keeping `default-workspace` neutral.
- **Auto-register `default-bsim-workspace` on every existing home at boot**: Rejected — silently mutating an existing user's workspace sidebar breaks polite-guest expectations; offering a one-click button in Cockpit respects user agency.

## Risks / Trade-offs

- **Risk: Hermetic smokes or tests creating a folder under real `~/Documents`**: Mitigated by setting `BSIM_AUTO_DEFAULT_WORKSPACE=0` in `checks/release/profile-smoke.mjs` and supporting `BSIM_DOCUMENTS_DIR` override in all unit/contract tests.
- **Risk: Windows/Linux non-default Documents folder locations**: Mitigated by honoring `BSIM_DOCUMENTS_DIR` and `XDG_DOCUMENTS_DIR` while keeping `~/Documents` as the zero-subprocess portable fallback, and always allowing explicit `BSIM_WORKSPACE` or `Choose project folder`.
- **Risk: Concurrent `Cases` / `SettingsTab` clicks on the one-click button**: Mitigated by disabling the button while in-flight and idempotently reusing `resolveByPath` on the host route.

## Migration Plan

- Fresh homes automatically register and open `default-bsim-workspace` on first start.
- Existing homes retain their registered `default-workspace` and historical cases intact; users click "Use default-bsim-workspace" in Cockpit `Settings` or `Cases` to switch, and optionally run `bsim adopt <old-case> --workspace <default-bsim-workspace>` to import any historical case.
- Rollback: removing the bootstrap hook and route cleanly reverts to DSH's default behavior without touching any user files on disk.
