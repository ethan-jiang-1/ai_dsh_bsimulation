# host-boundary Specification

## Purpose

Keep the plugin on the pinned DSH public surface and make the host copy
reproducible.

## Requirements

### Requirement: The pack imports only public DSH packages

The pack SHALL import only packages listed in its `peerDependencies` and SHALL
NOT import paths under `vendor/dsh`.

#### Scenario: Internal host path is imported

- **WHEN** a pack source file imports a path containing `vendor/dsh`
- **THEN** the host-boundary gate fails

### Requirement: DSH source is a pinned submodule

The repository SHALL track `vendor/dsh` as a git submodule whose gitlink commit
equals `vendor/MANIFEST.json#commit`, and SHALL record the tag, URL, and init
command in that manifest. `vendor/dsh` SHALL stay read-only: no tracked source
files under it, and no edits to the submodule.

#### Scenario: Fresh clone resolves the host after init

- **WHEN** a developer clones the repository and runs
  `git submodule update --init --recursive`
- **THEN** `vendor/dsh` resolves to the manifest commit and `pnpm verify` passes

#### Scenario: Missing init

- **WHEN** `vendor/dsh` is empty
- **THEN** the vendor gate fails with the init command

#### Scenario: Pin drift

- **WHEN** the submodule HEAD differs from `vendor/MANIFEST.json#commit`
- **THEN** the vendor gate fails

#### Scenario: Tracked copy replaces the gitlink

- **WHEN** `vendor/dsh` is tracked as ordinary files instead of mode `160000`
- **THEN** the vendor gate fails

### Requirement: The host half reads the effective session directory from the public service

The host half SHALL resolve a session's run from its binding first, then from
`ctx.workingDirectory.get(session)` when that directory is itself a run
(legacy), and SHALL fall back to `session.header.cwd` only when the service is
absent. It SHALL NOT use `process.cwd()` for this lookup.

#### Scenario: The service is available

- **WHEN** the working-directory service returns a directory different from the
  session header
- **THEN** the HITL answerer and web-egress guard use the service directory

#### Scenario: The service is absent

- **WHEN** the working-directory service is not mounted
- **THEN** both listeners fall back to the session header without throwing

#### Scenario: The service throws

- **WHEN** the service lookup throws
- **THEN** the listeners fall back to the session header and do not fail the
  request

### Requirement: The host half records a portable present receipt

When the host half is mounted, it SHALL observe `session/event` and, for a
`deliverables/presented` event whose file belongs to a BizSim case, append one
schema-1 row to that case's `logs/present.jsonl`. The row SHALL carry the
session id, event seq, call id, turn, a case-relative slash-separated path, a
timestamp, and the pack identity. The host half SHALL NOT write `state.json`,
add a session event type, or throw into the session when the case is read-only
or the event is malformed.

#### Scenario: A present event in a case

- **WHEN** the host half observes `deliverables/presented` for
  `<case>/deliverables/FINAL.md`
- **THEN** `logs/present.jsonl` gains one row with `path: "deliverables/FINAL.md"`

#### Scenario: A file outside a case

- **WHEN** the presented file is under a directory without `state.json` and
  `RUN_RECORD.md`
- **THEN** no receipt is written and the event continues

#### Scenario: A read-only case

- **WHEN** the case directory refuses the append
- **THEN** the host half reports the failure without throwing and the session
  event continues

#### Scenario: Another pack's state

- **WHEN** the ancestor `state.json` names `agent_pack.name` other than
  `dsh-bizsim-pack`
- **THEN** the host half does not write a receipt

### Requirement: The bundle defaults the GUI to Chinese

The BizSim bundle SHALL set `locale.preference: zh` as the composition base
through DSH's public `locale` config entry, guarded against
`@deepseek-ai/dsh-client-locale`'s `Config` schema so `preference` remains its
sole field. A profile patch, user Settings preference, or CLI patch SHALL win
over that base; the pack SHALL NOT call `setLocale` or write user/profile
files, and English SHALL remain selectable.

