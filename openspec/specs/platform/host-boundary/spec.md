# platform/host-boundary Specification

## Purpose

Keep the BizSim plugin strictly on DSH's pinned public surface (`vendor/dsh` read-only submodule, Cordis plugin contract, locale base, session/workspace bindings, portable present receipts, credential inheritance, and redacted host traces). Excludes CLI deployment management (`platform/deployment`) and release packaging (`platform/distribution`).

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

### Requirement: The host half records a portable present receipt

When mounted, the host half SHALL observe `session/event` and, for every `deliverables/presented` file belonging to a readable BizSim case (`state.json` + `RUN_RECORD.md` owned by `dsh-bizsim-pack`), append one schema-1 row to `logs/present.jsonl` (session id, seq, call id, turn, case-relative POSIX path, timestamp, pack identity). Read-only refusals SHALL be logged without blocking other cases or throwing, and the host SHALL NOT write `state.json` or emit custom session event types.

#### Scenario: Present event records writable cases and isolates read-only refusals

- **WHEN** a `deliverables/presented` event names files in a writable BizSim case, a read-only case, and a non-BizSim directory
- **THEN** the writable case gains one relative receipt row, the read-only refusal is logged without throwing, and the non-BizSim directory receives no receipt

### Requirement: The bundle defaults the GUI to Chinese

The BizSim bundle SHALL set `locale.preference: zh` as the composition base through DSH's public `locale` config entry, matching `@deepseek-ai/dsh-client-locale`'s `Config` schema (`['preference']`). Any profile patch, user Settings preference, or CLI patch SHALL win over that base; the pack SHALL NOT call `setLocale` or write user/profile files, and English SHALL remain selectable.

#### Scenario: Fresh profile defaults to zh while user and profile overrides win

- **WHEN** a profile with no preference loads the pack versus a profile or user setting `en`
- **THEN** the fresh profile opens with `lang=zh-CN` without calling `setLocale`, while an explicit `en` preference persists unchanged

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

- **WHEN** `bootstrapDefaultWorkspace` (`source === 'default'`) or `ensureDefaultBsimWorkspace` creates or reconciles the default managed workspace (`default-bsim-workspace`)
- **THEN** `entity.setTitle('BizSim')` sets its UI title to `'BizSim'` while keeping the disk leaf directory intact, skips `setTitle` cleanly when another workspace in `registry.list()` is already titled `'BizSim'`, and degrades with `ctx.logger.warn` if `entity.setTitle` throws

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

### Requirement: The bundle defaults work details to compact

The BizSim bundle SHALL set `ui-chat` `config.transcriptView: compact` and `config.performanceUsage: compact` as an overridable base matching `@deepseek-ai/dsh-client-ui-chat`'s five-key volatile `Config` schema (`foldedReplies` included). Profile patches, Settings choices, or CLI patches SHALL win; the pack SHALL NOT call `setTranscriptView` or write user/profile files, and all modes SHALL remain selectable.

#### Scenario: Fresh profile defaults to compact while user and profile overrides win

- **WHEN** a profile with no work-details or performance-usage preference loads the pack versus a profile or user setting choosing `detailed`
- **THEN** the conversation page defaults to `transcriptView: compact` and `performanceUsage: compact` without the pack writing any setting, while an explicit `detailed` choice persists unchanged

#### Scenario: Upstream ui-chat Config changes shape

- **WHEN** `@deepseek-ai/dsh-client-ui-chat` `Config` gains or renames a field, or one of `collapseTiming`, `foldedReplies`, `linkOpening` loses its schema default
- **THEN** the bundle-default contract test fails and names the wholesale `- id: ui-chat` override for review

### Requirement: The bundle defaults the agent preset to lead

The BizSim bundle SHALL set `agent-preset-registry` `config.default: lead` as the composition base through DSH's public `agent-preset-registry` config entry, matching `@deepseek-ai/dsh-agent-preset-registry`'s `Config` schema (`['default', 'selectedDefault']`). Any profile patch, user Settings `selectedDefault`, or CLI patch SHALL win over that base; the pack SHALL NOT write user/profile patch files from the client or setup, and all host and subagent presets SHALL remain registered.

#### Scenario: Fresh profile defaults to lead while user and profile overrides win

