# Spec Delta — deployment

## ADDED Requirements

### Requirement: Setup verifies the profile dependency and preset skills

`bsim setup` SHALL verify, before writing the deployment record, that the
selected profile manifest has `dsh-bizsim-pack` as an own `dependencies` entry
and that every installed preset role has at least one `SKILL.md` under
`presets/<role>/skills/`. A missing dependency or an empty/missing preset skill
root SHALL fail setup with the missing fact named, and setup SHALL write no
record. A normal install SHALL write the same record as before.

#### Scenario: A missing dependency

- **WHEN** the profile lists the pack in `dsh.profile.bundles` but its
  `dependencies` has no `dsh-bizsim-pack`
- **THEN** setup exits non-zero, names the missing dependency, and writes no
  setup record

#### Scenario: A missing preset skill root

- **WHEN** the installed pack has no `presets/` tree or a role with no `SKILL.md`
  under `skills/`
- **THEN** setup exits non-zero before writing, names the empty preset root, and
  writes no record

#### Scenario: A normal layer

- **WHEN** the profile dependency and every preset skill root are present
- **THEN** setup writes the record, and doctor keeps its read-only
  `pack-dependency` and `skill-root` checks
