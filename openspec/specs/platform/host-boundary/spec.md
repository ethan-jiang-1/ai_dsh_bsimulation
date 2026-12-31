# platform/host-boundary Specification

## Purpose

Keep the BizSim plugin strictly on DSH's pinned static/boot surface (`vendor/dsh` read-only submodule, public packages, Cordis Loader contract, overridable `cordis.patch.yml` defaults and chrome purification, session/workspace bindings, fresh-home credential inheritance, and redacted `ctx.logger` traces). Excludes live runtime tools/guards/receipts (`platform/host-runtime`), CLI deployment (`platform/deployment`), and release packaging (`platform/distribution`).

## Requirements

### Requirement: The pack imports only public DSH packages

The pack SHALL import only packages listed in its `peerDependencies`, SHALL NOT import internal paths under `vendor/dsh`, and SHALL NOT import any package (or subpath) dynamically discovered under `vendor/dsh/packages/experimental/*/package.json` from `packages/bizsim-pack/**` (failing closed on an empty experimental corpus).

#### Scenario: Internal host path is imported

- **WHEN** a pack source file imports a path containing `vendor/dsh`
- **THEN** the host-boundary gate fails

#### Scenario: Experimental package or subpath is imported

- **WHEN** any file under `packages/bizsim-pack/**` references a package (or subpath) from `vendor/dsh/packages/experimental/*/package.json` via static import, re-export, dynamic `import()`, `require()`, or type `import()`
- **THEN** the host-boundary gate fails naming the offending file and specifier

#### Scenario: Optional runtime hostService probes and non-import string constants stay allowed

- **WHEN** a pack file performs a duck-typed `hostService(ctx, 'inspector')` check or defines a string constant naming an experimental bundle for coexistence refusal without importing that package
- **THEN** the host-boundary gate passes without false positives

### Requirement: DSH source is a pinned submodule

The repository SHALL track `vendor/dsh` as a git submodule (mode `160000` gitlink) whose commit equals `vendor/MANIFEST.json#commit`, recording the tag, URL, and init command in that manifest. `vendor/dsh` SHALL stay strictly read-only with no tracked source files or local edits.

#### Scenario: Fresh clone resolves the host after init

- **WHEN** a developer clones the repository and runs `git submodule update --init --recursive`
- **THEN** `vendor/dsh` resolves to the manifest commit and `pnpm verify` passes

#### Scenario: Pin drift, missing init, or replaced gitlink

- **WHEN** `vendor/dsh` is empty, differs from `vendor/MANIFEST.json#commit`, or is tracked as ordinary files instead of a `160000` gitlink
- **THEN** the vendor gate fails

### Requirement: The host half reads the effective session directory from the public service

The host half SHALL resolve a session's run from its binding first, then from `ctx.workingDirectory.get(session)` when that directory is itself a run (legacy), and SHALL fall back to `session.header.cwd` only when the service is absent or throws. It SHALL NOT use `process.cwd()`.

#### Scenario: Public working-directory service wins or falls back cleanly

- **WHEN** `ctx.workingDirectory.get(session)` returns a directory different from `session.header.cwd`, or is absent/throws
- **THEN** the HITL answerer and web-egress guard use the service directory when available and fall back to `session.header.cwd` without throwing

### Requirement: The host half binds a session to its run bundle

The host half SHALL bind a session to a contained run (`state.json` + `RUN_RECORD.md` under `<ws>/runs/`) via `POST /bizsim/session/enter` and expose read-only `GET /bizsim/workspace` (`env` → setup → `null`). Binding refusals (escaping, unknown session, missing `RUN_RECORD.md`, or cwd-is-run legacy sessions) SHALL leave the session usable. Sessions initially lacking a case SHALL stay retryable and link lazily without overwriting foreign owners.

#### Scenario: Bound session, refusal, and delayed case creation

- **WHEN** `POST /bizsim/session/enter` binds `<ws>/runs/case-x`, refuses an escaping or state-only directory, or observes a case created after the first session event
- **THEN** valid bindings update working directory and link `state.session_id`, refusals leave the session unchanged, and delayed cases link on the next session event without hijacking foreign owners

### Requirement: The host half bootstraps a configurable default workspace

On an empty fresh home (unless `BSIM_AUTO_DEFAULT_WORKSPACE=0`), the host SHALL bootstrap a workspace outside protected roots (`BSIM_WORKSPACE` → `setup.json` → `<Documents>/deepseek-harness/<leaf>`), validate leaf overrides (`directoryName` / `BSIM_DEFAULT_WORKSPACE_DIR` / `default-bsim-workspace`), handle idempotent `POST /bizsim/workspace/default`, and call `setTitle('BizSim')` when unique.

#### Scenario: Fresh home bootstrap and configured leaf name override

- **WHEN** `bizsim-hitl-answerer` activates on an empty fresh home with `config.defaultWorkspace.directoryName: 'acme-bsim-workspace'` or receives `POST /bizsim/workspace/default` (`405` on `GET`, `503` if `workspaceRegistry` is absent, `400` on invalid names)
- **THEN** `<Documents>/deepseek-harness/acme-bsim-workspace` is ensured and registered, `GET /bizsim/workspace` returns `defaultWorkspaceName: 'acme-bsim-workspace'`, and reserved names such as `default-workspace` or `../escape` fail closed

