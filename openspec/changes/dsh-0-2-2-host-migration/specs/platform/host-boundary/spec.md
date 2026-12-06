# platform/host-boundary Delta Specification

## MODIFIED Requirements

### Requirement: The bundle defaults work details to compact

The BizSim bundle SHALL set `ui-chat` `config.transcriptView: compact` and `config.performanceUsage: compact` as an overridable base matching `@deepseek-ai/dsh-client-ui-chat`'s five-key volatile `Config` schema (`foldedReplies` included). Profile patches, Settings choices, or CLI patches SHALL win; the pack SHALL NOT call `setTranscriptView` or write user/profile files, and all modes SHALL remain selectable.

#### Scenario: Fresh profile defaults to compact while user and profile overrides win

- **WHEN** a profile with no work-details or performance-usage preference loads the pack versus a profile or user setting choosing `detailed`
- **THEN** the conversation page defaults to `transcriptView: compact` and `performanceUsage: compact` without the pack writing any setting, while an explicit `detailed` choice persists unchanged

#### Scenario: Upstream ui-chat Config changes shape

- **WHEN** `@deepseek-ai/dsh-client-ui-chat` `Config` gains or renames a field, or one of `collapseTiming`, `foldedReplies`, `linkOpening` loses its schema default
- **THEN** the bundle-default contract test fails and names the wholesale `- id: ui-chat` override for review

## ADDED Requirements

### Requirement: The bundle purifies host-level Office skills, Team UI, and official home brand canvas as overridable bases

`packages/bizsim-pack/cordis.patch.yml` SHALL disable host-plane `skill-office`, `ui-agent-team`, and `ui-brand-official` as overridable bundle bases (preserving role skill isolation, fixed subagent orchestration, and BizSim's branded blank hero) while following DSH `0.2.2`'s default-off `fs-observation-policy` without counter-overriding it.

#### Scenario: Composed profile isolates skill-office, ui-agent-team, and ui-brand-official while staying profile-overridable

- **WHEN** the BizSim bundle composes over DSH `0.2.2` `dsh-base` and `dsh-web-app` with and without a user profile override setting `disabled: false`
- **THEN** `skill-office`, `ui-agent-team`, and `ui-brand-official` resolve `disabled: true` by default, `fs-observation-policy` keeps the host default `disabled: true`, and a user profile patch override wins cleanly
