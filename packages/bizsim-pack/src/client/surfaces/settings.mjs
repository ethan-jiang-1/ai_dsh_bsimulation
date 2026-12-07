// Client module: surfaces/settings.js.

import { React } from '../react.mjs';
import { DshButton, DshInput, DshMenuSurface, usePopoverDismiss } from '../dsh-primitives.mjs';
import { useDefaultWorkspaceName } from '../helpers.mjs';
import { SurfaceHeader } from '../primitives.mjs';
import { loadSettings, revertPendingCustomDrafts, revertSettingsField, saveSettingsDraft, updateSettings, useLocaleValue, useRunSettings, useSessionWorkspace } from '../settings.mjs';
import { usePassiveProjection } from '../store.mjs';
import { CockpitShell } from '../shell.mjs';
import { fill, tr } from '../style.mjs';

    // --- Run settings surface: workspace defaults for pace, evidence, delivery ---
    export var SETTINGS_PACE_VALUES = ['auto', 'fast', 'medium', 'slow', 'custom'];

    // The composer entry names the pace the next H0 will read. A loading or
    // failed read, a failed save, and a missing workspace show the bare entry:
    // the label never claims a value the file does not have.
    export function settingsEntryLabel(t, view) {
      var base = tr(t, 'settings.entry');
      if (!view) return base;
      if (view.unavailable) return base;
      // A failed read outranks the empty snapshot: a first-load failure has no
      // settings object, and the entry must still say the file was not read.
      if (view.error && view.error !== 'no-workspace') return tr(t, 'settings.entryUnread', base);
      if (!view.settings) return base;
      // H0 falls back to zh when the locale write never lands; the entry says so
      // instead of pretending the language will follow the interface.
      if (view.localeError) return tr(t, 'settings.entryLocaleLost', base);
      if (view.saveError) return base;
      var persisted = view.persisted !== undefined ? view.persisted : view.settings;
      if (!persisted) return base;
      var pace = persisted.pace;
      if (SETTINGS_PACE_VALUES.indexOf(pace) < 0) return base;
      if (pace === 'custom' && String(persisted.pace_text || '').trim() === '') {
        var persistedPace = view.persisted && view.persisted.pace;
        var persistedText = view.persisted ? String(view.persisted.pace_text || '').trim() : '';
        pace = SETTINGS_PACE_VALUES.indexOf(persistedPace) >= 0 && !(persistedPace === 'custom' && persistedText === '')
          ? persistedPace
          : 'auto';
      }
      return fill(tr(t, 'settings.entryWith'), {
        entry: base,
        pace: tr(t, 'settings.pace.' + pace),
      });
    }

    export function heroPaceLabel(t, entry) {
      var base = tr(t, 'settings.entry');
      if (entry && (entry.unavailable || entry.error === 'no-workspace')) return base;
      if (entry && entry.error) return tr(t, 'settings.entryUnread', base);
      if (entry && entry.localeError) return tr(t, 'settings.entryLocaleLost', base);
      if (entry && entry.saveError) return base;
      var persisted = entry && entry.persisted !== undefined ? entry.persisted : (entry && entry.settings);
      var pace = persisted && persisted.pace;
      if (pace === 'custom' && String(persisted.pace_text || '').trim() === '') pace = 'auto';
      if (SETTINGS_PACE_VALUES.indexOf(pace) < 0) pace = 'auto';
      return fill(tr(t, 'intake.hero.pace'), { pace: tr(t, 'settings.pace.' + pace) });
    }

    export function SettingsGroup(props) {
      var t = props.t;
      var field = props.field;
      var values = props.values;
      var current = props.settings[field] || 'auto';
      var text = props.settings[field + '_text'] || '';
      var invalid = current === 'custom' && String(text).trim() === '';
      var rows = values.map(function (value) {
        var active = current === value;
        var label = tr(t, 'settings.' + field + '.' + value);
        var hint = field === 'pace' ? tr(t, 'settings.pace.' + value + 'Hint') : '';
        return React.createElement('button', {
          type: 'button',
          role: 'radio',
          'aria-checked': active,
          'data-field': field,
          'data-value': value,
          className: 'bsim-choice' + (active ? ' bsim-choice--active' : '') + (value === 'custom' && active ? ' bsim-choice--wide' : ''),
          key: value,
          onClick: function () { props.change(field, value); },
        },
        React.createElement('span', { className: 'bsim-choice-body' },
          React.createElement('span', { className: 'bsim-choice-label' }, label),
          hint ? React.createElement('span', { className: 'bsim-choice-hint' }, hint) : null),
        active ? React.createElement('span', { className: 'bsim-choice-check', 'aria-hidden': 'true' }, '✓') : null);
      });
      var customInputValue = function (event) {
        return event && event.target && typeof event.target.value === 'string' ? event.target.value : text;
      };
      var custom = current === 'custom'
        ? React.createElement(DshInput, {
          type: 'text',
          value: text,
          'aria-invalid': invalid,
          placeholder: tr(t, 'settings.customPlaceholder'),
          onChange: function (event) { props.change(field + '_text', event.target.value, true); },
          onKeyDown: function (event) {
            var rawVal = customInputValue(event);
            if (event && event.key === 'Enter' && String(rawVal || '').trim() !== '') {
              if (typeof event.preventDefault === 'function') event.preventDefault();
              props.save(rawVal);
            }
          },
          onBlur: function (event) {
            var rawVal = customInputValue(event);
            if (String(rawVal || '').trim() !== '') props.save(rawVal);
            else if (typeof props.revert === 'function') props.revert(field);
          },
        })
        : null;
      var problem = invalid
        ? React.createElement('span', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.customRequired'))
        : null;
      return React.createElement('div', { className: 'bsim-field', key: field },
        React.createElement('span', { className: 'bsim-field-title' }, tr(t, 'settings.' + field)),
        React.createElement('div', {
          className: 'bsim-choice-grid',
          role: 'radiogroup',
          'aria-label': tr(t, 'settings.' + field),
        }, rows),
        custom,
        problem);
    }

    export function SettingsTab(props) {
      var t = props.t;
      var workspace = useSessionWorkspace(props);
      var locale = useLocaleValue(props.locale, props.localeSubscribe);
      // One shared settings cache keeps this page and the composer entry on the
      // same value; the second argument records the interface locale.
      var view = useRunSettings(workspace, locale);
      var settings = view.settings;

      React.useEffect(function () {
        return function () {
          if (workspace) revertPendingCustomDrafts(workspace);
        };
      }, [workspace]);

      var save = function (next, patch) { saveSettingsDraft(workspace, next, patch); };
      var revert = function (field) { revertSettingsField(workspace, field); };
      var change = function (field, value, defer) {
        var next = Object.assign({}, settings || {}, {});
        var baseField = field.replace(/_text$/, '');
        next[field] = value;
        if (!defer && value !== 'custom') next[baseField + '_text'] = '';
        updateSettings(workspace, next);
        if (defer) return;
        // Selecting custom opens the requirement field; nothing is saved until
        // the human writes one (or another group's save substitutes the last
        // persisted value).
        if (value === 'custom') return;
        var patch = {};
        patch[baseField] = value;
        patch[baseField + '_text'] = '';
        save(next, patch);
      };

      var switchState = React.useState({ busy: false, error: null });
      var switching = switchState[0];
      var setSwitching = switchState[1];
      var canSwitchDefault = view.unavailable === 'dsh-default-workspace' && typeof props.onUseDefaultWorkspace === 'function';
      var defaultWsName = useDefaultWorkspaceName(canSwitchDefault);
      var switchToDefault = function () {
        if (switching.busy || typeof props.onUseDefaultWorkspace !== 'function') return;
        setSwitching({ busy: true, error: null });
        Promise.resolve().then(function () { return props.onUseDefaultWorkspace(); }).then(function () {
          setSwitching({ busy: false, error: null });
        }).catch(function (error) {
          setSwitching({ busy: false, error: error && error.message ? error.message : String(error) });
        });
      };

      var body = null;
      if (!workspace || view.unavailable) {
        body = React.createElement('div', null,
          React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.noWorkspace')),
          view.unavailable === 'dsh-default-workspace'
            ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.dshDefaultWorkspace'))
            : null,
          canSwitchDefault
            ? React.createElement('div', { style: { marginTop: 8 } },
              React.createElement(DshButton, {
                type: 'button',
                variant: 'primary',
                size: 'sm',
                disabled: switching.busy,
                onClick: switchToDefault,
              }, switching.busy ? tr(t, 'settings.switchingWorkspace') : fill(tr(t, 'settings.useDefaultBsimWorkspace'), { name: defaultWsName })))
            : null,
          switching.error
            ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.switchFailed') + ': ' + switching.error)
            : null);
      } else if (view.loading && !settings) {
        body = React.createElement('p', { className: 'bsim-note' }, tr(t, 'common.loading'));
      } else if (view.error) {
        body = React.createElement('div', { className: 'bsim-state bsim-state--error', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
          React.createElement('span', null, tr(t, 'settings.error')),
          React.createElement(DshButton, {
            type: 'button', variant: 'ghost', size: 'sm',
            onClick: function () { loadSettings(workspace); },
          }, tr(t, 'settings.retry')));
      } else if (!settings) {
        body = React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.entryUnread', tr(t, 'settings.entry')));
      } else {
        var saveGroup = function (field, customText) {
          var next = customText !== undefined
            ? Object.assign({}, settings, (function () { var o = {}; o[field] = 'custom'; o[field + '_text'] = customText; return o; })())
            : settings;
          var patch = {};
          patch[field] = customText !== undefined ? 'custom' : settings[field];
          patch[field + '_text'] = customText !== undefined ? customText : (settings[field + '_text'] || '');
          save(next, patch);
        };
        var SETTING_GROUPS = [
          { field: 'pace', values: SETTINGS_PACE_VALUES },
          { field: 'evidence', values: ['auto', 'bp_only', 'public_research', 'internal_data', 'named_human', 'custom'] },
          { field: 'output', values: ['auto', 'brief', 'one_pager', 'board_memo', 'custom'] },
        ];
        body = React.createElement('div', { className: 'bsim-form' },
          SETTING_GROUPS.map(function (group) {
            return React.createElement(SettingsGroup, {
              key: group.field,
              t: t,
              field: group.field,
              values: group.values,
              settings: settings,
              change: change,
              revert: revert,
              save: function (customText) { saveGroup(group.field, customText); },
            });
          }),
          view.saveError
            ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
              React.createElement('span', null, tr(t, 'settings.saveFailed')),
              React.createElement(DshButton, {
                type: 'button', variant: 'ghost', size: 'sm',
                onClick: function () { save(view.failedDraft || settings, view.failedPatch || null); },
              }, tr(t, 'settings.retry')))
            : React.createElement('p', { className: 'bsim-note' },
              view.saving ? tr(t, 'settings.saving') : view.saved ? tr(t, 'settings.saved') : ''),
          React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.note')));
      }

      var localeProblem = view.localeError
        ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'settings.localeUnrecorded'))
        : null;

      var content = React.createElement('div', null,
        React.createElement('p', { className: 'bsim-note' }, tr(t, 'settings.subtitle')),
        localeProblem,
        body);
      if (props.embedded) {
        return React.createElement('div', { className: 'bsim-embedded' }, content);
      }
      return React.createElement(CockpitShell, {
        kind: 'cockpit',
        header: React.createElement(SurfaceHeader, { t: t, title: tr(t, 'settings.title'), locale: props.locale }),
        children: content,
      });
    }

    export function SettingsEntry(props) {
      // Mounting this entry is what hands the interface locale to H0 and what
      // keeps the pace on the button; both read the one shared workspace cache.
      var workspace = useSessionWorkspace(props);
      var locale = useLocaleValue(props.locale, props.localeSubscribe);
      var view = useRunSettings(workspace, locale);
      var boundProjection = usePassiveProjection(props.sessionId);
      var hasBoundCase = Boolean(boundProjection && !boundProjection.noCase && boundProjection.data && boundProjection.data.run && !boundProjection.data.error);
      var hookBlank = typeof props.useSessions === 'function'
        ? props.useSessions(function (state) {
          var s = state && state.byId && props.sessionId ? state.byId[props.sessionId] : null;
          return Boolean(s && s.blank === true);
        })
        : false;
      var menuState = React.useState(false);
      var openMenu = menuState[0];
      var setOpenMenu = menuState[1];
      var alignState = React.useState(false);
      var alignMenuEnd = alignState[0];
      var setAlignMenuEnd = alignState[1];
      var containerRef = React.useRef(null);
      var triggerRef = React.useRef(null);
      usePopoverDismiss(openMenu, function () { setOpenMenu(false); }, containerRef, triggerRef);
      var shouldFlipMenuEnd = function () {
        if (!containerRef.current || typeof containerRef.current.getBoundingClientRect !== 'function') return false;
        var rect = containerRef.current.getBoundingClientRect();
        var vw = typeof window !== 'undefined' && typeof window.innerWidth === 'number' ? window.innerWidth : 0;
        if (!rect || vw <= 0) return false;
        var menuEl = typeof containerRef.current.querySelector === 'function' ? containerRef.current.querySelector('.bsim-pace-menu') : null;
        var menuWidth = (menuEl && typeof menuEl.getBoundingClientRect === 'function' ? menuEl.getBoundingClientRect().width : 0) || 160;
        return rect.left + menuWidth > vw - 8 && rect.right - menuWidth >= 8;
      };
      React.useEffect(function () {
        if (!openMenu) return;
        setAlignMenuEnd(shouldFlipMenuEnd());
      }, [openMenu]);
      if ((props.session && props.session.blank === true) || hookBlank || hasBoundCase) return null;
      var choosePace = function (pace) {
        setOpenMenu(false);
        if (!workspace || (view && view.unavailable)) {
          if (typeof props.open === 'function') props.open();
          return;
        }
        var loaded = view && (view.persisted || view.settings);
        var patch = { pace: pace, pace_text: '' };
        var next = loaded ? Object.assign({}, loaded, patch) : patch;
        if (loaded) updateSettings(workspace, next);
        saveSettingsDraft(workspace, next, loaded ? patch : null);
      };
      return React.createElement('span', { className: 'bsim-entry-split', ref: containerRef },
        React.createElement(DshButton, {
          type: 'button',
          variant: 'ghost',
          size: 'sm',
          title: props.title,
          onClick: props.open,
        }, settingsEntryLabel(props.t, view)),
        React.createElement(DshButton, {
          type: 'button',
          variant: 'ghost',
          size: 'sm',
          buttonRef: triggerRef,
          className: 'bsim-pace-toggle',
          'aria-label': tr(props.t, 'settings.pace'),
          'aria-haspopup': 'menu',
          'aria-expanded': openMenu,
          onClick: function () {
            if (!openMenu) setAlignMenuEnd(shouldFlipMenuEnd());
            setOpenMenu(!openMenu);
          },
        }, '▾'),
        openMenu
          ? React.createElement(DshMenuSurface, { className: 'bsim-pace-menu' + (alignMenuEnd ? ' bsim-pace-menu--end' : '') },
            ['auto', 'fast', 'medium', 'slow'].map(function (pace) {
              var active = view && view.settings && view.settings.pace === pace;
              return React.createElement(DshButton, {
                key: pace,
                type: 'button',
                variant: 'ghost',
                size: 'sm',
                className: active ? 'bsim-pace-item--active' : undefined,
                onClick: function () { choosePace(pace); },
              }, tr(props.t, 'settings.pace.' + pace));
            }),
            React.createElement(DshButton, {
              key: 'full',
              type: 'button',
              variant: 'ghost',
              size: 'sm',
              onClick: function () { setOpenMenu(false); if (typeof props.open === 'function') props.open(); },
            }, tr(props.t, 'settings.title')))
          : null);
    }
