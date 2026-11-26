// Client module: registration.js.

import { React } from './react.mjs';
import { openCaseDocument } from './dsh-primitives.mjs';
import { CASES_ID, CASES_KIND, ID, KIND, NS, PROCESS_ID, PROCESS_KIND, SETTINGS_ID, SETTINGS_KIND, VIEW_ID } from './constants.mjs';
import { BizSimMark, BizSimName } from './helpers.mjs';
import { chipNode } from './primitives.mjs';
import { injectSurfaceStyles } from './shell.mjs';
import { chooseProject, createNewCase, openCase } from './surfaces/actions.mjs';
import { Brief, DecisionView } from './surfaces/brief.mjs';
import { Cases } from './surfaces/cases.mjs';
import { ProcessTab } from './surfaces/process.mjs';
import { SettingsEntry, SettingsTab } from './surfaces/settings.mjs';
import { ZH } from './dictionaries-zh.mjs';
import { EN } from './dictionaries-en.mjs';

    // --- Slot registration: four sidebar tabs (Cockpit, Cases, Process, one Decision view), brand ---
    export function apply(ctx) {
      var t = ctx.locale.bind(NS);
      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
      // Forward the run path and the view mode: dropping them makes every
      // Cases click a bare session with no `/bizsim/session/enter`, which the
      // projection resolves as "multiple runs" (or the wrong run).
      var openSelected = function (workspaceId, runPath, options) {
        return openCase(ctx, workspaceId, runPath, options);
      };
      var openDocument = function (sessionId, runPath, relPath) {
        return openCaseDocument(ctx.sidebarRight, sessionId, runPath, relPath);
      };
      var localeId = function () {
        try {
          var snapshot = ctx.locale && typeof ctx.locale.getLocale === 'function' ? ctx.locale.getLocale() : null;
          // DSH's LocaleSnapshot is `{ active, locales, revision }`; `id` is
          // only the older fake shape this client's tests used.
          if (snapshot && snapshot.active) return snapshot.active;
          return snapshot && snapshot.id ? snapshot.id : 'zh';
        } catch (error) {
          return 'zh';
        }
      };
      var localeSubscribe = function (listener) {
        try {
          return ctx.locale && typeof ctx.locale.subscribe === 'function'
            ? ctx.locale.subscribe(listener)
            : function () {};
        } catch (error) {
          return function () {};
        }
      };
      ctx.effect(function () {
        return ctx.locale.register(NS, { zh: ZH, en: EN });
      }, 'bizsim: locale');
      ctx.effect(function () {
        return injectSurfaceStyles();
      }, 'bizsim: surface styles');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.brand.mark', function () {
          return ctx.slots.register({ name: 'sidebar.brand.mark', priority: -1 }, BizSimMark);
        });
      }, 'bizsim: brand mark');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.brand.name', function () {
          return ctx.slots.register({ name: 'sidebar.brand.name', priority: -1 }, BizSimName);
        });
      }, 'bizsim: brand name');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.hero.brand.mark', function () {
          return ctx.slots.register({ name: 'conversation.hero.brand.mark', priority: -1 }, BizSimMark);
        });
      }, 'bizsim: hero brand mark');
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: ID,
          kind: KIND,
          title: function () { return t('tab.title'); },
          guide: [{
            id: ID,
            order: 40,
            icon: BizSimMark,
            title: function () { return t('tab.guide'); },
            description: function () { return t('brief.title'); },
          }],
        });
      }, 'bizsim-cockpit: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, function (props) {
            return React.createElement(Brief, Object.assign({}, props, { t: t, locale: localeId, openDocument: openDocument }));
          });
        });
      }, 'bizsim-cockpit: tab body');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab.title', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: ID }, function () {
            return chipNode(t('tab.title'));
          });
        });
      }, 'bizsim-cockpit: tab title');
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: CASES_ID,
          kind: CASES_KIND,
          title: function () { return t('cases.title'); },
          guide: [{
            id: CASES_ID,
            order: 41,
            icon: BizSimMark,
            title: function () { return t('cases.title'); },
            description: function () { return t('cases.guide'); },
          }],
        });
      }, 'bizsim-cases: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: CASES_ID }, function (props) {
            return React.createElement(Cases, Object.assign({}, props, {
              t: t,
              locale: localeId,
              workspaces: workspaces,
              openCase: openSelected,
              onCreate: function (input) { return createNewCase(ctx, input); },
              pickProject: function () { return chooseProject(ctx); },
            }));
          });
        });
      }, 'bizsim-cases: tab body');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab.title', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: CASES_ID }, function () {
            return chipNode(t('cases.title'));
          });
        });
      }, 'bizsim-cases: tab title');
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: PROCESS_ID,
          kind: PROCESS_KIND,
          title: function () { return t('process.title'); },
          guide: [{
            id: PROCESS_ID,
            order: 42,
            icon: BizSimMark,
            title: function () { return t('process.guide'); },
            description: function () { return t('process.guideDesc'); },
          }],
        });
      }, 'bizsim-process: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: PROCESS_ID }, function (props) {
            return React.createElement(ProcessTab, Object.assign({}, props, { t: t, locale: localeId, openDocument: openDocument }));
          });
        });
      }, 'bizsim-process: tab body');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab.title', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: PROCESS_ID }, function () {
            return chipNode(t('process.title'));
          });
        });
      }, 'bizsim-process: tab title');
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: SETTINGS_ID,
          kind: SETTINGS_KIND,
          title: function () { return t('settings.title'); },
          guide: [{
            id: SETTINGS_ID,
            order: 40,
            icon: BizSimMark,
            title: function () { return t('settings.title'); },
            description: function () { return t('settings.subtitle'); },
          }],
        });
      }, 'bizsim-settings: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: SETTINGS_ID }, function (props) {
            return React.createElement(SettingsTab, Object.assign({}, props, {
              t: t,
              locale: localeId,
              localeSubscribe: localeSubscribe,
            }));
          });
        });
      }, 'bizsim-settings: tab body');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab.title', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: SETTINGS_ID }, function () {
            return chipNode(t('settings.title'));
          });
        });
      }, 'bizsim-settings: tab title');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.input.left', function () {
          return ctx.slots.register({
            name: 'conversation.input.left',
            id: 'bizsim-settings-entry',
            order: 20,
            label: function () { return t('settings.entry'); },
            locale: NS,
          }, function (props) {
            return React.createElement(SettingsEntry, Object.assign({}, props, {
              t: t,
              label: t('settings.entry'),
              title: t('settings.title'),
              locale: localeId,
              localeSubscribe: localeSubscribe,
              open: function () { ctx.sidebarRight.openTab(SETTINGS_KIND); },
            }));
          });
        });
      }, 'bizsim-settings: composer entry');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.view', function () {
          return ctx.slots.register({
            name: 'conversation.view',
            id: VIEW_ID,
            order: 20,
            locale: NS,
            label: function () { return t('view.decision'); },
            inject: function (sessionId) {
              var list = ctx.sessions && ctx.sessions.list && ctx.sessions.list.getSnapshot
                ? ctx.sessions.list.getSnapshot()
                : null;
              var summary = list && list.byId ? list.byId[sessionId] : null;
              return { cwd: summary ? summary.cwd : undefined, sessionId: sessionId, t: t, locale: localeId, openDocument: openDocument };
            },
          }, DecisionView);
        });
      }, 'bizsim: decision view');
    }

    export const inject = ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'locale', 'workspaces'];
