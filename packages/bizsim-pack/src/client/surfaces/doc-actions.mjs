// Client module: surfaces/doc-actions.js.

import { React } from '../react.mjs';
import { DshButton, dshIcon, dshWriteClipboard } from '../dsh-primitives.mjs';
import { openCockpitTab } from '../helpers.mjs';
import { normalizePath, store } from '../store.mjs';
import { tr } from '../style.mjs';

var CASE_PATH_RE = /^((?:[\s\S]*[/\\])?runs[/\\](?![._])[^/\\]+)[/\\]/;
var FINAL_RE = /[/\\]deliverables[/\\]FINAL\.md$/i;

export function matchCaseDocPath(absolutePath) {
  if (typeof absolutePath !== 'string' || !absolutePath) return null;
  var m = absolutePath.match(CASE_PATH_RE);
  if (!m) return null;
  return {
    runRoot: m[1],
    isFinal: FINAL_RE.test(absolutePath),
  };
}

function normalizeRunKey(value) {
  if (typeof value !== 'string' || value === '') return null;
  return normalizePath(value.replace(/\\/g, '/'));
}

function cachedBriefText(runRoot) {
  var target = normalizeRunKey(runRoot);
  if (!target) return null;
  var keys = Object.keys(store);
  for (var i = 0; i < keys.length; i += 1) {
    var key = keys[i];
    var entry = store[key];
    var p = entry && entry.data;
    if (!p || !p.brief || !p.brief.call) continue;
    var runPath = normalizeRunKey(p.run && p.run.path);
    var keyPath = /^session:/.test(key) ? null : normalizeRunKey(key);
    if (runPath !== target && keyPath !== target) continue;
    var summary = [
      p.run && p.run.id ? p.run.id : '',
      p.brief.call.recommendation || '',
      p.brief.call.confidence_reason || '',
    ].filter(Boolean).join('\n');
    if (summary) return summary;
  }
  return null;
}

function parseFinalJson(raw) {
  try {
    var val = JSON.parse(raw);
    if (!val || typeof val !== 'object' || Array.isArray(val)) return null;
    return val;
  } catch (err) {
    if (err instanceof SyntaxError) return null;
    if (typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn('bizsim: final json parse', err);
    }
    return null;
  }
}

function cachedFallbackResult(runRoot) {
  var fallback = cachedBriefText(runRoot);
  return fallback ? { status: 'ok', text: fallback } : { status: 'empty', text: null };
}

function readFinalOnePager(runRoot) {
  if (typeof fetch !== 'function') return Promise.resolve(cachedFallbackResult(runRoot));
  return fetch('/bizsim/final?run=' + encodeURIComponent(runRoot), { cache: 'no-store' })
    .then(function (response) {
      if (response.status === 404) return cachedFallbackResult(runRoot);
      if (!response.ok) return { status: 'failed', text: null };
      return response.text().then(function (raw) {
        var trimmed = typeof raw === 'string' ? raw.trim() : '';
        if (!trimmed) return cachedFallbackResult(runRoot);
        var obj = trimmed.charAt(0) === '{' ? parseFinalJson(raw) : null;
        if (obj) {
          if (obj.error || obj.code) return { status: 'failed', text: null };
          if (typeof obj.content === 'string') return obj.content.trim() ? { status: 'ok', text: obj.content } : cachedFallbackResult(runRoot);
          if (typeof obj.markdown === 'string') return obj.markdown.trim() ? { status: 'ok', text: obj.markdown } : cachedFallbackResult(runRoot);
          if (typeof obj.text === 'string') return obj.text.trim() ? { status: 'ok', text: obj.text } : cachedFallbackResult(runRoot);
        }
        return { status: 'ok', text: raw };
      });
    })
    .catch(function (err) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('bizsim: final read failed', err);
      }
      return { status: 'failed', text: null };
    });
}

export function CaseDocActions(props) {
  var t = props.t || function (k) { return k; };
  var statusState = React.useState({ runRoot: null, status: 'idle' });
  var setStatusState = statusState[1];
  var matched = matchCaseDocPath(props && props.absolutePath);
  if (!matched) return null;
  var runRoot = matched.runRoot;
  var copyStatus = statusState[0] && statusState[0].runRoot === runRoot ? statusState[0].status : 'idle';

  var copyOnePager = function () {
    readFinalOnePager(runRoot)
      .then(function (res) {
        if (!res || res.status === 'failed') {
          setStatusState({ runRoot: runRoot, status: 'failed' });
          return;
        }
        if (res.status !== 'ok' || !res.text) {
          setStatusState({ runRoot: runRoot, status: 'empty' });
          return;
        }
        return Promise.resolve(dshWriteClipboard(res.text)).then(function (ok) {
          setStatusState({ runRoot: runRoot, status: ok ? 'copied' : 'failed' });
        });
      });
  };

  var copyLabelKey = copyStatus === 'copied'
    ? 'docActions.copied'
    : (copyStatus === 'empty'
      ? 'docActions.emptyFinal'
      : (copyStatus === 'failed' ? 'docActions.copyFailed' : 'docActions.copyFinal'));

  return React.createElement('span', { className: 'bsim-doc-actions-bar' },
    props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
      ? React.createElement(DshButton, {
        variant: 'ghost',
        size: 'sm',
        title: tr(t, 'docActions.backToBriefTitle'),
        'aria-label': tr(t, 'docActions.backToBriefTitle'),
        onClick: function () {
          openCockpitTab(props.sidebarRight, 'brief');
        },
      }, tr(t, 'docActions.backToBrief'))
      : null,
    matched.isFinal
      ? React.createElement(DshButton, {
        variant: 'ghost',
        size: 'sm',
        title: tr(t, 'docActions.copyFinalTitle'),
        'aria-label': tr(t, 'docActions.copyFinalTitle'),
        onClick: copyOnePager,
      },
      dshIcon('IconCopyOutlineRegular', { size: 13 }),
      tr(t, copyLabelKey))
      : null);
}
