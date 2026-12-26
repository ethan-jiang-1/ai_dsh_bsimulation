## MODIFIED Requirements

### Requirement: Read-only projection exposes middle-state lifecycle, compatibility, blockers, decisions, and breaker metadata

`buildProjection(runDir)` and `GET /bizsim/projection` SHALL stay read-only while emitting `observed_at`, `run.status`, `run.revision`, `simulation.method`, `pack_compat`, `blockers[]`, `candidates`, `research`, `publish`, `lineage`, `decisions[]`, `feedback_notes`, optional `breaker` (`kind`/`gate`/`warning`), `reliability.validation` (`hooks_passed`, `hooks_total`, `findings_by_severity`), and fail-closed `materials` receipts.

#### Scenario: Expanded v9 projection captures middle states and active breaker without writing disk

- **WHEN** `buildProjection()` and `GET /bizsim/projection?run=...&session=...` inspect drifted packs, candidate retries, approved research batches, `FEEDBACK.md` rows, `DECISIONS.md` `call_id` rows, or an active retry breaker
- **THEN** all v9 fields populate deterministically and read-only without mutating case files or elevating `FEEDBACK.md` prose into approvals

#### Scenario: Materials readability receipt projects manifest signals fail-closed and enriches studio sources

- **WHEN** `input/materials/manifest.json` is valid (with `raw_only`, image-only PDF pages, or `bpTruncated`), absent, malformed, or a symlink
- **THEN** valid manifests populate bounded `projection.materials` (omitting `rawRel`) and match `readability`/`notices` onto `StudioSourceItem`, absent manifests return `materials: null` with no errors, malformed subfields land in `errors` (not `readErrors`), and corrupt JSON or symlinks fail closed in `readErrors` with `materials: null`

#### Scenario: Validation reliability exposes hook and finding counts without extra disk reads

- **WHEN** `VALIDATE.md` contains `## Hook results` and `## Findings` (empty or populated), versus absent tables or grammar errors
- **THEN** `reliability.validation` populates `hooks_passed`, `hooks_total`, and `findings_by_severity` read-only, degrading cleanly to `null` (or zeroes for an empty `## Findings` table) without discarding `verdict`
