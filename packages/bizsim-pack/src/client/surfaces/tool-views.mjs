// Client module: surfaces/tool-views.js.

import { React } from '../react.mjs';
import { DshButton, DshStateDot, DshTag, DshTextShimmer, dshIcon } from '../dsh-primitives.mjs';
import { cwdKey, getCachedProjection, onStoreData, store } from '../store.mjs';
import { cachedStudioVerdicts, onStudioVerdicts } from '../studio-store.mjs';
import { text, tr, verdictLabel } from '../style.mjs';
import { subagentChatAddress } from './process.mjs';

export var EXPERT_TOOL_NAMES = ['analyst', 'critic', 'panelist', 'validator'];

var ROLE_ICONS = {
  analyst: 'IconSearchOutlineRegular',
  critic: 'IconWarningOutlineRegular',
  panelist: 'IconUsersOutlineRegular',
  validator: 'IconChecklistOutlineRegular',
};

function readPartialArgs(args) {
  if (!args || typeof args !== 'object') return null;
  if (typeof args.text !== 'function' && typeof args.value !== 'function') return null;
  var out = {};
  var keys = typeof args.keys === 'function' ? args.keys() : ['description', 'prompt'];
  for (var i = 0; i < keys.length; i += 1) {
    var k = keys[i];
    var str = typeof args.text === 'function' ? args.text(k) : undefined;
    if (str !== undefined) {
      out[k] = str;
    } else if (typeof args.value === 'function') {
      var val = args.value(k);
      if (val !== undefined) out[k] = val;
    }
  }
  return out;
}

