# Delta for platform/host-boundary

## ADDED Requirements

### Requirement: The bundle defaults the agent preset to lead

The BizSim bundle SHALL set `agent-preset-registry` `config.default: lead` as the composition base through DSH's public `agent-preset-registry` config entry, matching `@deepseek-ai/dsh-agent-preset-registry`'s `Config` schema (`['default', 'selectedDefault']`). Any profile patch, user Settings `selectedDefault`, or CLI patch SHALL win over that base; the pack SHALL NOT write user/profile patch files from the client or setup, and all host and subagent presets SHALL remain registered.

#### Scenario: Fresh profile defaults to lead while user and profile overrides win

- **WHEN** a profile with no agent-preset preference loads the pack versus a profile patch or user Settings choosing `standard`
- **THEN** the fresh profile resolves `default: lead` with all host and subagent presets still registered, while an explicit `standard` profile patch or `selectedDefault` persists unchanged

#### Scenario: Upstream AgentPresetRegistry Config changes shape

- **WHEN** `@deepseek-ai/dsh-agent-preset-registry` `Config` gains or renames a field or removes volatility on `selectedDefault`
- **THEN** the agent-preset-default contract test fails and names the wholesale `- id: agent-preset-registry` override for review
