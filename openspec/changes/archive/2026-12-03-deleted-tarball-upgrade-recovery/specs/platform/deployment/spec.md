## MODIFIED Requirements

### Requirement: Doctor reports environment readiness and data inventory

`bsim doctor` SHALL verify read-only home, profile, pack roster/dependency, `@deepseek-ai/dsh-web-app` (`web-surface`), preset `SKILL.md` roots, pack digest, `0600` `.credentials.yaml` (no secret prints), workspace writability, TCP port, and DSH binary. Version upgrades and missing `file:`/`link:` dependency sources (`pack-source`, advising `dsh plugin remove` before upgrade) SHALL warn; tampered digests fail. `doctor --data` SHALL print complete inventory rows.

#### Scenario: Clean setup and --data inventory pass while missing Web surface, skills, or loose credentials fail

- **WHEN** `bsim doctor` and `bsim doctor --data` run on a clean deployment versus one with missing `@deepseek-ai/dsh-web-app`, empty preset `skills/`, tampered digest, or world-readable `.credentials.yaml`
- **THEN** clean setups exit 0 with complete inventory rows (home, credentials, setup record, workspace, run set, sessions, profile, patch, pack, CLI), while each defect exits non-zero naming the failing check without writing or printing secrets

#### Scenario: Missing local tarball dependency source emits a non-fatal upgrade warning

- **WHEN** `bsim doctor` inspects a profile whose `dependencies['dsh-bizsim-pack']` points to a missing `file:` or `link:` target on disk versus an existing local target
- **THEN** the missing target emits a `pack-source` `warning` naming `dsh plugin --profile <profile> remove dsh-bizsim-pack` while keeping `doctor` exit code 0 when runtime checks pass, and the existing target passes `pack-source`
