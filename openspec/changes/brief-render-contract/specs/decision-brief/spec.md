# decision-brief Delta

## ADDED Requirements

### Requirement: The rendered brief names every row field

The renderer SHALL render `against.dissent` from `claim` and
`what_would_resolve` (or `resolved_by`), `against.red_team` from
`failure_mode` and `kill_criterion`, and `change` from `current` and `source`
(or `reason`). It SHALL accept `dissent` as the claim and `criterion` as
red-team text for older briefs, and render `(not stated)` rather than a template
`undefined`. `bsim brief --write` SHALL refuse a region whose rendered field
value is `undefined` or `[object Object]` and write no file.

#### Scenario: A legacy row shape renders

- **WHEN** a valid brief carries `dissent` instead of `claim`, `criterion`
  instead of `failure_mode`/`kill_criterion`, and no `change[].current`
- **THEN** `--write` renders the authored text and explicit "(not stated)"
  gaps, and the region contains no `undefined`

#### Scenario: An unrenderable row is refused

- **WHEN** the rendered region would contain `undefined` or `[object Object]`
- **THEN** `bsim brief --write` refuses with a field-level error and writes no
  file