#### Scenario: A fresh profile

- **WHEN** a web profile installs the pack and has no locale preference
- **THEN** the GUI opens with `lang=zh-CN` and Chinese shell/cockpit copy

#### Scenario: A user prefers English

- **WHEN** the user selects English in Settings
- **THEN** the GUI opens in English on the next load and the bundle does not
  override it

#### Scenario: A shared profile

- **WHEN** the profile patch sets `locale.preference: en`
- **THEN** the effective config stays `en` and the install writes no profile row

#### Scenario: No forced locale

- **WHEN** the client bundle applies
- **THEN** it does not call `setLocale`; the locale service owns the preference

#### Scenario: A shared profile without a preference

- **WHEN** the pack is installed into a profile with no locale preference
- **THEN** the effective base is `zh`; the user can switch in Settings

#### Scenario: Upstream locale Config schema matches the bundle row keys

- **WHEN** `@deepseek-ai/dsh-client-locale` exports its `Config` schema
- **THEN** its declared keys equal `['preference']`, matching the keys supplied by `cordis.patch.yml`

### Requirement: The host half binds a session to its run bundle

The host half SHALL bind a session to a contained run through
`POST /bizsim/session/enter`, using the public Agent registry and
`workingDirectory.set`, and SHALL expose `GET /bizsim/workspace` (env → setup
record → null) read-only. A binding failure SHALL leave the session usable and
never fail agent creation. A cwd-is-run session SHALL be rejected as legacy. A
run bundle without its `RUN_RECORD.md` SHALL NOT be a binding target.

#### Scenario: A bound session

- **WHEN** a session created on `<ws>` is bound to `<ws>/runs/case-x`, and the
  client reads `GET /bizsim/workspace`
- **THEN** the effective working directory is that run, the session log records
  one `working-directory/change`, and the startup lookup returns the workspace
  (env → setup record) or null without writing

#### Scenario: A run outside the workspace

- **WHEN** the request names a run outside `<ws>/runs`, or the session's header
  cwd is a run directory
- **THEN** the route rejects, the session keeps its workspace directory, and a
  cwd-is-run session gets a migration message

#### Scenario: An unknown session

- **WHEN** the request names a session with no live Agent
- **THEN** the route answers with a diagnostic error and creates nothing

#### Scenario: A state-only directory

- **WHEN** the request names a directory carrying `state.json` but no
  `RUN_RECORD.md`
- **THEN** the host reports it as not a run bundle and leaves the session
  unbound, and the cockpit agrees it is not a renderable run

### Requirement: The host session link retries a case created later

The host session link SHALL NOT mark a session settled merely because its
workspace has no run. A later session event SHALL re-resolve the workspace and
link a case created in that session; successful links stay idempotent and an
owner refusal stays a warning with no state change.

#### Scenario: No case at the first event

- **WHEN** a session event arrives before any case exists in its workspace
- **THEN** the session stays retryable and no file is written

#### Scenario: A case appears later

- **WHEN** the same session creates a case and its log records that run as the
  working directory
- **THEN** the next session event links `state.session_id` through the normal
  owner/workspace checks

#### Scenario: The case is owned by another session

- **WHEN** the later case carries a different `session_id`
- **THEN** the link warns and leaves the owner unchanged

### Requirement: A present event serves every readable case

For one `deliverables/presented` event, the host half SHALL append one receipt per
case it can write, and a case that refuses the append SHALL NOT cost the other
cases their receipt. The refusal SHALL be reported (a log line naming the path and
the error) and SHALL NOT be thrown into the session.

#### Scenario: One read-only case among several

- **WHEN** a present event names files in a read-only case and a writable case
- **THEN** the writable case gains its receipt and the refusal is reported

#### Scenario: Every case readable

- **WHEN** every presented file belongs to a writable case
- **THEN** each case gains exactly one receipt

### Requirement: The host half bootstraps and exposes a dedicated default-bsim-workspace

