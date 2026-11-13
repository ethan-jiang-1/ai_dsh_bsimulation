// Client module: shell.js.

import { React } from './react.mjs';

export var SHELL = {
      root: {
        height: '100%',
        minHeight: 0,
        display: 'flex',
        flexDirection: 'column',
        fontSize: 13,
        lineHeight: 1.45,
      },
      header: {
        flex: '0 0 38px',
        height: '38px',
        minHeight: '38px',
        display: 'flex',
        alignItems: 'center',
        boxSizing: 'border-box',
        padding: '0 16px',
      },
      headerRow: {
        display: 'flex',
        alignItems: 'baseline',
        justifyContent: 'space-between',
        gap: 8,
        width: '100%',
        minWidth: 0,
      },
      headerTitle: { minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' },
      headerMeta: { flexShrink: 0, opacity: 0.65, fontSize: 11, whiteSpace: 'nowrap' },
      body: {
        flex: '1 1 auto',
        minHeight: 0,
        overflowY: 'auto',
        overscrollBehavior: 'contain',
        scrollbarGutter: 'stable',
      },
      content: {
        boxSizing: 'border-box',
        width: '100%',
        maxWidth: 720,
        margin: '0 auto',
        padding: '8px 16px 16px',
        overflowWrap: 'anywhere',
      },
    };

    export function CockpitShell(props) {
      return React.createElement(
        'div',
        { style: SHELL.root, 'data-bizsim-shell': props.kind || 'cockpit' },
        props.header ? React.createElement('div', { style: SHELL.header }, props.header) : null,
        React.createElement('div', { style: SHELL.body, 'data-bizsim-body': '' },
          React.createElement('div', { style: SHELL.content }, props.children)),
      );
    }


    // Token-only surface stylesheet. No hex: every color, border, and fill is a
    // DSH alias so light/dark follow the host theme. Layout invariants stay in
    // SHELL (and in the shell contract test); this sheet owns the visual system.
    export var SURFACE_CSS = [
      '.bsim-header { border-bottom: 1px solid var(--dsw-alias-border-l2); }',
      '.bsim-header-id { display: flex; align-items: center; gap: 6px; min-width: 0; }',
      '.bsim-header-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--dsw-alias-label-primary); }',
      '.bsim-header-level { color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
      '.bsim-header-meta { display: flex; align-items: center; gap: 8px; flex-shrink: 0; color: var(--dsw-alias-label-tertiary); font-size: 11px; white-space: nowrap; }',
      '.bsim-time { font-variant-numeric: tabular-nums; }',
      '.bsim-doc { padding-bottom: 4px; }',
      '.bsim-hero { border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; padding: 12px 14px; background: var(--dsw-alias-bg-layer-1); }',
      '.bsim-hero-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }',
      '.bsim-hero-confidence { display: inline-flex; align-items: center; gap: 5px; color: var(--dsw-alias-label-secondary); font-size: 12px; }',
      '.bsim-hero-reason { margin: 6px 0 8px; font-size: 13px; line-height: 1.5; color: var(--dsw-alias-label-primary); }',
      '.bsim-tag { display: inline-flex; align-items: center; gap: 4px; border-radius: 4px; padding: 0 6px; font-size: 11px; line-height: 18px; border: 1px solid; background: transparent; white-space: nowrap; }',
      '.bsim-tag--neutral { color: var(--dsw-alias-label-secondary); border-color: var(--dsw-alias-border-l3); }',
      '.bsim-tag--success { color: var(--dsw-alias-state-success-primary); border-color: var(--dsw-alias-state-success-primary); }',
      '.bsim-tag--warn { color: var(--dsw-alias-state-warn-label); border-color: var(--dsw-alias-state-warn-label); }',
      '.bsim-tag--danger { color: var(--dsw-alias-label-error); border-color: var(--dsw-alias-label-error); }',
      '.bsim-meter { display: inline-flex; gap: 3px; vertical-align: middle; }',
      '.bsim-meter-dot { width: 5px; height: 5px; border-radius: 50%; background: var(--dsw-alias-border-l3); }',
      '.bsim-meter-dot--on { background: var(--dsw-alias-brand-primary); }',
      '.bsim-section { border-top: 1px solid var(--dsw-alias-border-l2); margin-top: 14px; padding-top: 10px; }',
      '.bsim-section-title { margin-bottom: 6px; font-size: 11px; letter-spacing: 0.02em; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-row { display: flex; justify-content: space-between; gap: 12px; padding: 2px 0; font-size: 12px; }',
      '.bsim-row-label { color: var(--dsw-alias-label-tertiary); white-space: nowrap; }',
      '.bsim-row-value { text-align: right; color: var(--dsw-alias-label-primary); overflow-wrap: anywhere; }',
      '.bsim-crux { padding: 2px 0; }',
      '.bsim-crux-claim { font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-primary); }',
      '.bsim-crux-why { margin: 2px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-ask { border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; padding: 12px 14px; background: var(--dsw-alias-bg-layer-1); }',
      '.bsim-ask-question { margin: 0 0 6px; font-size: 13px; font-weight: 600; line-height: 1.45; color: var(--dsw-alias-label-primary); }',
      '.bsim-options { list-style: none; margin: 0; padding: 0; }',
      '.bsim-option { display: grid; grid-template-columns: 16px minmax(0, 1fr); gap: 2px 8px; padding: 8px 0; border-top: 1px solid var(--dsw-alias-border-l1); }',
      '.bsim-option:first-child { border-top: 0; }',
      '.bsim-option-index { padding-top: 1px; font-size: 11px; color: var(--dsw-alias-label-tertiary); font-variant-numeric: tabular-nums; }',
      '.bsim-option-label { font-size: 12px; line-height: 1.45; color: var(--dsw-alias-label-primary); }',
      '.bsim-option-consequence { font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }',
      '.bsim-option-tags { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 3px; }',
      '.bsim-note { margin: 8px 0 0; font-size: 11px; line-height: 1.45; color: var(--dsw-alias-label-secondary); }',
      '.bsim-note--muted { color: var(--dsw-alias-label-tertiary); }',
      '.bsim-footer { position: sticky; bottom: 0; margin-top: 14px; padding: 8px 0 6px; border-top: 1px solid var(--dsw-alias-border-l2); background: var(--dsw-alias-bg-base); }',
      '.bsim-link { color: var(--dsw-alias-brand-primary); font-size: 12px; text-decoration: none; }',
      '.bsim-link:hover { text-decoration: underline; }',
      '.bsim-state { border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; padding: 10px 12px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); background: var(--dsw-alias-bg-layer-1); }',
      '.bsim-state--error { color: var(--dsw-alias-label-error); border-color: var(--dsw-alias-state-error-primary); }',
      '.bsim-skeleton { display: grid; gap: 8px; padding: 6px 0; }',
      '.bsim-skeleton-line { height: 10px; border-radius: 999px; background: var(--dsw-alias-label-shimmer); opacity: 0.45; animation: bsim-pulse 1.4s ease-in-out infinite; }',
      '@keyframes bsim-pulse { 0%, 100% { opacity: 0.3; } 50% { opacity: 0.65; } }',
      '.bsim-list { display: grid; gap: 10px; }',
      '.bsim-case { border: 1px solid var(--dsw-alias-border-l2); border-radius: 12px; padding: 12px 14px; background: var(--dsw-alias-bg-layer-1); }',
      '.bsim-case:hover { background: var(--dsw-alias-bg-layer-2); }',
      '.bsim-case:focus-within { border-color: var(--dsw-alias-brand-primary); }',
      '.bsim-case-head { display: flex; align-items: baseline; justify-content: space-between; gap: 8px; }',
      '.bsim-case-title { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 600; color: var(--dsw-alias-label-primary); }',
      '.bsim-case-slug { flex-shrink: 0; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-case-question { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; margin: 4px 0 8px; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-secondary); }',
      '.bsim-case-meta { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--dsw-alias-brand-primary); }',
      '.bsim-button { font-family: inherit; font-size: 12px; cursor: pointer; color: var(--dsw-alias-brand-primary); background: transparent; border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; padding: 3px 8px; }',
      '.bsim-button:hover { background: var(--dsw-alias-interactive-bg-hover); }',
      '.bsim-button:disabled { cursor: default; opacity: 0.6; }',
      '.bsim-button--primary { margin-left: auto; }',
      '.bsim-button:focus-visible, .bsim-link:focus-visible, .bsim-chip:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }',
      '.bsim-chip { display: inline-flex; align-items: center; gap: 5px; min-width: 0; }',
      '.bsim-chip-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.bsim-view { box-sizing: border-box; width: 100%; max-width: 720px; margin: 0 auto; padding: 16px; font-size: 13px; line-height: 1.45; }',
      '.bsim-table-wrap { overflow-x: auto; }',
      '.bsim-table { width: 100%; border-collapse: collapse; font-size: 12px; }',
      '.bsim-table th { padding: 4px 6px; border-bottom: 1px solid var(--dsw-alias-border-l2); text-align: left; font-weight: 600; white-space: nowrap; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-table td { padding: 4px 6px; border-bottom: 1px solid var(--dsw-alias-border-l1); vertical-align: top; color: var(--dsw-alias-label-secondary); }',
      '.bsim-rail { display: grid; gap: 2px; }',
      '.bsim-phase { display: grid; grid-template-columns: 10px minmax(0, 1fr) auto; gap: 2px 8px; padding: 6px 0; border-top: 1px solid var(--dsw-alias-border-l1); }',
      '.bsim-phase:first-child { border-top: 0; }',
      '.bsim-phase--current { margin: 0 -8px; padding: 6px 8px; border-radius: 8px; background: var(--dsw-alias-bg-layer-1); }',
      '.bsim-phase-id { font-size: 12px; color: var(--dsw-alias-label-primary); }',
      '.bsim-phase-meta { grid-column: 2 / span 2; display: flex; flex-wrap: wrap; gap: 4px 8px; font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-phase--blocked { background: var(--dsw-alias-state-error-secondary); border-radius: 8px; }',
      '.bsim-exception { color: var(--dsw-alias-label-error); }',
      '.bsim-tech { margin: 10px 0 0; padding-top: 8px; border-top: 1px solid var(--dsw-alias-border-l2); font-size: 11px; color: var(--dsw-alias-label-tertiary); }',
      '.bsim-tech summary { cursor: pointer; color: var(--dsw-alias-label-secondary); }',
      '.bsim-tech summary:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 2px; }',
      '.bsim-tech-phase { margin-top: 6px; }',
      '.bsim-reliability { padding-top: 6px; border-top: 1px solid var(--dsw-alias-border-l1); }',
      '.bsim-next { margin: 10px 0 0; font-size: 12px; line-height: 1.5; color: var(--dsw-alias-label-primary); }',
      '.bsim-crux-head { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; }',
      '.bsim-dot--done { background: var(--dsw-alias-state-success-primary); }',
      '.bsim-dot--active, .bsim-dot--current { background: var(--dsw-alias-brand-primary); }',
      '.bsim-dot--rework { background: var(--dsw-alias-state-warn-primary); }',
      '.bsim-dot--pending, .bsim-dot--skipped, .bsim-dot--na { background: var(--dsw-alias-border-l3); }',
      '.bsim-dot--blocked { background: var(--dsw-alias-label-error); }',
      '.bsim-verdict { padding: 6px 0; border-top: 1px solid var(--dsw-alias-border-l1); }',
      '.bsim-verdict:first-child { border-top: 0; }',
      '.bsim-form { display: grid; gap: 10px; }',
      '.bsim-field { display: grid; gap: 4px; font-size: 12px; color: var(--dsw-alias-label-secondary); }',
      '.bsim-field input, .bsim-field textarea, .bsim-field select { font: inherit; color: var(--dsw-alias-label-primary); background: var(--dsw-alias-bg-layer-1); border: 1px solid var(--dsw-alias-border-l2); border-radius: 6px; padding: 6px 8px; }',
      '.bsim-field input:focus-visible, .bsim-field textarea:focus-visible, .bsim-field select:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }',
      '.bsim-field textarea { min-height: 140px; resize: vertical; }',
      '.bsim-form-actions { display: flex; justify-content: flex-end; }',
      '@media (prefers-reduced-motion: reduce) { .bsim-skeleton-line { animation: none; } .bsim-case, .bsim-button, .bsim-link { transition: none; } }',
    ].join('\n');

    export function injectSurfaceStyles() {
      if (typeof document === 'undefined' || !document.head) return undefined;
      if (document.getElementById('bizsim-surface')) return undefined;
      var style = document.createElement('style');
      style.id = 'bizsim-surface';
      style.textContent = SURFACE_CSS;
      document.head.appendChild(style);
      return function () {
        if (style.parentNode) style.parentNode.removeChild(style);
      };
    }
