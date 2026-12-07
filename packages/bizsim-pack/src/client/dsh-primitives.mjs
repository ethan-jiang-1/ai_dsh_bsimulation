// DSH UI primitives runtime seam and safe fallback wrappers.
// Consumers pass host primitives through `createClient(react, primitives)`.

import { React } from './react.mjs';

/** @type {any} */
export let PRIMITIVES = null;
var strictPrimitivesCheck = false;

export function setDshPrimitives(mod) {
  PRIMITIVES = mod && typeof mod === 'object' ? mod : null;
}

export function setStrictPrimitivesCheck(enabled) {
  strictPrimitivesCheck = Boolean(enabled);
}

export function isHostPrimitive(comp) {
  return typeof comp === 'function' || (Boolean(comp) && typeof comp === 'object' && '$$typeof' in comp);
}

export function hasDshPrimitives() {
  return Boolean(PRIMITIVES && (isHostPrimitive(PRIMITIVES.Button) || isHostPrimitive(PRIMITIVES.Tag) || isHostPrimitive(PRIMITIVES.StateDot)));
}

function mergeClass() {
  var out = [];
  for (var i = 0; i < arguments.length; i += 1) {
    if (arguments[i]) out.push(arguments[i]);
  }
  return out.length ? out.join(' ') : undefined;
}

export function dshIcon(name, props) {
  var Icon = PRIMITIVES && PRIMITIVES[name];
  if (isHostPrimitive(Icon)) return React.createElement(Icon, props || { size: 16 });
  if (strictPrimitivesCheck && PRIMITIVES) {
    throw new Error('bizsim: unknown DSH primitive icon: ' + String(name));
  }
  return null;
}

function applyOptionalButtonProps(target, props) {
  if (props.buttonRef !== undefined) target.ref = props.buttonRef;
  if (props.role !== undefined) target.role = props.role;
  if (props.onKeyDown !== undefined) target.onKeyDown = props.onKeyDown;
  return target;
}

function commonButtonProps(props) {
  return applyOptionalButtonProps({
    type: props.type || 'button',
    disabled: props.disabled,
    onClick: props.onClick,
    title: props.title,
    'aria-label': props['aria-label'],
    'aria-expanded': props['aria-expanded'],
    'aria-haspopup': props['aria-haspopup'],
  }, props);
}

export function DshButton(props) {
  var variant = props.variant || 'ghost';
  var HostButton = PRIMITIVES && PRIMITIVES.Button;
  if (isHostPrimitive(HostButton)) {
    var nextProps = commonButtonProps(props);
    nextProps.variant = variant;
    nextProps.size = props.size || 'sm';
    nextProps.className = props.className;
    if (props.icon !== undefined) nextProps.icon = props.icon;
    return React.createElement(HostButton, nextProps, props.children);
  }
  var fallbackClass = mergeClass('bsim-button', variant === 'primary' ? 'bsim-button--primary' : '', props.className);
  var fallbackProps = commonButtonProps(props);
  fallbackProps.className = fallbackClass;
  return React.createElement('button', fallbackProps, props.icon ? React.createElement('span', { className: 'bsim-btn-icon' }, props.icon) : null, props.children);
}

var TAG_TONES = {
  neutral: 'neutral',
  success: 'success',
  warn: 'warning',
  warning: 'warning',
  danger: 'danger',
  info: 'info',
  outline: 'outline',
  solid: 'solid',
  quiet: 'quiet',
};

export function DshTag(props) {
  var rawTone = props.tone || 'neutral';
  var HostTag = PRIMITIVES && PRIMITIVES.Tag;
  if (isHostPrimitive(HostTag)) {
    return React.createElement(HostTag, {
      tone: TAG_TONES[rawTone] || 'neutral',
      className: props.className,
    }, props.children);
  }
  return React.createElement('span', {
    className: mergeClass('bsim-tag', 'bsim-tag--' + rawTone, props.className),
  }, props.children);
}

