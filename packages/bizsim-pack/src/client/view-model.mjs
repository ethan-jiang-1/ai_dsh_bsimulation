// Client module: view-model.js.
// Single derived SessionMode capability matrix and CaseViewModel consumed by
// Brief, Decision Studio, Process, Ambient, and ViewerLock surfaces.

import { askWithRecorded, hasResumablePendingHitl, projectionState } from './helpers.mjs';

export var SESSION_MODES = Object.freeze([
  'blank_intake',
  'live_case',
  'readonly_viewer',
  'readonly_resumable_hitl',
]);

var SESSION_CAPABILITY_MATRIX = Object.freeze({
  blank_intake: Object.freeze({
    mode: 'blank_intake',
    readonly: false,
    lockComposer: false,
    canDraft: true,
    canResumePendingHitl: false,
    showIntakeStrip: true,
  }),
  live_case: Object.freeze({
    mode: 'live_case',
    readonly: false,
    lockComposer: false,
    canDraft: true,
    canResumePendingHitl: false,
    showIntakeStrip: false,
  }),
  readonly_viewer: Object.freeze({
    mode: 'readonly_viewer',
    readonly: true,
    lockComposer: true,
    canDraft: false,
    canResumePendingHitl: false,
    showIntakeStrip: false,
  }),
  readonly_resumable_hitl: Object.freeze({
    mode: 'readonly_resumable_hitl',
    readonly: true,
    lockComposer: true,
    canDraft: false,
    canResumePendingHitl: true,
    showIntakeStrip: false,
  }),
});

export function isRunBoundWorkingDir(workingDirectory, cwd) {
  return typeof workingDirectory === 'string'
    && workingDirectory !== ''
    && Boolean(cwd)
    && workingDirectory !== cwd;
}

export function deriveSessionMode(options) {
  var opts = options && typeof options === 'object' ? options : {};
  var session = opts.session && typeof opts.session === 'object' ? opts.session : null;
  var wd = opts.workingDirectory !== undefined
    ? opts.workingDirectory
    : (session && session.projectionValues ? session.projectionValues.workingDirectory : '');
  var cwd = opts.cwd !== undefined ? opts.cwd : (session ? session.cwd : '');
  var isBlank = Boolean(session && session.blank === true);
  var projection = opts.projection && typeof opts.projection === 'object' ? opts.projection : null;
  var hasProjectionRun = Boolean(projection && projection.run && !projection.error);
  var isReadonly = Boolean(
    opts.readonly
    || (isBlank && (Boolean(opts.isViewed) || isRunBoundWorkingDir(wd, cwd) || hasProjectionRun)),
  );
  if (isReadonly) {
    return hasResumablePendingHitl(projection) ? 'readonly_resumable_hitl' : 'readonly_viewer';
  }
  return isBlank ? 'blank_intake' : 'live_case';
}

export function sessionCapabilities(mode) {
  if (typeof mode === 'string' && Object.prototype.hasOwnProperty.call(SESSION_CAPABILITY_MATRIX, mode)) {
    return SESSION_CAPABILITY_MATRIX[mode];
  }
  return SESSION_CAPABILITY_MATRIX.readonly_viewer;
}

function normalizeErrors(list) {
  return Array.isArray(list) ? list.filter(Boolean) : [];
}

function resolveStatus(opts, viewState, proj, readinessState) {
  if (opts.missingWorkspace) return 'no-workspace';
  if (opts.view && opts.view.loading && !proj) return 'loading';
  if (viewState.kind === 'run-set') return 'run-set';
  if (viewState.kind === 'no-case') return 'no-case';
  if (!proj) return 'error';
  if (proj.legacy) return 'legacy';
  if (!proj.readiness || readinessState === 'not_ready') return 'not_ready';
  return 'ready';
}

export function deriveCaseViewModel(options) {
  var opts = options && typeof options === 'object' ? options : {};
  var view = opts.view || null;
  var proj = opts.p || opts.projection || (view && view.data) || null;
  var processDetail = opts.processDetail || opts.d || null;
  var studioDetail = opts.studioDetail || opts.studio || null;
  var viewState = view ? projectionState(view) : { kind: 'ok', workspace: null };
  var readinessState = proj && proj.readiness && proj.readiness.state ? proj.readiness.state : 'not_ready';
  var status = resolveStatus(opts, viewState, proj, readinessState);
  var mode = deriveSessionMode({
    session: opts.session,
    isViewed: opts.isViewed,
    workingDirectory: opts.workingDirectory,
    cwd: opts.cwd,
    projection: proj,
    readonly: opts.readonly,
  });
  var capabilities = sessionCapabilities(mode);
  var legacy = Boolean(proj && proj.legacy);
  var hasReadiness = Boolean(proj && proj.readiness && proj.readiness.state);
  var canShowRecommendation = Boolean(
    proj && !proj.legacy && (hasReadiness
      ? (readinessState === 'ready' || readinessState === 'ready_with_gaps')
      : Boolean(opts.allowImplicitReadiness)),
  );
  var call = proj && proj.brief && proj.brief.call ? proj.brief.call : null;
  var recommendation = canShowRecommendation && call && call.recommendation ? call.recommendation : null;
  var confidence = canShowRecommendation && call && call.confidence ? call.confidence : null;
  var pendingHitl = proj && proj.ask && proj.ask.hitl && proj.ask.hitl.type ? proj.ask.hitl : null;
  var hasResumableHitl = hasResumablePendingHitl(proj);
  var ask = askWithRecorded((proj && proj.brief) || {}, proj || {});
  var pendingAsk = pendingHitl && pendingHitl.type !== 'blocked' ? askWithRecorded({}, proj || {}) : null;
  var rawConditions = processDetail && Array.isArray(processDetail.conditions) && processDetail.conditions.length
    ? processDetail.conditions
    : (proj && proj.process && Array.isArray(proj.process.conditions) ? proj.process.conditions : []);
  var conditions = rawConditions.filter(Boolean);
  var projErrors = normalizeErrors(proj && proj.errors);
  var procErrors = normalizeErrors(processDetail && processDetail.errors);
  var studioErrors = normalizeErrors(studioDetail && studioDetail.errors);
  return {
    mode: mode,
    capabilities: capabilities,
    status: status,
    viewKind: viewState.kind,
    workspace: viewState.workspace || null,
    readinessState: readinessState,
    legacy: legacy,
    canShowRecommendation: canShowRecommendation,
    recommendation: recommendation,
    confidence: confidence,
    pendingHitl: pendingHitl,
    hasResumableHitl: hasResumableHitl,
    ask: ask,
    pendingAsk: pendingAsk,
    conditions: conditions,
    errors: {
      projection: projErrors,
      process: procErrors,
      studio: studioErrors,
      studioLoad: Boolean(opts.studioError),
    },
    degraded: projErrors.length > 0,
    runPath: proj && proj.run ? proj.run.path : null,
    finalExists: Boolean(proj && proj.final && proj.final.exists === true),
    canDraftInComposer: Boolean(capabilities.canDraft && opts.inputActions && typeof opts.inputActions.setDraft === 'function'),
    canResumeInChat: Boolean(capabilities.canResumePendingHitl && typeof opts.onResumePendingCase === 'function'),
    shouldAutoOpen: Boolean(proj && !(view && view.failure) && (readinessState === 'ready' || readinessState === 'ready_with_gaps' || Boolean(pendingHitl))),
  };
}
