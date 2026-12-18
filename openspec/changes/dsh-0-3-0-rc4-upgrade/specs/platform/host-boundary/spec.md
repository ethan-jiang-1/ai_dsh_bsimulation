# platform/host-boundary Delta Specification

## ADDED Requirements

### Requirement: The bundle defaults Computer Use off as an overridable base

`packages/bizsim-pack/cordis.patch.yml` SHALL set `- id: ui-cua` with `config.enabled: false` as an overridable composition base, preserving the DSH 0.3.0-rc.2 default while a user profile patch or Settings choice can set `enabled: true`. It SHALL NOT disable the `ui-cua` row or alter the platform provider configuration.

#### Scenario: Composed profile keeps Computer Use off by default

- **WHEN** the BizSim bundle composes over DSH `0.3.0-rc.4` `dsh-base` and `dsh-web-app` (including `web-app/cua.patch.yml`) with no user profile override
- **THEN** `ui-cua.config.enabled` is `false`, the CUA runtime rows do not load, and no BizSim role receives `cua`, `cua_run_code`, or the `computer-use` skill

#### Scenario: A user profile override enables Computer Use

- **WHEN** a user profile patch sets `- id: ui-cua` with `config.enabled: true`
- **THEN** the composed profile uses the user's value while the rest of the BizSim defaults stay unchanged