var DOT_STATES = {
  done: 'done',
  completed: 'done',
  active: 'ongoing',
  current: 'ongoing',
  ongoing: 'ongoing',
  rework: 'warning',
  warn: 'warning',
  warning: 'warning',
  blocked: 'error',
  error: 'error',
};

export function DshStateDot(props) {
  var raw = String(props.state || 'idle').replace(/[^a-z_]/gi, '');
  var HostDot = PRIMITIVES && PRIMITIVES.StateDot;
  if (isHostPrimitive(HostDot)) {
    return React.createElement(HostDot, {
      state: DOT_STATES[raw] || 'idle',
      size: props.size,
      appearance: props.appearance,
      className: props.className,
    });
  }
  return React.createElement('span', {
    className: mergeClass('bsim-dot', 'bsim-dot--' + raw.replace(/[^a-z]/g, ''), props.className),
    style: props.style,
  });
}

var MD_LABELS = { code: { copyLabel: 'Copy code', copiedLabel: 'Copied' }, footnotes: 'Footnotes' };

export function escapeCurrencyDollars(raw) {
  var value = String(raw || '');
  return value.replace(
    /(^|\n)(`{3,}|~{3,})[^\n]*(?:\n[\s\S]*?)?\n\2[^\n]*(?=\n|$)|(`+)[\s\S]*?\3|\$\$[\s\S]*?\$\$|\\[\s\S]|\$(?=\d)/g,
    function (match) {
      return match === '$' ? '\\$' : match;
    },
  );
}

export function DshMarkdown(props) {
  var content = props.text === null || props.text === undefined ? '' : String(props.text);
  var HostMd = PRIMITIVES && PRIMITIVES.MarkdownText;
  if (isHostPrimitive(HostMd)) {
    var labels = props.labels || (typeof props.t === 'function'
      ? { code: { copyLabel: props.t('md.code.copy'), copiedLabel: props.t('md.code.copied') }, footnotes: props.t('md.footnotes') }
      : MD_LABELS);
    var md = React.createElement(HostMd, { text: escapeCurrencyDollars(content), streaming: false, labels: labels, variant: props.variant || 'body' });
    return props.className ? React.createElement('div', { className: props.className }, md) : md;
  }
  return React.createElement('p', { className: props.className || 'bsim-hero-reason' }, content);
}

export function DshPathLabel(props) {
  var value = props.path === null || props.path === undefined ? '' : String(props.path);
  var HostPath = PRIMITIVES && PRIMITIVES.PathLabel;
  if (isHostPrimitive(HostPath)) {
    return React.createElement(HostPath, { path: value, className: props.className });
  }
  return React.createElement('code', { className: props.className || 'bsim-path' }, value);
}

export function DshSegmentedTabs(props) {
  var HostTabs = PRIMITIVES && PRIMITIVES.SegmentedTabs;
  if (isHostPrimitive(HostTabs)) {
    return React.createElement(HostTabs, {
      items: props.items, value: props.value, onChange: props.onChange,
      label: props.label || '', className: props.className,
    });
  }
  return React.createElement('div', {
    role: 'tablist', 'aria-label': props.label || '', className: mergeClass('bsim-seg-tabs', props.className),
  }, (props.items || []).map(function (item) {
    var active = item.value === props.value;
    return React.createElement('button', {
      key: item.value, id: item.id, type: 'button', role: 'tab',
      'aria-selected': active, 'aria-controls': item.panelId,
      className: mergeClass('bsim-seg-tab', active ? 'bsim-seg-tab--active' : ''),
      onClick: function () { props.onChange(item.value); },
    }, item.label);
  }));
}

export function DshInput(props) {
  var HostInput = PRIMITIVES && PRIMITIVES.Input;
  if (isHostPrimitive(HostInput)) return React.createElement(HostInput, props);
  var next = Object.assign({}, props, { className: mergeClass('bsim-input', props.className) });
  delete next.icon;
  return React.createElement('input', next);
}

