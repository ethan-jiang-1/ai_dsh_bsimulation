// Client module: helpers.js.

import { React } from './react.mjs';
import { KIND } from './constants.mjs';
import { DshPathLabel, hasDshPrimitives } from './dsh-primitives.mjs';
import { StateBox } from './primitives.mjs';
import { useHeroLeadActive } from './surfaces/intake-actions.mjs';
import { isViewSession, subscribeViewSessions } from './surfaces/viewer-lock.mjs';
import { text, tr, trParams } from './style.mjs';
import { currentTabViewer } from './viewer-tabs.mjs';

    // --- Pure helpers: time, ask fold, tone, brand marks ---
    export var ASK_LIMIT = 3;

export function hasResumablePendingHitl(p) {
  return Boolean(
    p
    && p.run
    && p.run.phase !== 'closed'
    && p.ask
    && p.ask.hitl
    && p.ask.hitl.type
    && p.ask.hitl.type !== 'blocked'
    && !p.ask.recorded,
  );
}

export function openCockpitTab(sidebarRight, section, explicitSessionId) {
  if (!sidebarRight || typeof sidebarRight.openTab !== 'function') return false;
  var existingTabId = null;
  var mountedId = explicitSessionId || (sidebarRight.mounted && typeof sidebarRight.mounted.getSnapshot === 'function' ? sidebarRight.mounted.getSnapshot() : null);
  if (mountedId && typeof sidebarRight.tabsIn === 'function') {
    var tabs = sidebarRight.tabsIn(mountedId) || [];
    var hit = tabs.find(function (tab) { return tab && tab.kind === KIND; });
    if (hit && hit.id) existingTabId = hit.id;
  } else if (sidebarRight.openTabs && typeof sidebarRight.openTabs.getSnapshot === 'function') {
    var open = sidebarRight.openTabs.getSnapshot() || [];
    var row = open.find(function (tab) { return tab && tab.kind === KIND && (!mountedId || tab.sessionId === mountedId); });
    if (row && row.tabId) existingTabId = row.tabId;
  }
  if (existingTabId && typeof sidebarRight.focus === 'function') sidebarRight.focus(existingTabId);
  sidebarRight.openTab(KIND, { params: { section: section || 'brief' } });
  return true;
}