#### Scenario: Default managed workspace receives human-friendly title BizSim with duplicate-title guard

- **WHEN** `bootstrapDefaultWorkspace` (`source === 'default'`, or `source === 'env'` targeting the default managed leaf `default-bsim-workspace` on fresh or existing homes) or `ensureDefaultBsimWorkspace` creates or reconciles the default managed workspace (`default-bsim-workspace`)
- **THEN** `entity.setTitle('BizSim')` sets its UI title to `'BizSim'` while keeping the disk leaf directory intact, preserves custom directory names untouched, skips `setTitle` cleanly when another workspace in `registry.list()` is already titled `'BizSim'`, and degrades with `ctx.logger.warn` if `entity.setTitle` throws

### Requirement: The host half emits and persists redacted bounded traces via ctx.logger

The host half SHALL emit structured `bizsim:*` records (`bizsim:egress`, `bizsim:hitl`, `bizsim:cockpit`, `bizsim:runtime`) via `ctx.logger` without appending custom session events or mutating tool results. When `ctx.logger.exporter` and a home log dir exist, it SHALL register a rotating exporter (`bizsim-host.jsonl` → `bizsim-host.1.jsonl`) persisting `bizsim:*` and host `warn`/`error` with secrets redacted as `[REDACTED]`, failing soft on unwritable paths and never writing `~/.dsh` when unset.

#### Scenario: Structured traces redact secrets, rotate at maxBytes, and fail soft

- **WHEN** runtime host hooks fire and persisted log bytes exceed `maxBytes` or the log directory is unwritable
- **THEN** secrets are redacted as `[REDACTED]`, the JSONL log rotates cleanly without adding custom session events, and unwritable/unset homes do not throw or write `~/.dsh`

### Requirement: The host entry satisfies Cordis Loader contract and config validation

`packages/bizsim-pack/src/index.ts` (compiled to `lib/index.js` at `package.json#exports["."]`) SHALL export strictly named runtime values `name` (`bizsim-host`), `Config`, and `apply` with NO default export and NO helper exports, clearing `verify-plugin-entry-exports` debt. Unknown keys or invalid types SHALL fail in Loader before `apply`, while valid config reaches runtime consumers.

#### Scenario: Real Loader rejects misconfiguration and delivers valid config

- **WHEN** the Cordis Loader boots `dsh-bizsim-pack` from either `packages/bizsim-pack/src/index.ts` or compiled `lib/index.js` with an unknown key or wrong-typed `credentials.enabled`, versus valid `defaultWorkspace.directoryName` and `hostLog.logDir`
- **THEN** invalid config fails before `apply`, `unwrapExports` preserves the strict `{ name, Config, apply }` namespace with zero `default`, and valid config reaches workspace bootstrap and host log persistence

### Requirement: Fresh homes inherit model credentials within strict boundaries

At profile boot on a fresh home, the pack SHALL one-way copy unresolved credential `refs:` (bare or quoted YAML keys) from `$BSIM_CREDENTIALS_HOME` (default `~/.dsh`) into the current home's managed store without modifying the source, overwriting resolved references, copying sign-in/OAuth `records`, or logging secrets. It SHALL validate host `Context`/`Provider` seams first and let disabled switches, absent/over-readable sources, or refused writes continue boot untouched.

#### Scenario: Unresolved references inherit one-way while resolved refs and sign-in records stay untouched

- **WHEN** a fresh home boots alongside a source credentials file holding `DEEPSEEK_API_KEY` and sign-in `records`, or when a reference is already resolved by environment/`.env`
- **THEN** unresolved references become available in the fresh home's managed store, sign-in records are never copied, existing references are never overwritten, and boundary failures never block boot

### Requirement: The bundle sets overridable Chinese locale, compact work details, and lead preset defaults

The BizSim bundle SHALL set `locale.preference: zh`, `ui-chat` `transcriptView: compact` and `performanceUsage: compact`, and `agent-preset-registry` `default: lead` as composition bases matching their upstream DSH `Config` schemas. Profile patches, user Settings, or CLI patches SHALL win without the pack writing user/profile files, keeping English, detailed modes, and all presets selectable.

#### Scenario: Fresh profile defaults to zh while user and profile overrides win

- **WHEN** a profile with no preference loads the pack versus a profile or user setting `en`
- **THEN** the fresh profile opens with `lang=zh-CN` without calling `setLocale`, while an explicit `en` preference persists unchanged

#### Scenario: Fresh profile defaults to compact while user and profile overrides win

- **WHEN** a profile with no work-details or performance-usage preference loads the pack versus a profile or user setting choosing `detailed`
- **THEN** the conversation page defaults to `transcriptView: compact` and `performanceUsage: compact` without the pack writing any setting, while an explicit `detailed` choice persists unchanged

#### Scenario: Upstream ui-chat Config changes shape