export function DshTooltip(props) {
  var HostTooltip = PRIMITIVES && PRIMITIVES.Tooltip;
  if (isHostPrimitive(HostTooltip)) return React.createElement(HostTooltip, props, props.children);
  return props.children || null;
}

export function DshMenuSurface(props) {
  var HostSurface = PRIMITIVES && PRIMITIVES.MenuSurface;
  if (isHostPrimitive(HostSurface)) return React.createElement(HostSurface, props, props.children);
  return React.createElement('div', { className: mergeClass('bsim-menu-surface', props.className) }, props.children);
}

export function DshSegmentedControl(props) {
  var HostCtrl = PRIMITIVES && PRIMITIVES.SegmentedControl;
  if (isHostPrimitive(HostCtrl)) {
    return React.createElement(HostCtrl, {
      id: props.id, value: props.value, options: props.options, onChange: props.onChange,
      label: props.label || '', disabled: props.disabled, className: props.className,
    });
  }
  return React.createElement('div', {
    role: 'tablist', 'aria-label': props.label || '', className: mergeClass('bsim-seg-tabs', props.className),
  }, (props.options || []).map(function (option) {
    var active = option.value === props.value;
    return React.createElement('button', {
      key: option.value, id: props.id ? props.id + '-' + option.value : undefined, type: 'button', role: 'tab',
      'aria-selected': active, disabled: props.disabled || option.disabled === true, title: option.title,
      className: mergeClass('bsim-seg-tab', active ? 'bsim-seg-tab--active' : ''),
      onClick: function () { if (!active && typeof props.onChange === 'function') props.onChange(option.value); },
    }, option.label);
  }));
}

export function DshDisclosureRow(props) {
  var HostDisclosure = PRIMITIVES && PRIMITIVES.DisclosureRow;
  var hasState = typeof React.useState === 'function';
  var state = hasState ? React.useState(Boolean(props.defaultOpen)) : [Boolean(props.defaultOpen), function () {}];
  var open = props.open !== undefined ? Boolean(props.open) : state[0];
  var setOpen = state[1];
  var onToggle = typeof props.onToggle === 'function' ? props.onToggle : function () { setOpen(!open); };
  if (isHostPrimitive(HostDisclosure)) {
    return React.createElement(HostDisclosure, {
      icon: props.icon || null,
      title: props.title || '',
      open: open,
      expandable: true,
      expandOnRowClick: true,
      onToggle: onToggle,
      className: mergeClass('bsim-disclosure', props.className),
    }, props.children);
  }
  return React.createElement('details', {
    className: mergeClass('bsim-tech', props.className),
    open: open ? true : undefined,
  },
  React.createElement('summary', null, props.title || ''),
  props.children);
}

export function DshHoverCardGroup(props) {
  var HostGroup = PRIMITIVES && PRIMITIVES.HoverCardGroup;
  if (isHostPrimitive(HostGroup)) {
    return React.createElement(HostGroup, { className: props.className }, props.children);
  }
  return React.createElement('div', { className: props.className }, props.children);
}

export function DshHoverCard(props) {
  var HostHover = PRIMITIVES && PRIMITIVES.HoverCard;
  if (isHostPrimitive(HostHover)) {
    return React.createElement(HostHover, {
      anchor: props.anchor,
      content: props.content,
      inline: true,
      grouped: true,
      openDelayMs: typeof props.openDelayMs === 'number' ? props.openDelayMs : 180,
    });
  }
  return React.createElement('span', {
    className: mergeClass('bsim-hover-fallback', props.className),
    title: props.fallbackTitle || undefined,
  }, props.anchor);
}