On a fresh DSH home with an empty `workspaceRegistry` and no sessions, the host half SHALL bootstrap a dedicated workspace via `ctx.workspaceRegistry` (preferring valid existing `BSIM_WORKSPACE`, then `setup.json`, then `<Documents>/deepseek-harness/default-bsim-workspace`) unless `BSIM_AUTO_DEFAULT_WORKSPACE` is disabled. The host half SHALL also register `POST /bizsim/workspace/default` to idempotently ensure and register `default-bsim-workspace`.

#### Scenario: Fresh home bootstraps default-bsim-workspace without touching vendor/dsh

- **WHEN** the host half activates on a fresh DSH home with an empty `workspaceRegistry`, no sessions, and no `BSIM_WORKSPACE` or `setup.json` workspace
- **THEN** it creates `<Documents>/deepseek-harness/default-bsim-workspace` outside protected roots and registers it in `workspaceRegistry` so first-use startup opens `default-bsim-workspace` instead of DSH's generic `default-workspace`

#### Scenario: Existing home or opt-out leaves workspaces untouched

- **WHEN** `workspaceRegistry` already holds a workspace, sessions exist, or `BSIM_AUTO_DEFAULT_WORKSPACE=0` is set
- **THEN** host bootstrap creates no directory and registers no workspace

#### Scenario: POST /bizsim/workspace/default idempotently ensures and registers default-bsim-workspace

- **WHEN** a client sends `POST /bizsim/workspace/default`
- **THEN** the route validates boundaries, ensures `<Documents>/deepseek-harness/default-bsim-workspace` exists, registers or reuses it in `workspaceRegistry`, and returns `200` with `{ workspaceId, path, title: 'default-bsim-workspace', created }`
- **AND** a `GET` request answers `405` while a missing `workspaceRegistry` answers `503`

### Requirement: Profile Cordis config customizes the default BizSim workspace directory name

`packages/bizsim-pack/cordis.patch.yml` SHALL declare `config.defaultWorkspace.directoryName: default-bsim-workspace` on `bizsim-hitl-answerer`, and host bootstrap, `GET /bizsim/workspace`, and `POST /bizsim/workspace/default` SHALL resolve the leaf name from `config.defaultWorkspace.directoryName`, then `BSIM_DEFAULT_WORKSPACE_DIR`, then `default-bsim-workspace`. Invalid leaf names (`.`, `..`, path separators, NUL, or `default-workspace`) SHALL fail closed.

#### Scenario: Profile config overrides default workspace leaf name across bootstrap and routes

- **WHEN** `bizsim-hitl-answerer` receives `config.defaultWorkspace.directoryName: 'acme-bsim-workspace'`
- **THEN** fresh-home bootstrap registers `<Documents>/deepseek-harness/acme-bsim-workspace`, `GET /bizsim/workspace` returns `defaultWorkspaceName: 'acme-bsim-workspace'`, and `POST /bizsim/workspace/default` creates or reuses `acme-bsim-workspace`

#### Scenario: Invalid or reserved leaf directory name fails closed

- **WHEN** `directoryName` or `BSIM_DEFAULT_WORKSPACE_DIR` is `'../escape'`, `'a/b'`, or `'default-workspace'`
- **THEN** `resolveDefaultWorkspaceDirName` throws `invalid-default-workspace-name` and `POST /bizsim/workspace/default` answers `400` without creating any directory

### Requirement: The host half emits structured runtime decision and tool observation traces through ctx.logger

The host half SHALL emit structured `bizsim:*` records via Cordis `ctx.logger` for egress denials, headless HITL answers, Cockpit 4xx/5xx refusals, and `tools/result` anomaly observations without writing custom Session events, mutating `tool/result`, or blocking execution.

#### Scenario: Runtime host decisions and tools/result observations emit structured bizsim:* records

