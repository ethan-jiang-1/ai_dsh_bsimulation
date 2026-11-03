## ADDED Requirements

### Requirement: Doctor reports a preset skill root with no skill file

`bsim doctor` SHALL verify that each installed pack preset's `skills/` directory
resolves to at least one `<skill>/SKILL.md`, at the same
`node_modules/dsh-bizsim-pack/presets/<role>/skills/` path the preset patch
passes to `skill-filesystem`. A skill root that is empty or missing SHALL be a
named `skill-root` error, because the host only warns: the preset mounts, a
session starts, and the agent has no procedures. The check SHALL be read-only.

#### Scenario: A preset with no skill file fails

- **WHEN** the installed pack's `presets/lead/skills/` is missing or holds no
  `<skill>/SKILL.md`
- **THEN** doctor exits non-zero, names `skill-root`, and names the role

#### Scenario: A complete install passes

- **WHEN** every preset's skills directory holds at least one `<skill>/SKILL.md`
- **THEN** the `skill-root` check passes and the other checks are unchanged
