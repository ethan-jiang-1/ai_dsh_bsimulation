# Spec Delta

## ADDED Requirements

### Requirement: The bundle defaults work details to compact

The BizSim bundle SHALL set `ui-chat` `config.transcriptView: compact` as the composition base through DSH's public `ui-chat` config entry, matching `@deepseek-ai/dsh-client-ui-chat`'s volatile `Config` schema. Any profile patch, user Settings choice, or CLI patch SHALL win over that base; the pack SHALL NOT call `setTranscriptView` or write user/profile files, and all four work-details modes SHALL remain selectable.

#### Scenario: Fresh profile defaults to compact while user and profile overrides win

- **WHEN** a profile with no work-details preference loads the pack versus a profile or user setting choosing `detailed`
- **THEN** the conversation page renders completed Turns in compact presentation without the pack writing any setting, while the explicit `detailed` choice persists unchanged

#### Scenario: Upstream ui-chat Config changes shape

- **WHEN** `@deepseek-ai/dsh-client-ui-chat` `Config` gains or renames a field, or one of `collapseTiming`, `performanceUsage`, `linkOpening` loses its schema default
- **THEN** the bundle-default contract test fails and names the wholesale `- id: ui-chat` override for review
