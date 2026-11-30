## ADDED Requirements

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
