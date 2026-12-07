// Client module: surfaces/doc-actions.js.

import { React } from '../react.mjs';
import { DshButton, DshMenuSurface, dshIcon, dshWriteClipboard, usePopoverDismiss } from '../dsh-primitives.mjs';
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
  return fetch('bizsim/final?run=' + encodeURIComponent(runRoot), { cache: 'no-store' })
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

function resolveHeaderElement(node) {
  var cur = node && node.parentElement ? node.parentElement : null;
  while (cur) {
    var disp = typeof getComputedStyle === 'function'
      ? (getComputedStyle(cur) && getComputedStyle(cur).display) || ''
      : (cur.style && cur.style.display) || '';
    if (disp !== 'contents') return cur;
    cur = cur.parentElement || null;
  }
  return null;
}

function isCompactHeaderViewport(headerEl) {
  if (headerEl && typeof headerEl.clientWidth === 'number' && headerEl.clientWidth > 0 && headerEl.clientWidth < 300) {
    return true;
  }
  return typeof window !== 'undefined' && typeof window.innerWidth === 'number' && window.innerWidth > 0 && window.innerWidth <= 480;
}

export function CaseDocActions(props) {
  var t = props.t || function (k) { return k; };
  var statusState = React.useState({ runRoot: null, status: 'idle' });
  var setStatusState = statusState[1];
  var compactState = typeof React.useState === 'function'
    ? React.useState(function () { return isCompactHeaderViewport(null); })
    : [isCompactHeaderViewport(null), function () {}];
  var compact = compactState[0];
  var setCompact = compactState[1];
  var menuState = typeof React.useState === 'function' ? React.useState(false) : [false, function () {}];
  var openMenu = menuState[0];
  var setOpenMenu = menuState[1];
  var alignStartState = typeof React.useState === 'function' ? React.useState(false) : [false, function () {}];
  var alignMenuStart = alignStartState[0];
  var setAlignMenuStart = alignStartState[1];
  var barRef = typeof React.useRef === 'function' ? React.useRef(null) : { current: null };
  var triggerRef = typeof React.useRef === 'function' ? React.useRef(null) : { current: null };
  var matched = matchCaseDocPath(props && props.absolutePath);
  if (typeof usePopoverDismiss === 'function') {
    usePopoverDismiss(openMenu, function () { setOpenMenu(false); }, barRef, triggerRef);
  }
  var shouldAlignMenuStart = function () {
    if (!barRef.current || typeof barRef.current.getBoundingClientRect !== 'function') return false;
    var rect = barRef.current.getBoundingClientRect();
    var vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0;
    if (!rect || vw <= 0) return false;
    var menuEl = typeof barRef.current.querySelector === 'function' ? barRef.current.querySelector('.bsim-doc-actions-menu') : null;
    var menuWidth = (menuEl && typeof menuEl.getBoundingClientRect === 'function' ? menuEl.getBoundingClientRect().width : 0) || 210;
    return rect.right - menuWidth < 8 && rect.left + menuWidth <= vw - 8;
  };
  if (typeof React.useEffect === 'function') {
    React.useEffect(function () {
      if (openMenu) setAlignMenuStart(shouldAlignMenuStart());
    }, [openMenu]);
  }
  if (typeof React.useEffect === 'function') {
    React.useEffect(function () {
      var update = function () {
        var header = resolveHeaderElement(barRef.current);
        setCompact(isCompactHeaderViewport(header));
      };
      update();
      var observer = null;
      var header = resolveHeaderElement(barRef.current);
      if (header && typeof ResizeObserver === 'function') {
        observer = new ResizeObserver(update);
        observer.observe(header);
      }
      if (typeof window !== 'undefined' && typeof window.addEventListener === 'function') {
        window.addEventListener('resize', update);
      }
      return function () {
        if (observer && typeof observer.disconnect === 'function') observer.disconnect();
        if (typeof window !== 'undefined' && typeof window.removeEventListener === 'function') {
          window.removeEventListener('resize', update);
        }
      };
    }, []);
  }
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

  var canBackToBrief = Boolean(props.sidebarRight && typeof props.sidebarRight.openTab === 'function');
  var hasCopyAction = Boolean(matched.isFinal);
  var actionCount = (canBackToBrief ? 1 : 0) + (hasCopyAction ? 1 : 0);

  if (compact && actionCount > 1) {
    var focusTrigger = function () {
      if (triggerRef.current && typeof triggerRef.current.focus === 'function') {
        triggerRef.current.focus();
      }
    };
    return React.createElement('span', {
      ref: barRef,
      className: 'bsim-doc-actions-bar bsim-doc-actions-bar--compact',
      onKeyDown: openMenu
        ? function (event) {
          if (!event || event.key !== 'Escape') return;
          if (typeof event.preventDefault === 'function') event.preventDefault();
          if (typeof event.stopPropagation === 'function') event.stopPropagation();
          setOpenMenu(false);
          focusTrigger();
        }
        : undefined,
    },
    React.createElement(DshButton, {
      key: 'doc-actions-trigger',
      buttonRef: triggerRef,
      variant: 'ghost',
      size: 'sm',
      className: 'bsim-doc-actions-trigger',
      title: tr(t, 'docActions.menuTitle'),
      'aria-label': tr(t, 'docActions.menuTitle'),
      'aria-haspopup': 'menu',
      'aria-expanded': Boolean(openMenu),
      onClick: function () {
        if (!openMenu) setAlignMenuStart(shouldAlignMenuStart());
        setOpenMenu(!openMenu);
      },
    }, tr(t, 'docActions.menu')),
    copyStatus !== 'idle'
      ? React.createElement('span', { className: 'bsim-note bsim-doc-actions-status', role: 'status', style: { margin: 0 } }, tr(t, copyLabelKey))
      : null,
    openMenu
      ? React.createElement(DshMenuSurface, { className: 'bsim-doc-actions-menu' + (alignMenuStart ? ' bsim-doc-actions-menu--start' : '') },
        canBackToBrief
          ? React.createElement(DshButton, {
            key: 'menu-brief',
            role: 'menuitem',
            variant: 'ghost',
            size: 'sm',
            onClick: function () {
              setOpenMenu(false);
              openCockpitTab(props.sidebarRight, 'brief');
            },
          }, tr(t, 'docActions.backToBriefTitle'))
          : null,
        hasCopyAction
          ? React.createElement(DshButton, {
            key: 'menu-copy',
            role: 'menuitem',
            variant: 'ghost',
            size: 'sm',
            onClick: function () {
              setOpenMenu(false);
              copyOnePager();
            },
          },
          dshIcon('IconCopyOutlineRegular', { size: 13 }),
          copyStatus === 'idle' ? tr(t, 'docActions.copyFinalTitle') : tr(t, copyLabelKey))
          : null)
      : null);
  }

  return React.createElement('span', { ref: barRef, className: 'bsim-doc-actions-bar' },
    canBackToBrief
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
    hasCopyAction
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