- **WHEN** `apply(ctx)` runs and triggers a `tools/pre-execute` egress denial, a headless `user-questions/request` batch, a Cockpit `404` response, and a `tools/result` call where the Lead writes `pev/a/iter-1/VALIDATE.md` or runs `bash sleep 5`
- **THEN** `ctx.logger` receives structured `bizsim:egress`, `bizsim:hitl`, `bizsim:cockpit`, and `bizsim:runtime` records, the tool result is unchanged, and zero custom events are appended to the Session

### Requirement: The host half persists redacted bounded host logs via ctx.logger.exporter

When `ctx.logger.exporter` is available and a DSH home log directory is resolved, the host half SHALL register a disposable exporter writing redacted rotating JSONL (`bizsim-host.jsonl` -> `bizsim-host.1.jsonl`) for `bizsim:*` and host `warn`/`error` records, failing soft on write errors and never writing `~/.dsh` when unset.

#### Scenario: Redaction and rotation protect secrets and cap log size

- **WHEN** `bizsim:*` or host `warn` records containing `Bearer` tokens, API keys, or query `?token=` strings exceed `maxBytes`
- **THEN** persisted JSONL masks secret values as `[REDACTED]`, rotates `bizsim-host.jsonl` to `bizsim-host.1.jsonl`, and retains subsequent lines cleanly

#### Scenario: Unwritable log directory or unset home fails soft

- **WHEN** the resolved log directory cannot be written or no home directory is configured
- **THEN** host boot, route handling, and tool execution complete without throwing and without writing under `~/.dsh`

### Requirement: The host half declares its Cordis plugin contract so misconfiguration fails at load

`packages/bizsim-pack/src/index.js` SHALL export a named `name`, a named `Config` that validates the
`bizsim-hitl-answerer` row configuration at Loader time, and the `apply` function, and SHALL NOT export
a default. An unknown key, a wrong-typed value, or a value outside its closed set SHALL fail the load
instead of being silently ignored: `resolveConfig` in `@deepseek-ai/cordis` only rejects a config when
the plugin declares a `Config`, so an undeclared schema accepts anything.

#### Scenario: A wrong-typed row value fails the load

- **WHEN** `cordis.yml` mounts `dsh-bizsim-pack` with `config.credentials.enabled: 'no'`
- **THEN** the Loader rejects the entry with `$.credentials.enabled expected boolean`, and `apply` never runs

#### Scenario: An unknown key fails the load

- **WHEN** the row config carries a key the plugin does not declare, such as `defaultWorkspac`
- **THEN** the Loader rejects the entry and names the offending key

#### Scenario: The declared shape carries the documented configuration

- **WHEN** the row config is empty, or sets `hostLog.logDir`, `credentials.enabled`, or
  `defaultWorkspace.directoryName`
- **THEN** loading succeeds and the value reaches its consumer unchanged

### Requirement: The host half's configuration reaches its consumer under the real Loader

The plugin configuration SHALL be observable through the effects it produces, not only through the YAML
declaration: `defaultWorkspace.directoryName` SHALL select the workspace directory the bootstrap
registers, and `hostLog.logDir` SHALL select where the redacted host JSONL lands.

#### Scenario: Configured values reach the registered workspace and the host log

- **WHEN** the real Loader boots the pack's `cordis.yml` entry with
  `defaultWorkspace.directoryName: 'acme-bsim-workspace'` and `hostLog.logDir: <temp>/logs`
- **THEN** the bootstrap registers `<Documents>/deepseek-harness/acme-bsim-workspace` and a
  `bizsim:*` log record lands in `<temp>/logs/bizsim-host.jsonl`

### Requirement: The host entry survives the Loader's export unwrap

The host module SHALL NOT export `default`, because `Loader.prototype.unwrapExports` collapses a module
with a default export to that default and discards the named `Config`/`inject` bindings.

#### Scenario: The namespace survives unwrapExports

- **WHEN** `Loader.prototype.unwrapExports` receives the host module namespace
- **THEN** it returns that same namespace, `name` equals `bizsim-host`, `Config` stays defined, and
  `apply` stays a function
