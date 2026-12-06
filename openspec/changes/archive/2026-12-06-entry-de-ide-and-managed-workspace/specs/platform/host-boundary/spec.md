# Delta for platform/host-boundary

## MODIFIED Requirements

### Requirement: The host half bootstraps a configurable default workspace

On an empty fresh home (unless `BSIM_AUTO_DEFAULT_WORKSPACE=0`), the host SHALL bootstrap a workspace outside protected roots (`BSIM_WORKSPACE` → `setup.json` → `<Documents>/deepseek-harness/<leaf>`), validate leaf overrides (`directoryName` / `BSIM_DEFAULT_WORKSPACE_DIR` / `default-bsim-workspace`), handle idempotent `POST /bizsim/workspace/default`, and call `setTitle('BizSim')` when unique.

#### Scenario: Fresh home bootstrap and configured leaf name override

- **WHEN** `bizsim-hitl-answerer` activates on an empty fresh home with `config.defaultWorkspace.directoryName: 'acme-bsim-workspace'` or receives `POST /bizsim/workspace/default` (`405` on `GET`, `503` if `workspaceRegistry` is absent, `400` on invalid names)
- **THEN** `<Documents>/deepseek-harness/acme-bsim-workspace` is ensured and registered, `GET /bizsim/workspace` returns `defaultWorkspaceName: 'acme-bsim-workspace'`, and reserved names such as `default-workspace` or `../escape` fail closed

#### Scenario: Default managed workspace receives human-friendly title BizSim with duplicate-title guard

- **WHEN** `bootstrapDefaultWorkspace` (`source === 'default'`) or `ensureDefaultBsimWorkspace` creates or reconciles the default managed workspace (`default-bsim-workspace`)
- **THEN** `entity.setTitle('BizSim')` sets its UI title to `'BizSim'` while keeping the disk leaf directory intact, skips `setTitle` cleanly when another workspace in `registry.list()` is already titled `'BizSim'`, and degrades with `ctx.logger.warn` if `entity.setTitle` throws

## ADDED Requirements

### Requirement: The bundle defaults code work view off while retaining local open

The pack's `cordis.patch.yml` SHALL set `- id: ui-settings` (`@deepseek-ai/dsh-client-ui-settings`) `config.enabled: false` as an overridable base matching upstream `ui-settings` Config schema while explicitly keeping `@deepseek-ai/dsh-client-ui-open-in-app` enabled and letting user preferences or profile patches override `ui-settings`.

#### Scenario: Composed profile sets ui-settings enabled false while user override and open-in-app stay active

- **WHEN** the pack patch composes over the upstream base and web-app bundles with and without a user profile patch `{ id: 'ui-settings', config: { enabled: true } }`
- **THEN** `ui-settings.config.enabled` defaults to `false` (validating against upstream `@deepseek-ai/dsh-client-ui-settings` `Config` volatile key `enabled`), `ui-open-in-app` stays enabled, and the user profile patch wins cleanly