export function usePopoverDismiss(open, onClose, containerRef, triggerRef) {
  var closeRef = React.useRef(onClose);
  closeRef.current = onClose;
  React.useEffect(function () {
    if (!open || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return undefined;
    var onKeyDown = function (event) {
      if (!event || event.key !== 'Escape' || event.defaultPrevented) return;
      if (typeof document.querySelector === 'function' && document.querySelector('[data-shortcut-modal], [role="dialog"]')) return;
      if (typeof closeRef.current === 'function') closeRef.current();
      var trigger = triggerRef && triggerRef.current;
      if (trigger && typeof trigger.focus === 'function') trigger.focus();
    };
    var onPointerDown = function (event) {
      var container = containerRef && containerRef.current;
      if (!container || typeof container.contains !== 'function') return;
      if (event && event.target && container.contains(event.target)) return;
      if (typeof closeRef.current === 'function') closeRef.current();
    };
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown, true);
    return function () {
      document.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown, true);
    };
  }, [open, containerRef, triggerRef]);
}

function encodeAddressSegment(segment) {
  return encodeURIComponent(segment).replace(/%3A/gi, ':');
}

// Match vendor/dsh workspace-path file-address.js `sessionFileAddress` grammar.
export function sessionFileAddress(sessionId, filePath) {
  var normalized = String(filePath || '').replace(/\\/g, '/').replace(/^(?:\.\/)+/, '');
  var pathPart = normalized.split('/').map(encodeAddressSegment).join('/');
  return 'dsh-resource://file/session/' + encodeAddressSegment(String(sessionId || '')) + '/' + pathPart;
}

export function openCaseDocument(sidebarRight, sessionId, runPath, relPath, options) {
  if (!sidebarRight || typeof sidebarRight.openResource !== 'function' || !sessionId || !runPath) return false;
  var base = String(runPath).replace(/\/+$/, '');
  var rel = String(relPath || '').replace(/^\/+/, '');
  if (sidebarRight.mounted && typeof sidebarRight.mounted.getSnapshot === 'function' && !sidebarRight.mounted.getSnapshot()) {
    return false;
  }
  var target = rel ? base + '/' + rel : base;
  try {
    sidebarRight.openResource(sessionFileAddress(sessionId, target), { preferNewPane: true });
    return true;
  } catch (err) {
    var isUnmountedRace = Boolean(options && options.quietUnmounted && err && typeof err.message === 'string'
      && err.message.indexOf('no session surface is mounted') >= 0);
    if (!isUnmountedRace && typeof console !== 'undefined' && typeof console.warn === 'function') {
      console.warn('bizsim: openResource fallback', err);
    }
    return false;
  }
}

export function DshTextShimmer(props) {
  var active = Boolean(props && props.active);
  var HostShimmer = PRIMITIVES && PRIMITIVES.TextShimmer;
  if (isHostPrimitive(HostShimmer)) {
    return React.createElement(HostShimmer, {
      active: active,
      className: props.className,
    }, props.children);
  }
  return React.createElement('span', {
    className: mergeClass('bsim-shimmer', active ? 'bsim-shimmer--active' : '', props && props.className),
  }, props ? props.children : null);
}

function execCopyFallback(raw) {
  if (typeof document === 'undefined' || typeof document.execCommand !== 'function' || !document.body) return false;
  var ta = document.createElement('textarea');
  ta.value = raw;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  try {
    return Boolean(document.execCommand('copy'));
  } catch (err) {
    if (typeof console !== 'undefined' && typeof console.warn === 'function') console.warn('bizsim: clipboard fallback', err);
    return false;
  } finally {
    ta.remove();
  }
}

export function dshWriteClipboard(value) {
  var raw = value === null || value === undefined ? '' : String(value);
  var hostWrite = PRIMITIVES && PRIMITIVES.writeClipboard;
  if (typeof hostWrite === 'function') {
    return Promise.resolve(hostWrite(raw))
      .then(function (ok) { return ok ? true : execCopyFallback(raw); })
      .catch(function () { return execCopyFallback(raw); });
  }
  if (typeof navigator !== 'undefined' && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    return navigator.clipboard.writeText(raw)
      .then(function () { return true; })
      .catch(function () { return execCopyFallback(raw); });
  }
  return Promise.resolve(execCopyFallback(raw));
}