- **WHEN** `@deepseek-ai/dsh-client-ui-chat` `Config` gains or renames a field, or one of `collapseTiming`, `foldedReplies`, `linkOpening` loses its schema default
- **THEN** the bundle-default contract test fails and names the wholesale `- id: ui-chat` override for review

#### Scenario: Fresh profile defaults to lead while user and profile overrides win

- **WHEN** a profile with no agent-preset preference loads the pack versus a profile patch or user Settings choosing `standard`
- **THEN** the fresh profile resolves `default: lead` with all host and subagent presets still registered, while an explicit `standard` profile patch or `selectedDefault` persists unchanged

#### Scenario: Upstream AgentPresetRegistry Config changes shape

- **WHEN** `@deepseek-ai/dsh-agent-preset-registry` `Config` gains or renames a field or removes volatility on `selectedDefault`
- **THEN** the agent-preset-default contract test fails and names the wholesale `- id: agent-preset-registry` override for review

### Requirement: The bundle purifies host developer chrome, code view, Office skills, Team UI, brand canvas, and Computer Use as overridable bases

`cordis.patch.yml` SHALL disable the 23 non-BizSim host UI/developer chrome rows, `skill-office`, `ui-agent-team`, and `ui-brand-official`, and set `ui-settings` and `ui-cua` `config.enabled: false` as overridable bases while keeping business surfaces, runtime engines, `ui-open-in-app`, and DSH `0.3.0` default-off `fs-observation-policy` intact. It SHALL NOT disable the `ui-cua` row or alter the platform provider configuration.

#### Scenario: Composed profile sets ui-settings enabled false while user override and open-in-app stay active

- **WHEN** the pack patch composes over the upstream base and web-app bundles with and without a user profile patch `{ id: 'ui-settings', config: { enabled: true } }`
- **THEN** `ui-settings.config.enabled` defaults to `false` (validating against upstream `@deepseek-ai/dsh-client-ui-settings` `Config` volatile key `enabled`), `ui-open-in-app` stays enabled, and the user profile patch wins cleanly

#### Scenario: Composed profile isolates skill-office, ui-agent-team, and ui-brand-official while staying profile-overridable

- **WHEN** the BizSim bundle composes over DSH `0.3.0` `dsh-base` and `dsh-web-app` with and without a user profile override setting `disabled: false`
- **THEN** `skill-office`, `ui-agent-team`, and `ui-brand-official` resolve `disabled: true` by default, `fs-observation-policy` keeps the host default `disabled: true`, and a user profile patch override wins cleanly

#### Scenario: Composed profile keeps Computer Use off by default

- **WHEN** the BizSim bundle composes over DSH `0.3.0-rc.4` `dsh-base` and `dsh-web-app` (including `web-app/cua.patch.yml`) with no user profile override
- **THEN** `ui-cua.config.enabled` is `false`, the CUA runtime rows do not load, and no BizSim role receives `cua`, `cua_run_code`, or the `computer-use` skill

#### Scenario: A user profile override enables Computer Use

- **WHEN** a user profile patch sets `- id: ui-cua` with `config.enabled: true`
- **THEN** the composed profile uses the user's value while the rest of the BizSim defaults stay unchanged

#### Scenario: The composed profile hides the chrome class and keeps business surfaces

- **WHEN** the pack patch composes over the upstream base + web-app bundles
- **THEN** `ui-plugin-manager`, `ui-schedule`, `entry-customization`, `ui-sidebar-terminal`, `ui-trajectory`, `ui-agent-preset`, `ui-permission`, `ui-goal`, `ui-plan`, `ui-jobs`, `ui-cordis`, `ui-workflow-run`, `ui-skill`, `session-log-download`, `command-feedback`, `ui-message-feedback`, `ui-settings-shell`, `ui-settings-agent-loop`, `ui-settings-subagent`, `ui-settings-web-search`, `ui-shortcuts`, `ui-settings-session-log`, and `ui-sidebar-files` are disabled, `ui-conversation`/`ui-sidebar`/`ui-sidebar-right`/`ui-workspace`/`permission`/`goal`/`goal-round-driver`/`shortcuts`/`ui-deliverables`/`ui-open-in-app`/`ui-sidebar-documentpreview`/`ui-user-questions`/`ui-subagent`/`agent-preset-registry` stay enabled, and the composition warns on no unmatched row id

#### Scenario: A user patch re-enables the Trajectory tab

- **WHEN** a user profile patch sets `- id: ui-trajectory` with `disabled: false`
- **THEN** the composed profile shows the host Trajectory tab again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables ui-agent-preset

- **WHEN** a user profile patch sets `- id: ui-agent-preset` with `disabled: false`
- **THEN** the composed profile shows the preset selector again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables ui-permission

- **WHEN** a user profile patch sets `- id: ui-permission` with `disabled: false`
- **THEN** the composed profile shows the permission selector again while the other hidden rows stay hidden

#### Scenario: A user patch re-enables a newly purified UI chrome row

- **WHEN** a user profile patch sets `- id: ui-sidebar-files` or `- id: ui-goal` with `disabled: false`
- **THEN** the composed profile shows that row again while the other hidden rows stay hidden
