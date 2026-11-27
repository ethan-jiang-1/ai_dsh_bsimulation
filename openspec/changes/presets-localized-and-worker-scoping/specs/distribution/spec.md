# Delta for distribution

## ADDED Requirements

### Requirement: BizSim presets declare non-interleaving order and localized jargon-free descriptions

The five shipped `packages/bizsim-pack/presets/*/preset.patch.yml` manifests SHALL assign `lead` `order: 0` and contiguous trailing orders `91..94` to `analyst`, `critic`, `panelist`, and `validator` so they do not interleave with DSH built-in presets (`1..4`), SHALL provide bilingual English and Chinese `description` text free of internal workflow jargon (`lens`, `kill criteria`, `PLAN`, `hooks`, `VALIDATE`, `PEV`, `verdict`, `work 文件`), and SHALL explicitly label the four worker presets as internal subagents in both languages.

#### Scenario: Composer preset picker renders BizSim presets in zh and en locales

- **WHEN** `presets/*/preset.patch.yml` are validated by `presets.spec.mjs` and assembled into `snapshots/surface/assembled.json`
- **THEN** `lead` has `order: 0`, `analyst`/`critic`/`panelist`/`validator` have contiguous `order` `91..94`, all five descriptions contain English and Chinese without banned internal terms, and all four workers clearly declare internal-subagent framing
