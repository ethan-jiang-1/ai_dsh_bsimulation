# Design

## Context

In `default-bsim-workspace` (`b57c4f75`), BizSim isolated fresh homes and Cockpit switching onto `<Documents>/deepseek-harness/default-bsim-workspace` via the public `ctx.workspaceRegistry` service without modifying `vendor/dsh/`. However, the leaf name `'default-bsim-workspace'` remained hardcoded in `default-workspace.mjs` and the Cockpit dictionaries.

DSH's Cordis composition applies `bundle patch -> profile patch -> home patch -> --patch`. Because BizSim already owns its own `bizsim-hitl-answerer` row (`name: 'dsh-bizsim-pack'`) in `packages/bizsim-pack/cordis.patch.yml`, declaring `config.defaultWorkspace.directoryName: default-bsim-workspace` on that row lets any profile declaratively customize its default workspace directory name using native DSH profile configuration.

## Goals / Non-Goals

- Goals:
  - Declare `config.defaultWorkspace.directoryName: default-bsim-workspace` on `bizsim-hitl-answerer` in `packages/bizsim-pack/cordis.patch.yml` so profile patches or `--patch` can override it cleanly.
  - Resolve the leaf directory name with deterministic precedence (`config.defaultWorkspace.directoryName` -> `BSIM_DEFAULT_WORKSPACE_DIR` -> `'default-bsim-workspace'`) and fail-closed single-segment validation rejecting `.`, `..`, path separators, NUL, and reserved `'default-workspace'`.
  - Thread `config?.defaultWorkspace` from `src/index.js` into both `installDefaultWorkspaceBootstrap` and `registerCockpitRoutes`, exposing `defaultWorkspaceName` on `GET /bizsim/workspace` and using the same profile config on `POST /bizsim/workspace/default`.
  - Render dynamic bilingual switch button text (`使用 {name}` / `Use {name}`) in Cockpit `SettingsTab` and `Cases` from `GET /bizsim/workspace#defaultWorkspaceName` (defaulting to `'default-bsim-workspace'`).
- Non-Goals:
  - Editing `vendor/dsh/` (strictly read-only under CHARTER §1).
  - Overriding DSH's `workspace-controller` row in `cordis.patch.yml` (violates D65 polite-guest boundary and cannot change DSH's hardcoded `default-workspace` leaf).

## Decisions

1. **Cordis config carrier on `bizsim-hitl-answerer`**:
   - Add `config.defaultWorkspace.directoryName: default-bsim-workspace` directly to the pack's own `bizsim-hitl-answerer` insert row in `packages/bizsim-pack/cordis.patch.yml`.
   - Keep `apply(ctx, config = {})` backwards-compatible when `config.defaultWorkspace` is omitted.
2. **Single leaf-name validator in `src/host/default-workspace.mjs`**:
   - Export `resolveDefaultWorkspaceDirName({ directoryName, env } = {})`:
     - Validates explicit `directoryName` first (rejecting non-strings, empty/whitespace strings, `.`, `..`, any `/` or `\` or NUL byte, and reserved `'default-workspace'`, throwing a typed 400 error `code: 'invalid-default-workspace-name'`).
     - If `directoryName` is a custom non-default profile override (`!== DEFAULT_BSIM_WORKSPACE_DIR`), it wins over `env.BSIM_DEFAULT_WORKSPACE_DIR`; when `directoryName` is omitted/null or still at the shipped bundle default `'default-bsim-workspace'`, a non-empty `env.BSIM_DEFAULT_WORKSPACE_DIR` is validated and honored, otherwise `'default-bsim-workspace'` is used.
3. **Host-to-client name handoff via `GET /bizsim/workspace`**:
   - Keep `workspace`, `source`, `exists` untouched and add `defaultWorkspaceName` (forwarding `defaultWorkspaceConfig.env`; when the configured name is invalid, return `defaultWorkspaceName: null` + `defaultWorkspaceError` with HTTP 200 so startup-workspace lookup stays alive without fabricating `'default-bsim-workspace'`, while `POST /bizsim/workspace/default` fails closed with HTTP `400`).
   - Add a lightweight cached hook `useDefaultWorkspaceName(enabled)` in `src/client/helpers.mjs` (generation-guarded and cleared via `resetDefaultWorkspaceName()` inside `resetSettings()` in `src/client/settings.mjs`, sharing one in-flight fetch to `/bizsim/workspace`, never caching non-OK/null responses, and gated on both empty/refused state and switch-handler availability) so `SettingsTab` and `Cases` interpolate `{name}` cleanly.

## Alternatives

- **Modify `vendor/dsh` `WorkspaceController.Config`**: Rejected — violates CHARTER §1 (`vendor/dsh` is strictly read-only).
- **Override `workspace-controller` in `cordis.patch.yml`**: Rejected — violates D65 polite-guest rule and `WorkspaceController` still appends hardcoded `'default-workspace'`.
- **Keep leaf name hardcoded and wait indefinitely for upstream DSH**: Rejected — misses DSH's existing per-profile Cordis configuration mechanism on our own `bizsim-hitl-answerer` row.

## Risks / Trade-offs

- **Risk: Profile patch configures `directoryName: default-workspace` or `../escape`**: Mitigated by fail-closed single-segment validation in `resolveDefaultWorkspaceDirName` + `assertWorkspace` boundary checks.
- **Risk: Extra client fetches from `useDefaultWorkspaceName`**: Mitigated by module-level single-flight cache in `src/client/helpers.mjs` (gated on `enabled` and reset cleanly on fiber dispose via `resetSettings()`).

## Migration Plan

- Existing profiles without overrides continue using `default-bsim-workspace` with zero behavior change.
- Profiles wanting a custom leaf name add a `bizsim-hitl-answerer` override in `$DSH_HOME/profiles/<p>/cordis.patch.yml` with `config.defaultWorkspace.directoryName`.