- **WHEN** a profile with no agent-preset preference loads the pack versus a profile patch or user Settings choosing `standard`
- **THEN** the fresh profile resolves `default: lead` with all host and subagent presets still registered, while an explicit `standard` profile patch or `selectedDefault` persists unchanged

#### Scenario: Upstream AgentPresetRegistry Config changes shape

- **WHEN** `@deepseek-ai/dsh-agent-preset-registry` `Config` gains or renames a field or removes volatility on `selectedDefault`
- **THEN** the agent-preset-default contract test fails and names the wholesale `- id: agent-preset-registry` override for review

### Requirement: The bundle defaults code work view off while retaining local open

The pack's `cordis.patch.yml` SHALL set `- id: ui-settings` (`@deepseek-ai/dsh-client-ui-settings`) `config.enabled: false` as an overridable base matching upstream `ui-settings` Config schema while explicitly keeping `@deepseek-ai/dsh-client-ui-open-in-app` enabled and letting user preferences or profile patches override `ui-settings`.

#### Scenario: Composed profile sets ui-settings enabled false while user override and open-in-app stay active

- **WHEN** the pack patch composes over the upstream base and web-app bundles with and without a user profile patch `{ id: 'ui-settings', config: { enabled: true } }`
- **THEN** `ui-settings.config.enabled` defaults to `false` (validating against upstream `@deepseek-ai/dsh-client-ui-settings` `Config` volatile key `enabled`), `ui-open-in-app` stays enabled, and the user profile patch wins cleanly

### Requirement: The bundle purifies host-level Office skills, Team UI, and official home brand canvas as overridable bases

