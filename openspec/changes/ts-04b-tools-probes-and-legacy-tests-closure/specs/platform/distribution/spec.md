# Spec Delta

## MODIFIED Requirements

### Requirement: Release handoff manual and carriers derive volatile facts from one source

`_dist/` SHALL track only `安装手册.md` (tarball gitignored). `pnpm export-dist` SHALL generate `_dist/安装手册.md` from `tools/release/manual-facts.ts` (version, tarball, `engines.dsh`, baseline, SHA-256, profile, port) with zero hardcoded volatile facts. Hand-edited release carriers (`README.md`, `CHANGELOG.md`, `docs/distribution/release.md`) SHALL match the pack version, and README troubleshooting rows SHALL name only valid CLI commands and flags.

#### Scenario: Generated manual, hand-edited carriers, and troubleshooting stay aligned

- **WHEN** `pnpm export-dist` and release verification run after a version change
- **THEN** `_dist/安装手册.md` matches the tarball SHA-256 and manifest facts, hand-edited carriers match the pack version, and any stale digest, version lag, or invalid CLI flag fails verification

### Requirement: Market index validates against the pinned host and matches the manifest

`tsx tools/release/market-index.ts --published-at <seconds>` SHALL generate a format-1 index from the manifest and bilingual `locale/{en,zh}.json` metadata copying `engines.dsh` unchanged and resolving install target `name@version` under the host's `parseMarketIndex`. When `market-index.json` exists in the repository, verification SHALL require it to match the current manifest version and `engines.dsh`; when absent before first publish, verification SHALL accept it.

#### Scenario: Generated index parses under pinned host and stale index fails

- **WHEN** the market index is generated with an integer publish time, or when a committed `market-index.json` lags the manifest version or `engines.dsh`
- **THEN** the generated index parses cleanly in both locales, while a missing `engines.dsh` or stale committed index fails verification