export function parseToolCallArgs(block) {
  if (!block || typeof block !== 'object') return {};
  if (block.phase === 'preparing') return {};
  var call = 'kind' in block ? block.call : block;
  var rawArgs = block.args !== undefined ? block.args : (call && call.args);
  var partial = readPartialArgs(rawArgs);
  if (partial && Object.keys(partial).length > 0) return partial;
  if (rawArgs && typeof rawArgs === 'object' && !Array.isArray(rawArgs) && !partial) return rawArgs;
  var argsRaw = call && call.argsRaw;
  if (typeof argsRaw !== 'string' || !argsRaw.trim()) return {};
  try {
    var parsed = JSON.parse(argsRaw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    if (err instanceof SyntaxError) return {};
    if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn('bizsim: tool args parse', err);
    return {};
  }
}

function extractSubagentReceipt(block) {
  if (!block || typeof block !== 'object') return null;
  if (block.meta && typeof block.meta.subagentId === 'string' && block.meta.subagentId.trim()) {
    return { ref: block.meta.subagentId.trim(), kind: 'id' };
  }
  if (block.meta && typeof block.meta.name === 'string' && block.meta.name.trim()) {
    return { ref: block.meta.name.trim(), kind: 'name' };
  }
  if (!Array.isArray(block.content)) return null;
  for (var i = 0; i < block.content.length; i += 1) {
    var item = block.content[i];
    if (item && item.type === 'text' && typeof item.text === 'string') {
      var trimmed = item.text.trim();
      var legacyMatch = trimmed.match(/^started background subagent job (\S+)$/);
      if (legacyMatch && legacyMatch[1]) return { ref: legacyMatch[1], kind: 'id' };
      var namedMatch = trimmed.match(/^started subagent (\S+)$/);
      if (namedMatch && namedMatch[1]) return { ref: namedMatch[1], kind: 'name' };
    }
  }
  return null;
}

export function extractSubagentRef(block) {
  var receipt = extractSubagentReceipt(block);
  return receipt ? receipt.ref : null;
}

/** Backwards-compatible alias kept for existing callers and contract tests. */
export var extractSubagentId = extractSubagentRef;

var ARTIFACT_RE = /\b((?:frame|basis|research|scenarios|candidates|panel|assessment|decisions|deliverables)\/[A-Za-z0-9._/-]+\.(?:md|json|txt))\b/;

export function extractArtifactPath(prompt) {
  if (typeof prompt !== 'string' || !prompt) return null;
  var m = prompt.match(ARTIFACT_RE);
  if (!m || !m[1]) return null;
  var rel = m[1];
  if (rel.indexOf('..') !== -1 || rel.indexOf('\\') !== -1 || rel.indexOf('://') !== -1 || rel.charAt(0) === '/') {
    return null;
  }
  return rel;
}

var ARTIFACT_PREFIX_KEYS = [
  ['panel/verdicts/', 'tool.artifact.verdict'],
  ['basis/', 'tool.artifact.basis'],
  ['scenarios/', 'tool.artifact.scenarios'],
  ['assessment/', 'tool.artifact.assessment'],
  ['panel/', 'tool.artifact.panel'],
  ['deliverables/', 'tool.artifact.deliverables'],
  ['candidates/', 'tool.artifact.candidates'],
  ['decisions/', 'tool.artifact.decisions'],
  ['research/', 'tool.artifact.research'],
  ['frame/', 'tool.artifact.frame'],
];

export function artifactLabelKey(rel) {
  if (typeof rel !== 'string' || !rel) return 'tool.openArtifact';
  for (var i = 0; i < ARTIFACT_PREFIX_KEYS.length; i += 1) {
    if (rel.indexOf(ARTIFACT_PREFIX_KEYS[i][0]) === 0) return ARTIFACT_PREFIX_KEYS[i][1];
  }
  return 'tool.openArtifact';
}

function cachedRunPathOf(props) {
  if (props && typeof props.runPath === 'string' && props.runPath) return props.runPath.replace(/\/+$/, '');
  var passive = props && props.sessionId ? getCachedProjection(props.sessionId) : null;
  if (passive && passive.data && passive.data.run && typeof passive.data.run.path === 'string' && passive.data.run.path) {
    return passive.data.run.path.replace(/\/+$/, '');
  }
  var key = cwdKey(props, props && props.cwd);
  var entry = key && store[key];
  if (entry && entry.data && entry.data.run && typeof entry.data.run.path === 'string' && entry.data.run.path) {
    return entry.data.run.path.replace(/\/+$/, '');
  }
  return '';
}

function openExpertArtifact(props, artifactRel, runPath) {
  if (props.sessionId && runPath && typeof props.openDocument === 'function') {
    if (props.openDocument(props.sessionId, runPath, artifactRel)) return;
  }
  if (typeof props.openFile !== 'function') return;
  props.openFile(runPath ? runPath + '/' + artifactRel : artifactRel);
}

function verdictTone(verdict) {
  if (verdict === 'support' || verdict === 'strong_support') return 'success';
  if (verdict === 'oppose' || verdict === 'strong_oppose') return 'danger';
  if (verdict === 'conditional') return 'warn';
  return 'neutral';
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function matchVerdictByPath(verdicts, prompt) {
  if (typeof prompt !== 'string' || !prompt) return null;
  var match = prompt.match(/\bpanel\/verdicts\/([A-Za-z0-9._-]+)\.json\b/i);
  if (!match || !match[1]) return null;
  var target = match[1].toLowerCase();
  for (var i = 0; i < verdicts.length; i += 1) {
    var row = verdicts[i];
    if (row && row.lens && String(row.lens).toLowerCase() === target) return row;
  }
  return null;
}

function matchVerdictByWordBoundary(verdicts, source) {
  if (typeof source !== 'string' || !source) return null;
  var sorted = verdicts.slice().sort(function (a, b) {
    return String((b && b.lens) || '').length - String((a && a.lens) || '').length;
  });
  for (var i = 0; i < sorted.length; i += 1) {
    var row = sorted[i];
    if (!row || !row.lens) continue;
    var re = new RegExp('(?:^|[^a-z0-9_])' + escapeRegex(String(row.lens)) + '(?:$|[^a-z0-9_])', 'i');
    if (re.test(source)) return row;
  }
  return null;
}

function cachedPanelistVerdict(props, args) {
  if (props.toolName !== 'panelist') return null;
  var key = cwdKey(props, props.cwd);
  var verdicts = Array.isArray(props.cachedVerdicts)
    ? props.cachedVerdicts
    : (cachedStudioVerdicts(key) || null);
  if (!Array.isArray(verdicts) || !verdicts.length) return null;
  return matchVerdictByPath(verdicts, args.prompt)
    || matchVerdictByWordBoundary(verdicts, text(args.description, ''))
    || matchVerdictByWordBoundary(verdicts, text(args.prompt, ''));
}

function elapsedLabel(t, block, phase) {
  if (phase !== 'result' || !block) return null;
  var endTs = typeof block.time === 'number' ? block.time : null;
  var startTs = typeof block.callTime === 'number'
    ? block.callTime
    : (block.call && typeof block.call.time === 'number' ? block.call.time : null);
  if (endTs === null || startTs === null || endTs < startTs) return null;
  var sec = Math.max(0, (endTs - startTs) / 1000);
  var formatted = sec >= 10 ? String(Math.round(sec)) + 's' : sec.toFixed(1) + 's';
  return tr(t, 'tool.elapsed') + ' ' + formatted;
}

export function ExpertToolCard(props) {
  var t = props.t || function (k) { return k; };
  var toolName = EXPERT_TOOL_NAMES.indexOf(props.toolName) !== -1 ? props.toolName : 'analyst';
  var cacheKey = cwdKey(props, props && props.cwd);
  if (typeof React.useState === 'function' && typeof React.useEffect === 'function') {
    var setCacheTick = React.useState(0)[1];
    React.useEffect(function () {
      if (!cacheKey) return undefined;
      var bumpTick = function (changedKey) {
        if (changedKey === cacheKey) setCacheTick(function (v) { return v + 1; });
      };
      var offData = onStoreData(bumpTick);
      var offVerdicts = toolName === 'panelist' ? onStudioVerdicts(bumpTick) : function () {};
      return function () {
        offData();
        offVerdicts();
      };
    }, [cacheKey, toolName]);
  }
  var block = props.block || {};
  var phase = props.phase || ('kind' in block ? 'result' : (block.phase === 'preparing' ? 'preparing' : 'start'));
  var args = parseToolCallArgs(block);
  var receipt = phase === 'result' ? extractSubagentReceipt(block) : null;
  var childRef = receipt ? receipt.ref : null;
  var hasExplicitShortName = Boolean(block.meta && typeof block.meta.name === 'string' && block.meta.name.trim());
  var hasRuntimeHooks = typeof props.useSessions === 'function' || typeof props.useProjection === 'function';
  var liveCatalog = typeof props.useProjection === 'function'
    ? props.useProjection('subagentCatalog')
    : undefined;
  var resolveFromCatalog = function (catalog, byId) {
    var entry = childRef && Array.isArray(catalog)
      ? catalog.find(function (item) {
        return item && (item.id === childRef || (typeof item.name === 'string' && item.name === childRef));
      }) || null
      : null;
    var isExternal = Boolean(entry && entry.mode === 'external');
    if (isExternal) return { child: null, resolvedId: null, catalogMode: entry.mode };
    if (entry && typeof entry.id === 'string' && entry.id) {
      return { child: byId ? (byId[entry.id] || null) : null, resolvedId: entry.id, catalogMode: entry.mode };
    }
    var knownById = Boolean(childRef && byId && byId[childRef]);
    var allowDirectFallback = !hasExplicitShortName && (
      (receipt && receipt.kind === 'id')
      || knownById
      || !hasRuntimeHooks
    );
    var resolvedId = allowDirectFallback ? childRef : null;
    return {
      child: resolvedId && byId ? (byId[resolvedId] || null) : null,
      resolvedId: resolvedId,
      catalogMode: null,
    };
  };
  var sessionInfo = typeof props.useSessions === 'function'
    ? props.useSessions(function (state) {
      var sessionsCatalog = props.sessionId && state && state.projectionsBySession
        && state.projectionsBySession[props.sessionId]
        && state.projectionsBySession[props.sessionId].values
        ? state.projectionsBySession[props.sessionId].values.subagentCatalog
        : null;
      var catalog = Array.isArray(liveCatalog) && liveCatalog.length > 0 ? liveCatalog : sessionsCatalog;
      return resolveFromCatalog(catalog, state && state.byId ? state.byId : null);
    })
    : resolveFromCatalog(Array.isArray(liveCatalog) ? liveCatalog : null, null);
  var childId = sessionInfo ? sessionInfo.resolvedId : null;
  var childSession = sessionInfo && sessionInfo.child;
  var childStatus = typeof props.useSessionStatus === 'function'
    ? props.useSessionStatus(function (statuses) {
      if (!childId || !statuses) return null;
      return typeof statuses.get === 'function' ? (statuses.get(childId) || null) : (statuses[childId] || null);
    })
    : null;
  var isError = phase === 'result' && Boolean(block.isError);
  var hasStatusRunning = Boolean(childStatus && typeof childStatus.running === 'boolean');
  var childRunning = !isError && Boolean(
    hasStatusRunning
      ? childStatus.running
      : (childSession && (childSession.running === true || childSession.status === 'running' || childSession.status === 'streaming'))
  );
  var isRunning = !isError && (phase === 'preparing' || phase === 'start' || childRunning);
  var dotState = isError ? 'blocked' : (isRunning ? 'active' : 'done');
  var statusKey = isError ? 'tool.status.error' : (isRunning ? 'tool.status.running' : 'tool.status.done');
  var statusLabel = tr(t, statusKey);
  var desc = text(args.description, '');
  var artifactRel = extractArtifactPath(args.prompt);
  var runPath = cachedRunPathOf(props);
  var duration = elapsedLabel(t, block, phase);
  var panelVerdict = cachedPanelistVerdict(props, args);
  var childMode = (sessionInfo && sessionInfo.catalogMode)
    || (block.meta && block.meta.mode)
    || (childSession && childSession.subagent && childSession.subagent.address && childSession.subagent.address.mode)
    || 'continuable';
  var canInspectChild = Boolean(childId && props.sessionId && typeof props.openResource === 'function');
  var canOpenArtifact = Boolean(artifactRel && (typeof props.openFile === 'function' || (typeof props.openDocument === 'function' && runPath && props.sessionId)));

  return React.createElement('div', {
    className: 'bsim-expert-card' + (isError ? ' bsim-expert-card--error' : ''),
    'data-expert-role': toolName,
  },
  React.createElement('div', { className: 'bsim-expert-head' },
    React.createElement('span', { className: 'bsim-expert-role' },
      React.createElement(DshStateDot, { state: dotState, size: 7 }),
      dshIcon(ROLE_ICONS[toolName], { size: 14 }),
      React.createElement(DshTag, { tone: isError ? 'danger' : (toolName === 'critic' ? 'warn' : 'info') }, tr(t, 'tool.role.' + toolName)),
      React.createElement(DshTextShimmer, { active: isRunning, className: 'bsim-expert-status' }, statusLabel),
      duration ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, duration) : null),
    panelVerdict && panelVerdict.verdict
      ? React.createElement(DshTag, { tone: verdictTone(panelVerdict.verdict) }, verdictLabel(t, panelVerdict.verdict))
      : null),
  desc
    ? React.createElement('div', { className: 'bsim-expert-desc' }, desc)
    : (phase === 'preparing' || (phase === 'start' && !isError)
      ? React.createElement('div', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'tool.preparing'))
      : null),
  canInspectChild || canOpenArtifact
    ? React.createElement('div', { className: 'bsim-expert-actions' },
      canInspectChild ? React.createElement(DshButton, {
        variant: 'ghost',
        size: 'sm',
        onClick: function () {
          props.openResource(subagentChatAddress(props.sessionId, childId, childMode), { preferNewPane: true });
        },
      }, tr(t, 'tool.openSubagent')) : null,
      canOpenArtifact ? React.createElement(DshButton, {
        variant: 'ghost',
        size: 'sm',
        title: artifactRel,
        onClick: function () {
          openExpertArtifact(props, artifactRel, runPath);
        },
      }, tr(t, artifactLabelKey(artifactRel))) : null)
    : null);
}

export function registerExpertToolViews(ctx, deps) {
  EXPERT_TOOL_NAMES.forEach(function (roleName) {
    ctx.effect(function () {
      return ctx.slots.inject('tool.call.toolview', function () {
        return ctx.slots.register({
          name: 'tool.call.toolview',
          key: roleName,
          locale: deps.ns,
        }, function (props) {
          return React.createElement(ExpertToolCard, Object.assign({}, props, {
            t: deps.t,
            toolName: props.toolName || roleName,
            openResource: deps.openResource,
            openDocument: deps.openDocument,
          }));
        });
      });
    }, 'bizsim: toolview ' + roleName);
  });
}