`packages/bizsim-pack/cordis.patch.yml` SHALL disable host-plane `skill-office`, `ui-agent-team`, and `ui-brand-official` as overridable bundle bases (preserving role skill isolation, fixed subagent orchestration, and BizSim's branded blank hero) while following DSH `0.3.0`'s default-off `fs-observation-policy` without counter-overriding it.

#### Scenario: Composed profile isolates skill-office, ui-agent-team, and ui-brand-official while staying profile-overridable

- **WHEN** the BizSim bundle composes over DSH `0.3.0` `dsh-base` and `dsh-web-app` with and without a user profile override setting `disabled: false`
- **THEN** `skill-office`, `ui-agent-team`, and `ui-brand-official` resolve `disabled: true` by default, `fs-observation-policy` keeps the host default `disabled: true`, and a user profile patch override wins cleanly

### Requirement: The host half provides the zero-dependency ctx.bizsim Cordis service

When mounted, the BizSim host entry SHALL provide a `bizsim` service on the Cordis host context via `ctx.provide('bizsim', service)` exposing registered simulation method lookup, case method resolution, deterministic closed-formula evaluation, read-only case calculation delegation, and read-only gate checks, automatically withdrawing the service when the plugin fiber disposes, without adding runtime npm dependencies or altering the strict `{ name, Config, apply }` host export shape.

#### Scenario: Host plugin provides ctx.bizsim and cleans up on dispose

- **WHEN** `bizsim-host` activates on a real Cordis Context and later its plugin fiber disposes
- **THEN** `ctx.get('bizsim')` resolves registered methods and computes closed formulas while active, `fiber.dispose()` withdraws the service cleanly, and strict named exports `{ name, Config, apply }` remain unchanged

### Requirement: The host half registers Lead-only case-scoped BizSim typed tools

When `ctx.tools` is present, the host plugin SHALL register `bizsim_calc`, `bizsim_state`, and `bizsim_check` backed by `ctx.bizsim`, gated by the host's per-Agent tool registry visibility and monotonic `ctx.tools.guard()` so only an active case session running the `lead` preset sees or invokes them, conforming to DSH JSON Schema rules without touching `state.json`.

#### Scenario: Active case Lead session resolves schemas and executes calculation, state, and gate checks

- **WHEN** the host plugin installs on a `ToolsService` and evaluates an active case session assigned to preset `lead`
- **THEN** `bizsim_calc`, `bizsim_state`, and `bizsim_check` appear in that Agent's resolved tool set with DSH-compliant input and output schemas
- **AND** `bizsim_calc` executes read-only preview by default, supports optional controlled scenario write-back (`write: true`) without modifying `state.json`, and supports `explain_ref` across both `what-if` and `multi-period-cashflow`
- **AND** `bizsim_state` and `bizsim_check` return lossless JSON state and gate diagnostics cleanly, and unregister on plugin disposal

#### Scenario: Non-Lead presets and unbound sessions are excluded and denied fail-closed

- **WHEN** a worker preset (`analyst`, `critic`, `panelist`, `validator`), an unknown preset, or a session without an active case directory resolves or calls any BizSim typed tool
- **THEN** the per-Agent tool set omits all three tools
- **AND** direct execution against the included tools is rejected by the monotonic `ctx.tools.guard()` with `BIZSIM_TOOL_ROLE_DENIED`

### Requirement: The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard()

When `ctx.tools` is present, `bizsim-host` SHALL register ask-timeout, protected-file, shell-egress, web-egress, and five-role boundaries synchronously via `ctx.tools.guard()` inside `ctx.inject(['tools'], ...)` instead of `tools/pre-execute`. The guard SHALL dispose cleanly on fiber teardown, skip non-BizSim workspaces, fail closed with `BIZSIM_EGRESS_FAIL_CLOSED`, close Bash ParseGap escapes, and fail closed on opaque dynamic or metaprogramming Bash constructs inside bound BizSim cases.

#### Scenario: Peer prepend hooks cannot bypass monotonic guard and Bash ParseGap stays closed

- **WHEN** a peer plugin prepends a `tools/pre-execute` listener returning `{ kind: 'allow' }` in a bound BizSim case, or when shell commands use `<>`, `cd <dir> && cp`, `work/../state.json`, `<RUN>/state.json`, `cp -a work/. .`, `python3 -m json.tool`, or `sed -n '1wstate.json'`
- **THEN** `ctx.tools.guard()` monotonically blocks unauthorized protected writes, shell escapes, unapproved web calls, and cross-role violations with coded `BizSimPolicyError` entries logged to `bizsim:egress`
- **AND** benign `echo`/`printf` writes to unguarded working files pass and `fiber.dispose()` unloads all host guards cleanly

#### Scenario: Opaque dynamic and metaprogramming Bash constructs fail closed inside a bound case

- **WHEN** a shell command inside a bound BizSim case uses unquoted process substitution (`<(` or `>(`), indirect parameter expansion (`${!`), `exec` redirection, `declare`/`typeset`/`local` `-n`, `alias`, `shopt`, `enable`, shell function definitions, or a dynamic variable/substitution command head (outside comments, single-quoted literals, and heredoc data bodies)
- **THEN** `answersWriteDecision` and `evaluateHostToolGuard` fail closed and deny the command
- **AND** benign simple commands, heredoc data bodies, and inert single-quoted literals mentioning `${!}`, `exec`, `alias`, `declare -n`, or function syntax continue to pass (`hasOpaqueShellMetasyntax` also ignores single-quoted `<(`/`>(`; `egress.ts`'s existing `nestedShellBodies` still fails closed on unquoted `<(` after quote stripping)

### Requirement: Lead sessions receive a bounded DSH-native case anchor across turns and compaction

When `ctx.systemPrompt` is available, `bizsim-host` SHALL register `bizsim:case-anchor` via `systemPrompt.context({ order: 45, required: true, interpolate: false })`. Bound `lead` sessions SHALL receive a read-only `<= 250 B` `[BizSim Case Anchor]` naming `run_id`, `phase`, `status`, `iteration`, optional decision/candidate, and `CURRENT.md`; subagent and unbound sessions SHALL receive `''`, leaving static `sections` unchanged across turns and compaction.

#### Scenario: Lead anchor tracks bsim advance and compaction while subagents and static sections stay untouched

- **WHEN** a bound `lead` session advances via `bsim advance` or undergoes a `RuntimeContextProjection` compaction replacement, versus an unbound or `validator` session
- **THEN** `lead` receives the updated `<= 250 B` `[BizSim Case Anchor]` automatically, static `sections` remain identical, and subagent/unbound sessions receive `''`

### Requirement: The host half enforces a non-mutating observe-and-guard retry circuit breaker

When `ctx.tools` is present, `bizsim-host` SHALL observe `tools/result` without mutating results, `session/event` `turn/start`, and `session/disposed`, guarding via `ctx.tools.guard()`. Three same-code policy denials or four same-error non-readonly failures (including `bash` non-zero exit) SHALL trip `BIZSIM_RETRY_CIRCUIT_BREAKER`. Read-only tools stay exempt, and any success, `turn/start`, or `state.json` change resets immediately.

#### Scenario: Breaker trips on policy denials and shell exits without result mutation, and resets on success or state change

- **WHEN** a session hits 3 same-code policy denials or 4 non-readonly failures (`bash` `[exit code: 2]`, `isError: false`), versus 5 `read` calls, followed by a successful `read`/`edit`, `turn/start`, or `state.json` update
- **THEN** the breaker denies further non-readonly calls with `BIZSIM_RETRY_CIRCUIT_BREAKER` without mutating `tools/result`, spares `read`, and resets immediately on success, new turn, or state change

### Requirement: The host half exposes a Lead case-entry tool before binding

The host plugin SHALL expose `bizsim_enter_case` to a Lead session on a project workspace that has at least one case, moving that session's working directory to a case directory inside its workspace and refusing paths that are not contained run bundles or that another session owns. Read-only viewer, non-Lead, and subagent sessions SHALL NOT see or invoke it.

#### Scenario: Lead enters a case created in its workspace

- **WHEN** a Lead session opened on the project workspace calls `bizsim_enter_case` with the path of a case in that workspace
- **THEN** the host moves the session working directory to that case and subsequent binding and trace checks see the case as the session's run

#### Scenario: Foreign, escaping, or non-Lead entry is refused

- **WHEN** the path is outside the workspace run set, is a symlink, belongs to another session, or the caller is a worker, subagent, or read-only viewer
- **THEN** the host refuses or hides the tool without moving the session directory, and the role guard rejects direct invocations with `BIZSIM_TOOL_ROLE_DENIED`

### Requirement: Designed paths put no host approval card in front of the user

Under the host default file policy (`workspace-write`, approval=ask), BizSim launch, activation, and runtime steps SHALL confine reads, writes, and commands to the bound workspace and isolated home so no step submits a host approval card. Shipped carriers SHALL NOT recommend approval-reliant permission modes. An unforeseen host situation MAY ask in conversation, bilingual, named, recorded, and metabolized, never as a designed step.

#### Scenario: The static gate keeps approval-reliant guidance out of shipped carriers

- **WHEN** a carrier under `packages/bizsim-pack` (or `_dist/安装手册.md`) names `plugin_manager`, `danger-full-access`, `auto-approval`, or `--permission-mode`
- **THEN** the `host-boundary` gate in `pnpm verify` (zero-approval scan) goes red naming the file and the token, and stays green on token-free carriers

#### Scenario: A real launch plus one turn reports zero approval card asks

- **WHEN** the e2e turn probe drives a real `bizsim` profile launch and one turn, then summarizes the session log
- **THEN** the summary reports `approvalAsks: 0` (host `approval/asked` events only; `permission/preset` and `approval/policy` knob events are not cards), and any ask fails the probe with the count in the error

#### Scenario: Governed product questions stay outside the ban

- **WHEN** a Lead session records a `basis_authorize` or `research_approve` decision, or an H0/H1/H2 or `ask_user_question` flow asks the human
- **THEN** these product-initiated, bilingual, ledger-recorded questions remain permitted, and only unexpected host approval cards are violations

### Requirement: The bundle defaults Computer Use off as an overridable base

`packages/bizsim-pack/cordis.patch.yml` SHALL set `- id: ui-cua` with `config.enabled: false` as an overridable composition base, preserving the DSH 0.3.0-rc.2 default while a user profile patch or Settings choice can set `enabled: true`. It SHALL NOT disable the `ui-cua` row or alter the platform provider configuration.

#### Scenario: Composed profile keeps Computer Use off by default

- **WHEN** the BizSim bundle composes over DSH `0.3.0-rc.4` `dsh-base` and `dsh-web-app` (including `web-app/cua.patch.yml`) with no user profile override
- **THEN** `ui-cua.config.enabled` is `false`, the CUA runtime rows do not load, and no BizSim role receives `cua`, `cua_run_code`, or the `computer-use` skill

#### Scenario: A user profile override enables Computer Use

- **WHEN** a user profile patch sets `- id: ui-cua` with `config.enabled: true`
- **THEN** the composed profile uses the user's value while the rest of the BizSim defaults stay unchanged
