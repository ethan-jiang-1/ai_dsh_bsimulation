/**
 * Single declarative registry of all 30 persisted BizSim JSON/JSONL/Host artifacts.
 * Zero `node:*` imports so both repo checks (`checks/gates/pack.ts`) and contract
 * suites can validate registry completeness and template existence.
 */

/** Version field naming convention carried by a persisted artifact. */
export type ArtifactSchemaVersionStyle =
  | 'run_schema_version'
  | 'schema_int'
  | 'schema_string'
  | 'v_int'
  | 'unversioned'

/** Declarative schema metadata for one persisted artifact. */
export interface ArtifactSchemaSpec {
  /** Stable identifier for the artifact schema entry. */
  readonly id: string
  /** Canonical path pattern relative to `<run>`, `<workspace>`, `<case>.tar`, or `$DSH_HOME`. */
  readonly pathPattern: string
  /** Sole writer or owning subsystem. */
  readonly owner: string
  /** Version-field naming style carried by the artifact. */
  readonly versionStyle: ArtifactSchemaVersionStyle
  /** Current version value written by this pack, or `null` when unversioned. */
  readonly currentVersion: number | string | null
  /** Whether the artifact is authoritative (`true`) or derived/log output (`false`). */
  readonly authoritative: boolean
  /** Optional shipped template path relative to `packages/bizsim-pack/`. */
  readonly templateRel?: string | undefined
}

/** Canonical inventory of all 30 persisted JSON/JSONL/Host artifacts. */
export const ARTIFACT_SCHEMA_REGISTRY: readonly ArtifactSchemaSpec[] = [
  { id: 'state', pathPattern: '<run>/state.json', owner: 'bsim', versionStyle: 'run_schema_version', currentVersion: 14, authoritative: true, templateRel: 'scaffold/templates/run/state.json' },
  { id: 'bp-source', pathPattern: '<run>/input/BP.source.json', owner: 'bsim init', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'ingest-manifest', pathPattern: '<run>/input/materials/manifest.json', owner: 'bsim ingest', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'basis-json', pathPattern: '<run>/basis/basis.json', owner: 'lead', versionStyle: 'unversioned', currentVersion: null, authoritative: true },
  { id: 'sources-json', pathPattern: '<run>/basis/sources.json', owner: 'lead/research', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'scenario-model', pathPattern: '<run>/scenarios/model.json', owner: 'lead/bsim calc', versionStyle: 'unversioned', currentVersion: null, authoritative: true },
  { id: 'scenario-timeseries', pathPattern: '<run>/scenarios/timeseries.json', owner: 'lead/bsim calc', versionStyle: 'schema_string', currentVersion: 'bizsim-timeseries/1', authoritative: true },
  { id: 'scenario-funnel-cohort', pathPattern: '<run>/scenarios/funnel-cohort.json', owner: 'lead/bsim calc', versionStyle: 'schema_string', currentVersion: 'bizsim-funnel-cohort/1', authoritative: true },
  { id: 'scenario-inventory-wc', pathPattern: '<run>/scenarios/inventory-wc.json', owner: 'lead/bsim calc', versionStyle: 'schema_string', currentVersion: 'bizsim-inventory-wc/1', authoritative: true },
  { id: 'scenario-pricing-mix', pathPattern: '<run>/scenarios/pricing-mix.json', owner: 'lead/bsim calc', versionStyle: 'schema_string', currentVersion: 'bizsim-pricing-mix/1', authoritative: true },
  { id: 'panel-verdict', pathPattern: '<run>/panel/verdicts/<lens>.json', owner: 'panelist', versionStyle: 'unversioned', currentVersion: null, authoritative: true, templateRel: 'scaffold/templates/run/panel/verdict.template.json' },
  { id: 'decision-brief', pathPattern: '<run>/assessment/DECISION.json', owner: 'lead/bsim brief', versionStyle: 'schema_string', currentVersion: 'decision-brief/1', authoritative: true, templateRel: 'scaffold/templates/run/assessment/DECISION.template.json' },
  { id: 'research-plan', pathPattern: '<run>/research/plan.json', owner: 'bsim research', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'research-results', pathPattern: '<run>/research/results.json', owner: 'bsim research', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'human-answers', pathPattern: '<run>/human/ANSWERS.json', owner: 'human/operator', versionStyle: 'schema_int', currentVersion: 1, authoritative: true, templateRel: 'scaffold/templates/run/human/ANSWERS.example.json' },
  { id: 'present-receipt', pathPattern: '<run>/logs/present.jsonl', owner: 'host hook', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'present-invalidated', pathPattern: '<run>/logs/present.invalidated.json', owner: 'bsim rerun', versionStyle: 'unversioned', currentVersion: null, authoritative: true },
  { id: 'ask-receipt', pathPattern: '<run>/logs/asks.jsonl', owner: 'host hook', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'ask-invalidated', pathPattern: '<run>/logs/asks.invalidated.json', owner: 'bsim rerun', versionStyle: 'unversioned', currentVersion: null, authoritative: true },
  { id: 'session-summary', pathPattern: '<run>/logs/session-summary.json', owner: 'bsim advance', versionStyle: 'schema_int', currentVersion: 1, authoritative: false },
  { id: 'migration-log', pathPattern: '<run>/logs/migration.json', owner: 'bsim adopt/migrate-case', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'run-set-marker', pathPattern: '<ws>/runs/.bizsim.json', owner: 'bsim init', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'run-settings', pathPattern: '<ws>/runs/_run-settings.json', owner: 'cockpit settings', versionStyle: 'v_int', currentVersion: 1, authoritative: true },
  { id: 'archive-sidecar', pathPattern: '<ws>/runs/.archive/<name>.json', owner: 'bsim archive', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'archive-audit', pathPattern: '<ws>/runs/.archive/_audit.jsonl', owner: 'bsim purge', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'export-manifest', pathPattern: '<case>.tar/manifest.json', owner: 'bsim export', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'setup-record', pathPattern: '$DSH_HOME/bizsim/setup.json', owner: 'bsim setup', versionStyle: 'schema_int', currentVersion: 2, authoritative: true },
  { id: 'view-session-mark', pathPattern: '$DSH_HOME/logs/view-sessions/<sid>.json', owner: 'host', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'reset-session-mark', pathPattern: '$DSH_HOME/logs/reset-sessions/<sid>.json', owner: 'host', versionStyle: 'schema_int', currentVersion: 1, authoritative: true },
  { id: 'host-trace-log', pathPattern: '$DSH_HOME/logs/bizsim-host.jsonl', owner: 'host trace', versionStyle: 'unversioned', currentVersion: null, authoritative: false },
]

