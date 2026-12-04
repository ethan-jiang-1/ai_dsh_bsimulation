// Client module: surfaces/tool-views.js.

import { React } from '../react.mjs';
import { DshButton, DshStateDot, DshTag, DshTextShimmer, dshIcon } from '../dsh-primitives.mjs';
import { cwdKey, getCachedProjection, store } from '../store.mjs';
import { cachedStudioVerdicts } from '../studio-store.mjs';
import { text, tr, verdictLabel } from '../style.mjs';
import { subagentChatAddress } from './process.mjs';

export var EXPERT_TOOL_NAMES = ['analyst', 'critic', 'panelist', 'validator'];

var ROLE_ICONS = {
  analyst: 'IconSearchOutlineRegular',
  critic: 'IconWarningOutlineRegular',
  panelist: 'IconUsersOutlineRegular',
  validator: 'IconChecklistOutlineRegular',
};

export function parseToolCallArgs(block) {
  if (!block || typeof block !== 'object') return {};
  if (block.phase === 'preparing') return {};
  var call = 'kind' in block ? block.call : block;
  if (!call || typeof call !== 'object') return {};
  if (call.args && typeof call.args === 'object' && !Array.isArray(call.args)) return call.args;
  if (typeof call.argsRaw !== 'string' || !call.argsRaw.trim()) return {};
  try {
    var parsed = JSON.parse(call.argsRaw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (err) {
    if (err instanceof SyntaxError) return {};
    if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn('bizsim: tool args parse', err);
    return {};
  }
}

export function extractSubagentId(block) {
  if (!block || typeof block !== 'object' || !Array.isArray(block.content)) return null;
  for (var i = 0; i < block.content.length; i += 1) {
    var item = block.content[i];
    if (item && item.type === 'text' && typeof item.text === 'string') {
      var m = item.text.trim().match(/^started (?:background subagent job|subagent) (\S+)$/);
      if (m && m[1]) return m[1];
    }
  }
  return null;
}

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

function cachedPanelistVerdict(props, args) {
  if (props.toolName !== 'panelist') return null;
  var key = cwdKey(props, props.cwd);
  var verdicts = Array.isArray(props.cachedVerdicts)
    ? props.cachedVerdicts
    : (cachedStudioVerdicts(key) || (key && store['process:' + key] && store['process:' + key].data && store['process:' + key].data.verdicts) || null);
  if (!Array.isArray(verdicts) || !verdicts.length) return null;
  var hay = (text(args.description, '') + ' ' + text(args.prompt, '')).toLowerCase();
  for (var i = 0; i < verdicts.length; i += 1) {
    var row = verdicts[i];
    if (row && row.lens && hay.indexOf(String(row.lens).toLowerCase()) !== -1) {
      return row;
    }
  }
  return null;
}

function elapsedLabel(t, block, phase) {
  if (phase !== 'result' || !block || !block.call) return null;
  var endTs = typeof block.time === 'number' ? block.time : null;
  var startTs = typeof block.call.time === 'number' ? block.call.time : null;
  if (endTs === null || startTs === null || endTs < startTs) return null;
  var sec = Math.max(0, (endTs - startTs) / 1000);
  var formatted = sec >= 10 ? String(Math.round(sec)) + 's' : sec.toFixed(1) + 's';
  return tr(t, 'tool.elapsed') + ' ' + formatted;
}

export function ExpertToolCard(props) {
  var t = props.t || function (k) { return k; };
  var toolName = EXPERT_TOOL_NAMES.indexOf(props.toolName) !== -1 ? props.toolName : 'analyst';
  var block = props.block || {};
  var phase = props.phase || ('kind' in block ? 'result' : (block.phase === 'preparing' ? 'preparing' : 'start'));
  var args = parseToolCallArgs(block);
  var childId = phase === 'result' ? extractSubagentId(block) : null;
  var childSession = typeof props.useSessions === 'function'
    ? props.useSessions(function (state) {
      return childId && state && state.byId ? state.byId[childId] : null;
    })
    : null;
  var isRunning = phase === 'preparing' || phase === 'start'
    || Boolean(childSession && (childSession.running === true || childSession.status === 'running' || childSession.status === 'streaming'));
  var isError = phase === 'result' && Boolean(block.isError);
  var dotState = isError ? 'blocked' : (isRunning ? 'active' : 'done');
  var statusKey = isError ? 'tool.status.error' : (isRunning ? 'tool.status.running' : 'tool.status.done');
  var statusLabel = tr(t, statusKey);
  var desc = text(args.description, '');
  var artifactRel = extractArtifactPath(args.prompt);
  var runPath = cachedRunPathOf(props);
  var duration = elapsedLabel(t, block, phase);
  var panelVerdict = cachedPanelistVerdict(props, args);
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
    : React.createElement('div', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'tool.preparing')),
  canInspectChild || canOpenArtifact
    ? React.createElement('div', { className: 'bsim-expert-actions' },
      canInspectChild ? React.createElement(DshButton, {
        variant: 'ghost',
        size: 'sm',
        onClick: function () {
          props.openResource(subagentChatAddress(props.sessionId, childId, 'one-shot'), { preferNewPane: true });
        },
      }, tr(t, 'tool.openSubagent')) : null,
      canOpenArtifact ? React.createElement(DshButton, {
        variant: 'ghost',
        size: 'sm',
        onClick: function () {
          openExpertArtifact(props, artifactRel, runPath);
        },
      }, tr(t, 'tool.openArtifact') + ': ' + artifactRel) : null)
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