export function localeOf(props) {
      var value = props && props.locale;
      return typeof value === 'function' ? value() : (value || 'zh');
    }

    // Locale-aware relative copy. Returns null for an unparseable value so the
    // caller can fall back to the raw string; the raw ISO always stays on the
    // element's title.
    export function relativeTime(iso, locale, now) {
      var time = Date.parse(iso);
      if (!isFinite(time)) return null;
      if (typeof Intl === 'undefined' || typeof Intl.RelativeTimeFormat !== 'function') return null;
      var current = typeof now === 'number' ? now : Date.now();
      var diff = time - current;
      var abs = Math.abs(diff);
      var formatter = new Intl.RelativeTimeFormat(locale || 'zh', { numeric: 'auto' });
      if (abs < 45000) return formatter.format(0, 'second');
      var minutes = Math.round(diff / 60000);
      if (Math.abs(minutes) < 60) return formatter.format(minutes, 'minute');
      var hours = Math.round(minutes / 60);
      if (Math.abs(hours) < 24) return formatter.format(hours, 'hour');
      var days = Math.round(hours / 24);
      if (Math.abs(days) < 30) return formatter.format(days, 'day');
      var months = Math.round(days / 30);
      if (Math.abs(months) < 12) return formatter.format(months, 'month');
      return formatter.format(Math.round(months / 12), 'year');
    }

    export var DEFAULT_HITL_OPTIONS = {
      frame_run: ['confirm', 'revise', 'stop'],
      basis_authorize: ['approve', 'revise', 'stop'],
      review_route: ['finalize', 'candidates', 'stop'],
      research_approve: ['approve', 'revise', 'reject'],
      block_disposition: ['block', 'resume', 'supersede'],
      candidate_selection: ['select', 'build_alternatives', 'revise'],
      candidate_disposition: ['adopt', 'revise', 'alternative', 'reject'],
    };

    export function allowedHitlOptions(hitl) {
      if (!hitl || !hitl.type || hitl.type === 'blocked') return [];
      if (typeof hitl.options === 'string' && hitl.options.trim() !== '') {
        var parsed = hitl.options.match(/[^|\s]+/g) || [];
        if (parsed.length > 0) return parsed;
      }
      return (DEFAULT_HITL_OPTIONS[hitl.type] || []).slice();
    }

    function optionEntryForProtocol(opt, matched) {
      if (matched && typeof matched === 'object') {
        return {
          label: text(matched.label, opt),
          protocol_option: opt,
          consequence: text(matched.consequence, ''),
        };
      }
      return {
        label: opt,
        labelKey: 'hitl.option.' + opt,
        protocol_option: opt,
        consequenceKey: 'hitl.consequence.' + opt,
      };
    }

    export function nextStepLabel(t, p) {
      var hitl = p && p.ask && p.ask.hitl;
      if (!hitl || !hitl.type) return tr(t, 'brief.noHuman');
      if (hitl.type === 'blocked') {
        return tr(t, 'hitl.blocked') + (hitl.reason ? ' — ' + hitl.reason : '');
      }
      return trParams(t, 'brief.hitl', { type: tr(t, 'hitl.' + hitl.type, hitl.type) });
    }

    // Pure fold/marker logic for the ask so the shape is testable without a DOM.
    export function askOptions(ask, expanded, limit) {
      var options = ask && Array.isArray(ask.options) ? ask.options : [];
      var recommended = ask && ask.recommended ? String(ask.recommended) : null;
      var recorded = ask && ask.recorded && ask.recorded.option ? String(ask.recorded.option) : null;
      var max = typeof limit === 'number' ? limit : ASK_LIMIT;
      var visible = expanded ? options : options.slice(0, max);
      var anyMatched = Boolean(recorded) && options.some(function (item) {
        var lbl = text(item && item.label, '');
        var proto = text(item && item.protocol_option, '');
        return recorded === lbl || recorded === proto;
      });
      return {
        total: options.length,
        expanded: !!expanded,
        hidden: Math.max(0, options.length - visible.length),
        recommended: recommended,
        recorded: recorded,
        recordedEntry: recorded && ask && ask.recorded ? ask.recorded : null,
        unmatchedRecorded: Boolean(recorded && !anyMatched),
        items: visible.map(function (item, index) {
          var label = text(item && item.label, '');
          var protocol = text(item && item.protocol_option, '');
          return {
            index: index + 1,
            label: label,
            labelKey: item && item.labelKey ? String(item.labelKey) : '',
            consequence: text(item && item.consequence, ''),
            consequenceKey: item && item.consequenceKey ? String(item.consequenceKey) : '',
            protocol: protocol,
            recommended: !!recommended && (recommended === label || recommended === protocol),
            recorded: !!recorded && (recorded === label || recorded === protocol),
          };
        }),
      };
    }

    // Merge p.ask.{hitl, question, recorded} onto brief.ask and align options
    // with the active HITL checkpoint (no Recommended on H2; recordable H1 options).
    export function askWithRecorded(b, p) {
      var base = (b && b.ask) || {};
      var ask = Object.assign({}, base);
      var pAsk = p && p.ask ? p.ask : null;
      if (!ask.recorded && pAsk && pAsk.recorded) ask.recorded = pAsk.recorded;
      if (!ask.hitl && pAsk && pAsk.hitl) ask.hitl = pAsk.hitl;
      if (!ask.question && pAsk && pAsk.question) ask.question = pAsk.question;
      var hitl = ask.hitl;
      if (hitl && hitl.type && hitl.type !== 'blocked' && !ask.recorded) {
        var allowed = allowedHitlOptions(hitl);
        if (allowed.length > 0) {
          var authored = Array.isArray(ask.options) ? ask.options : [];
          if (hitl.type === 'candidate_disposition') {
            ask.options = allowed.map(function (opt) {
              var hit = authored.find(function (item) { return item && item.protocol_option === opt; });
              return optionEntryForProtocol(opt, hit);
            });
            ask.recommended = null;
          } else {
            var allowedSet = {};
            allowed.forEach(function (opt) { allowedSet[opt] = true; });
            var kept = authored.filter(function (item) { return item && item.protocol_option && allowedSet[item.protocol_option]; });
            allowed.forEach(function (opt) {
              if (!kept.some(function (item) { return item && item.protocol_option === opt; })) {
                kept.push(optionEntryForProtocol(opt, null));
              }
            });
            ask.options = kept;
            if (ask.recommended) {
              var rec = String(ask.recommended);
              var stillPresent = kept.some(function (item) {
                return item && (item.label === rec || item.protocol_option === rec);
              });
              if (!stillPresent) ask.recommended = null;
            }
          }
        }
      }
      return ask;
    }

    // Format panelist confidence cleanly across canonical 1..5 and legacy (0, 1) fractions.
    export function confidenceDisplay(raw) {
      if (typeof raw !== 'number' || !Number.isFinite(raw)) return null;
      if (raw > 0 && raw < 1) {
        var pct = Math.round(raw * 100) + '%';
        return { text: pct, spaced: pct, level: raw >= 0.75 ? 'high' : raw >= 0.4 ? 'medium' : 'low' };
      }
      return { text: raw + '/5', spaced: raw + ' / 5', level: raw >= 4 ? 'high' : raw >= 2 ? 'medium' : 'low' };
    }

    // Resolve Desktop Electron native picker bridge first, then Host uiWorkspace.pickDirectory(),
    // classifying missing pickers and headless/remote browse-mode rejections cleanly as no-picker.
    export function pickDirectoryFromHost(ctx) {
      var g = /** @type {any} */ (globalThis);
      var desktopPicker = typeof globalThis !== 'undefined' ? g.__DSH_DIRECTORY_PICKER__ : null;
      if (desktopPicker && typeof desktopPicker.pick === 'function') {
        try { return Promise.resolve(desktopPicker.pick()); } catch (e) { return Promise.reject(e); }
      }
      var uiWorkspace = ctx && (typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace);
      if (!uiWorkspace || typeof uiWorkspace.pickDirectory !== 'function') {
        return Promise.reject(Object.assign(new Error('directory picker is unavailable'), { code: 'no-picker' }));
      }
      var pickedPromise;
      try { pickedPromise = Promise.resolve(uiWorkspace.pickDirectory()); } catch (syncErr) { pickedPromise = Promise.reject(syncErr); }
      return pickedPromise.catch(function (err) {
        var msg = err && err.message ? String(err.message) : String(err || '');
        if ((err && err.code === 'directory-picker/unavailable') || /directory-picker\/unavailable|needs the native capability|serves\s+"browse"/i.test(msg)) {
          throw Object.assign(new Error(msg || 'directory picker is unavailable'), { code: 'no-picker' });
        }
        throw err;
      });
    }

    // Which panel a failed read deserves: a session without a case is empty, not
    // broken. Kept pure so both ends of the contract can be tested by name.
    export function projectionState(view) {
      if (!view) return { kind: 'empty' };
      var failure = view.failure || null;
      var code = failure && failure.code ? failure.code : null;
      // A refusal about the session is newer than any data it still carries.
      if (code === 'no-run') return { kind: 'no-case' };
      if (code === 'run-set-as-workspace') {
        return { kind: 'run-set', workspace: failure.workspace || null };
      }
      // The host answers an unbound session with a 200 empty projection
      // (BUG-329); an old host still answers 404. Both shapes are no-case.
      if (view.data && view.data.code === 'no-run') return { kind: 'no-case' };
      if (view.data) return { kind: 'ready', data: view.data };
      if (view.loading) return { kind: 'loading' };
      return { kind: 'error' };
    }

    // One panel body for "you opened the run set": same shape in every tab.
    export function RunSetState(props) {
      var renderPath = function (value) {
        return hasDshPrimitives()
          ? React.createElement(DshPathLabel, { path: value, className: 'bsim-path' })
          : React.createElement('code', { className: 'bsim-path' }, value);
      };
      return React.createElement(StateBox, null,
        React.createElement('div', null, tr(props.t, 'brief.runSet')),
        React.createElement('div', null,
          tr(props.t, 'brief.runSetHint'),
          props.runSet ? renderPath(props.runSet) : null,
          props.workspace ? renderPath(props.workspace) : null));
    }

    export function toneForRecommendation(value) {
      if (value === 'go') return 'success';
      if (value === 'conditional_go') return 'warn';
      if (value === 'no_go') return 'danger';
      return 'neutral';
    }

    export function toneForReadiness(value) {
      if (value === 'ready') return 'success';
      if (value === 'ready_with_gaps') return 'warn';
      return 'neutral';
    }

    export function BizSimMark(props) {
      var size = props && props.size ? props.size : 24;
      return React.createElement(
        'svg',
        {
          width: size,
          height: size,
          className: props && props.className ? props.className : undefined,
          viewBox: '0 0 24 24',
          fill: 'none',
          xmlns: 'http://www.w3.org/2000/svg',
          'aria-hidden': 'true',
          focusable: 'false',
        },
        React.createElement('circle', { cx: 12, cy: 12, r: 8.5, stroke: 'currentColor', strokeWidth: 1.6, opacity: 0.9 }),
        React.createElement('path', { d: 'M15.6 8.4 13.2 13.2 8.4 15.6 10.8 10.8Z', fill: 'currentColor' }),
        React.createElement('circle', { cx: 12, cy: 12, r: 1.1, fill: 'currentColor' }),
      );
    }
    export function BizSimName() {
      return React.createElement('span', { style: { fontWeight: 600, letterSpacing: '0.01em' } }, 'BizSim');
    }

    function isSummaryReadonlyViewer(id, summary) {
      if (id && isViewSession(id)) return true;
      if (!summary || summary.blank !== true) return false;
      var wd = (summary.projections && summary.projections.values && summary.projections.values.workingDirectory)
        || (summary.projectionValues && summary.projectionValues.workingDirectory)
        || '';
      return Boolean(typeof wd === 'string' && wd !== '' && summary.cwd && wd !== summary.cwd);
    }

    function isActiveReadonlyHeroViewer(props) {
      if (!props) return false;
      var list = props.sessions && props.sessions.list;
      var snap = list && typeof list.getSnapshot === 'function' ? list.getSnapshot() : null;
      var byId = snap && snap.byId ? snap.byId : null;
      if (props.sessionId) {
        return isSummaryReadonlyViewer(props.sessionId, byId ? byId[props.sessionId] : null);
      }
      var tabViewer = currentTabViewer();
      if (tabViewer && isViewSession(tabViewer)) return true;
      if (!byId) return false;
      var ids = Array.isArray(snap.ids) ? snap.ids : Object.keys(byId);
      for (var i = 0; i < ids.length; i += 1) {
        var id = ids[i];
        var s = byId[id];
        if (!s || s.blank !== true) continue;
        var isMain = Boolean(s.retainedBy && s.retainedBy.mainView > 0);
        var isCurrent = Boolean(tabViewer && (s.id || id) === tabViewer);
        if (isMain || isCurrent || ids.length === 1) {
          return isSummaryReadonlyViewer(s.id || id, s);
        }
      }
      return false;
    }

    function useViewHeroSync(sessions) {
      var setTick = React.useState(0)[1];
      React.useEffect(function () {
        var bumpView = function () { setTick(function (v) { return v + 1; }); };
        var unsubView = subscribeViewSessions(bumpView);
        var list = sessions && sessions.list;
        var unsubSessions = list && typeof list.subscribe === 'function' ? list.subscribe(bumpView) : null;
        return function () {
          unsubView();
          if (typeof unsubSessions === 'function') unsubSessions();
        };
      }, [sessions]);
    }

    /**
     * Blank-session Hero occupant: renders the BizSim mark and bilingual
     * headline/badge while CSS anchored on `[data-slot="conversation.hero.brand.mark"]`
     * hides DSH's adjacent default headline without modifying `vendor/dsh`.
     */
    export function BizSimHeroMark(props) {
      var t = props && props.t;
      var size = props && props.size ? props.size : 34;
      var trackedLead = useHeroLeadActive();
      useViewHeroSync(props && props.sessions);
      var showSubtitle = true;
      if (props && props.showSubtitle !== undefined) {
        showSubtitle = Boolean(props.showSubtitle);
      } else if (isActiveReadonlyHeroViewer(props)) {
        showSubtitle = false;
      } else if (props && typeof props.preset === 'string' && props.preset) {
        showSubtitle = props.preset === 'lead';
      } else if (props && props.trackPreset) {
        showSubtitle = trackedLead === true;
      }
      return React.createElement(
        'span',
        { 'data-bizsim-hero-mark': '', style: { display: 'contents' } },
        React.createElement(
          'span',
          { className: 'bsim-hero-brand-stack' },
          React.createElement(
            'span',
            { className: 'bsim-hero-brand-row' },
            React.createElement(
              'span',
              { className: 'bsim-hero-brand-icon' },
              React.createElement(BizSimMark, { size: size }),
            ),
            React.createElement(
              'span',
              { className: 'bsim-hero-brand-title-group' },
              React.createElement('span', null, tr(t, 'hero.headline')),
              React.createElement('span', { className: 'bsim-hero-brand-badge' }, tr(t, 'hero.badge')),
            ),
          ),
          showSubtitle
            ? React.createElement('span', { className: 'bsim-hero-brand-subtitle' }, tr(t, 'hero.subtitle'))
            : null,
        ),
      );
    }

    var DEFAULT_WORKSPACE_FALLBACK = 'default-bsim-workspace';
    var cachedDefaultWorkspaceName = null;
    var defaultWorkspaceNameRequest = null;
    var defaultWorkspaceNameGen = 0;

    export function resetDefaultWorkspaceName() {
      defaultWorkspaceNameGen += 1;
      cachedDefaultWorkspaceName = null;
      defaultWorkspaceNameRequest = null;
    }

    export function useDefaultWorkspaceName(enabled) {
      var state = React.useState(cachedDefaultWorkspaceName || DEFAULT_WORKSPACE_FALLBACK);
      var name = state[0];
      var setName = state[1];
      React.useEffect(function () {
        if (!enabled || cachedDefaultWorkspaceName || typeof fetch !== 'function') return undefined;
        var alive = true;
        var gen = defaultWorkspaceNameGen;
        if (!defaultWorkspaceNameRequest) {
          defaultWorkspaceNameRequest = fetch('bizsim/workspace', { cache: 'no-store' })
            .then(function (response) {
              if (!response || !response.ok) return null;
              return response.json();
            })
            .then(function (data) {
              var resolved = data && typeof data.defaultWorkspaceName === 'string' && data.defaultWorkspaceName.trim() !== ''
                ? data.defaultWorkspaceName.trim()
                : null;
              if (gen !== defaultWorkspaceNameGen) return null;
              if (resolved) {
                cachedDefaultWorkspaceName = resolved;
                return resolved;
              }
              defaultWorkspaceNameRequest = null;
              return null;
            })
            .catch(function () {
              if (gen === defaultWorkspaceNameGen) defaultWorkspaceNameRequest = null;
              return null;
            });
        }
        defaultWorkspaceNameRequest.then(function (resolved) {
          if (alive && gen === defaultWorkspaceNameGen && resolved) setName(resolved);
        });
        return function () { alive = false; };
      }, [enabled]);
      return cachedDefaultWorkspaceName || name;
    }