/**
 * Validate structural integrity of `ARTIFACT_SCHEMA_REGISTRY` (unique IDs, unique path
 * patterns, and version-style/value agreement).
 * @param registry - Registry entries to validate.
 * @returns Human-readable integrity errors (empty when valid).
 */
export function checkArtifactSchemaRegistryIntegrity(
  registry: readonly ArtifactSchemaSpec[] = ARTIFACT_SCHEMA_REGISTRY,
): string[] {
  const errors: string[] = []
  const ids = new Set<string>()
  const paths = new Set<string>()
  for (const spec of registry) {
    if (!spec.id || ids.has(spec.id)) errors.push(`duplicate or empty schema id: "${spec.id}"`)
    ids.add(spec.id)
    if (!spec.pathPattern || paths.has(spec.pathPattern)) errors.push(`duplicate or empty pathPattern: "${spec.pathPattern}"`)
    paths.add(spec.pathPattern)
    if (spec.versionStyle === 'unversioned' && spec.currentVersion !== null) {
      errors.push(`${spec.id}: unversioned artifact must declare currentVersion: null`)
    }
    if (spec.versionStyle !== 'unversioned' && spec.currentVersion === null) {
      errors.push(`${spec.id}: versioned artifact (${spec.versionStyle}) must declare currentVersion`)
    }
    if (spec.versionStyle === 'schema_string' && typeof spec.currentVersion !== 'string') {
      errors.push(`${spec.id}: schema_string requires string currentVersion`)
    }
    if (
      (spec.versionStyle === 'schema_int' || spec.versionStyle === 'v_int' || spec.versionStyle === 'run_schema_version')
      && (typeof spec.currentVersion !== 'number' || !Number.isInteger(spec.currentVersion))
    ) {
      errors.push(`${spec.id}: ${spec.versionStyle} requires integer currentVersion`)
    }
  }
  return errors
}
