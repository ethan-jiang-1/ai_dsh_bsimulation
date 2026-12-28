// Public brief surface; the internals are split by seam so a caller keeps one
// import while schema, readiness, and rendering stay independently testable.
export {
  BRIEF_SCHEMA,
  BRIEF_SCHEMA_VERSION,
  CONFIDENCES,
  CRUX_STATUSES,
  EFFECT_KINDS,
  RECOMMENDATIONS,
  REGION_END,
  REGION_START,
  ROUTE_KINDS,
  SEVERITIES,
  adoptionGuardsRejection,
  assessmentPath,
  briefDigest,
  briefPath,
  dispositionSignature,
  finalPath,
  parseValidatedBrief,
  readBrief,
  validateBrief,
  type DecisionBrief,
  type ParsedBriefRecord,
  type ValidatedBrief,
} from './brief-core.ts'
export { stableStringify } from './value.ts'
export {
  briefStatus,
  judgmentState,
  readiness,
  type ReadinessMissingItem,
  type ReadinessSummary,
} from './brief-readiness.ts'
export { readRegion, regionDigest, renderBriefText, syncFinalSections, writeBrief, type SyncFinalSectionsResult } from './brief-render.ts'
export {
  crossCheckBrief,
  syncBriefFacts,
  type BriefCrossCheckDimension,
  type BriefCrossCheckReport,
  type SyncBriefFactsResult,
} from './brief-crosscheck.ts'
export { decisionRows } from './decisions.ts'
