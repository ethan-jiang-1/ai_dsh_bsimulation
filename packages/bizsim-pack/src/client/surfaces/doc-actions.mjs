// Client module: surfaces/doc-actions.js.

import { React } from '../react.mjs';
import { DshButton, dshIcon, dshWriteClipboard } from '../dsh-primitives.mjs';
import { KIND } from '../constants.mjs';
import { store } from '../store.mjs';
import { tr } from '../style.mjs';

var CASE_PATH_RE = /([/\\]runs[/\\]case-[^/\\]+)[/\\]/;
var FINAL_RE = /[/\\]deliverables[/\\]FINAL\.md$/i;

export function matchCaseDocPath(absolutePath) {
  if (typeof absolutePath !== 'string' || !absolutePath) return null;
  var m = absolutePath.match(CASE_PATH_RE);
  if (!m) return null;
  var idx = absolutePath.indexOf(m[0]);
  if (idx < 0) return null;
  var runRoot = absolutePath.slice(0, idx + m[1].length);
  return {
    runRoot: runRoot,
    isFinal: FINAL_RE.test(absolutePath),
  };
}

function cachedBriefText(t) {
  var keys = Object.keys(store);
  for (var i = 0; i < keys.length; i += 1) {
    var entry = store[keys[i]];
    var p = entry && entry.data;
    if (p && p.brief && p.brief.call) {
      return [
        p.run && p.run.id ? p.run.id : '',
        p.brief.call.recommendation || '',
        p.brief.call.confidence_reason || '',
      ].filter(Boolean).join('\n');
    }
  }
  return tr(t, 'docActions.emptyFinal');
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

function readFinalOnePager(runRoot, t) {
  if (typeof fetch !== 'function') return Promise.resolve(cachedBriefText(t));
  return fetch('/bizsim/final?run=' + encodeURIComponent(runRoot), { cache: 'no-store' })
    .then(function (response) {
      if (!response.ok) throw new Error('final HTTP ' + response.status);
      return response.text();
    })
    .then(function (raw) {
      var trimmed = typeof raw === 'string' ? raw.trim() : '';
      if (!trimmed) return cachedBriefText(t);
      var obj = trimmed.charAt(0) === '{' ? parseFinalJson(raw) : null;
      if (obj) {
        if (typeof obj.content === 'string') return obj.content;
        if (typeof obj.markdown === 'string') return obj.markdown;
        if (typeof obj.text === 'string') return obj.text;
      }
      return raw;
    })
    .catch(function (err) {
      if (typeof console !== 'undefined' && typeof console.warn === 'function') {
        console.warn('bizsim: final read fallback', err);
      }
      return cachedBriefText(t);
    });
}

export function CaseDocActions(props) {
  var t = props.t || function (k) { return k; };
  var statusState = React.useState('idle');
  var copyStatus = statusState[0];
  var setCopyStatus = statusState[1];
  var matched = matchCaseDocPath(props && props.absolutePath);
  if (!matched) return null;
  var runRoot = matched.runRoot;

  var copyOnePager = function () {
    readFinalOnePager(runRoot, t)
      .then(function (body) { return dshWriteClipboard(body); })
      .then(function (ok) { setCopyStatus(ok ? 'copied' : 'failed'); });
  };

  return React.createElement('span', { className: 'bsim-doc-actions-bar' },
    props.sidebarRight && typeof props.sidebarRight.openTab === 'function'
      ? React.createElement(DshButton, {
        variant: 'ghost',
        size: 'sm',
        title: tr(t, 'docActions.backToBriefTitle'),
        'aria-label': tr(t, 'docActions.backToBriefTitle'),
        onClick: function () {
          props.sidebarRight.openTab(KIND, { params: { section: 'brief' } });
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
      tr(t, copyStatus === 'copied' ? 'docActions.copied' : (copyStatus === 'failed' ? 'docActions.copyFailed' : 'docActions.copyFinal')))
      : null);
}
