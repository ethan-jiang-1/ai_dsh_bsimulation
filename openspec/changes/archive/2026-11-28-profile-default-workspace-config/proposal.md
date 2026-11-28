# Proposal: profile-default-workspace-config

## Why

While `default-bsim-workspace` isolated BizSim from DSH's generic `default-workspace`, the leaf directory name `'default-bsim-workspace'` remained hardcoded in both `packages/bizsim-pack/src/host/default-workspace.mjs` and the Cockpit button dictionaries. Because each DSH profile owns its own Cordis patch composition (`packages/bizsim-pack/cordis.patch.yml` -> `$DSH_HOME/profiles/<p>/cordis.patch.yml` -> `--patch`), BizSim can make the default workspace leaf name declaratively profile-configurable on its own `bizsim-hitl-answerer` row without modifying read-only `vendor/dsh/`.

## 可观察断言

- 入口: `dsh --profile bizsim --dump-config` (or a profile patch overriding `bizsim-hitl-answerer` `config.defaultWorkspace.directoryName`), `GET /bizsim/workspace`, `POST /bizsim/workspace/default`, and Cockpit `SettingsTab` / `Cases` empty state
- 看到: `bizsim-hitl-answerer` declares `defaultWorkspace.directoryName: default-bsim-workspace` by default, a profile patch or `BSIM_DEFAULT_WORKSPACE_DIR` overrides the leaf directory name for both fresh-home bootstrap and `POST /bizsim/workspace/default`, invalid leaf names fail closed, `GET /bizsim/workspace` exposes `defaultWorkspaceName`, and Cockpit switch buttons display that configured name in `zh` and `en`.
- 反例: Removing `resolveDefaultWorkspaceDirName` or `defaultWorkspaceName` makes `tests/lib/host/host-default-workspace.spec.mjs` and `tests/contracts/cockpit-settings-client.spec.mjs` fail red.

## What Changes

- Declare `config.defaultWorkspace.directoryName: default-bsim-workspace` on `bizsim-hitl-answerer` in `packages/bizsim-pack/cordis.patch.yml` so any DSH profile patch or `--patch` can override the leaf directory name (and optional `documentsDir`/`enabled`).
- Add `resolveDefaultWorkspaceDirName` (precedence: profile config `directoryName` -> `BSIM_DEFAULT_WORKSPACE_DIR` -> `default-bsim-workspace`) with strict single-segment validation (rejecting `.`, `..`, path separators, NUL, and reserved `default-workspace`) in `packages/bizsim-pack/src/host/default-workspace.mjs`, and thread `config?.defaultWorkspace` into both `installDefaultWorkspaceBootstrap` and `registerCockpitRoutes`.
- Expose `defaultWorkspaceName` on `GET /bizsim/workspace` (preserving `workspace`, `source`, `exists`) and render dynamic bilingual switch button copy (`使用 {name}` / `Use {name}`) in Cockpit `SettingsTab` and `Cases`.
- 明确不做：Does not edit `vendor/dsh/` (CHARTER §1), does not override DSH's `workspace-controller` row in `cordis.patch.yml` (D65), and does not alter `GET /bizsim/workspace` `workspace`/`source`/`exists` semantics.

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `host-boundary`: Profile Cordis config (`bizsim-hitl-answerer` `config.defaultWorkspace.directoryName`) and `BSIM_DEFAULT_WORKSPACE_DIR` configure the default BizSim workspace leaf directory name with fail-closed validation across bootstrap, `GET /bizsim/workspace`, and `POST /bizsim/workspace/default`.
- `cockpit`: Cockpit `SettingsTab` and `Cases` empty-state switch actions dynamically render the profile-configured `defaultWorkspaceName` from `GET /bizsim/workspace` in both `zh` and `en`.

## Impact

- Owner files: `packages/bizsim-pack/cordis.patch.yml`, `packages/bizsim-pack/src/host/default-workspace.mjs`, `packages/bizsim-pack/src/index.js`, `packages/bizsim-pack/src/cockpit/routes.mjs`, `packages/bizsim-pack/src/client/helpers.mjs`, `packages/bizsim-pack/src/client/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/settings.mjs`, `packages/bizsim-pack/src/client/surfaces/cases.mjs`, `packages/bizsim-pack/src/client/dictionaries-zh.mjs`, `packages/bizsim-pack/src/client/dictionaries-en.mjs`, `packages/bizsim-pack/client/client.js`, `docs/distribution/standalone.md`, `docs/architecture/data-and-storage.md`
- Compatibility: Backwards-compatible. Profiles without an explicit override continue using `default-bsim-workspace`; `GET /bizsim/workspace` retains all existing keys; `dsh-default-workspace` refusal on generic `default-workspace` is preserved.
- Acceptance: `tests/lib/host/host-default-workspace.spec.mjs`, `tests/contracts/cockpit-settings-client.spec.mjs`, `tests/contracts/cockpit-cases-client.spec.mjs`, `tests/contracts/cockpit-client.spec.mjs`, `dsh --profile bizsim --dump-config`, `pnpm verify:fast`, and live isolated `dev:gui` route check.

## Decomposition

- source_issue: `2026-11-28-dsh-profile-default-workspace-name`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: One bounded change propagating profile Cordis `defaultWorkspace.directoryName` from `cordis.patch.yml` through host bootstrap/routes (`host-boundary`) to Cockpit switch button copy (`cockpit`).
- not_split_because: The host config resolution/validation and the cockpit display of `defaultWorkspaceName` prove one cohesive profile-customization contract.
- landing_order: profile-default-workspace-config

## Change Focus

- primary owner: `packages/bizsim-pack/cordis.patch.yml` + `packages/bizsim-pack/src/host/default-workspace.mjs` + `packages/bizsim-pack/src/cockpit/routes.mjs` + `packages/bizsim-pack/src/client/`
- seam: config
- bounded question: How does a DSH profile declaratively customize BizSim's default workspace leaf directory name through its own Cordis configuration without touching `vendor/dsh/`?
- adjacent contracts: `host-boundary` (`vendor/dsh` read-only, `GET /bizsim/workspace`, `POST /bizsim/workspace/default`), `cockpit` (bilingual dictionaries, `dsh-default-workspace` neutral settings handling)
- evidence seam: `tests/lib/host/host-default-workspace.spec.mjs` + `tests/contracts/cockpit-settings-client.spec.mjs` + `dsh --profile bizsim --dump-config`
- not in scope: Modifying `vendor/dsh/` or overriding DSH's `workspace-controller` row
- triggered policies: `openspec/policies/evidence-and-claims.md`, `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/host/default-workspace.mjs`
- discovery entry: `packages/bizsim-pack/cordis.patch.yml` / `GET /bizsim/workspace` / `POST /bizsim/workspace/default` / Cockpit `Settings` and `Cases`
- earliest capture layer: `tests/lib/host/host-default-workspace.spec.mjs` + `tests/contracts/cockpit-settings-client.spec.mjs`
