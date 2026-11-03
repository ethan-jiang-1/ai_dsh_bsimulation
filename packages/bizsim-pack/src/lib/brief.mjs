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
  assessmentPath,
  briefDigest,
  briefPath,
  dispositionSignature,
  finalPath,
  readBrief,
  validateBrief,
} from './brief-core.mjs';
export { stableStringify } from './value.mjs';
export { briefStatus, judgmentState, readiness } from './brief-readiness.mjs';
export { readRegion, regionDigest, renderBriefText, writeBrief } from './brief-render.mjs';
export { decisionRows } from './decisions.mjs';
