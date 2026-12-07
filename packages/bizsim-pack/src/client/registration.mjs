// Client module: registration.js.

import { React } from './react.mjs';
import { openCaseDocument } from './dsh-primitives.mjs';
import { CASES_ID, ID, KIND, NS, VIEW_ID } from './constants.mjs';
import { installHeadlessLocaleSync, mountEnhancements } from './enhancements.mjs';
import { BizSimHeroMark, BizSimMark, BizSimName, openCockpitTab } from './helpers.mjs';
import { chipNode } from './primitives.mjs';
import { injectSurfaceStyles } from './shell.mjs';
import { chooseProject, installReadOnlyViewerComposerLock, installViewerReuseGuard, openCase, resolveTargetWorkspace, resumePendingCaseInChat, retireWorkspaceViewers, useDefaultBsimWorkspace } from './surfaces/actions.mjs';
import { CaseProgressDock, DeliverableTurnCard, SessionHeaderChip, SessionRowHover, SessionRowMark } from './surfaces/ambient.mjs';
import { DecisionView } from './surfaces/brief.mjs';
import { Cases, CasesNavIcon } from './surfaces/cases.mjs';
import { CockpitHub } from './surfaces/cockpit-hub.mjs';
import { CaseDocActions } from './surfaces/doc-actions.mjs';
import { ImportFolderEntry, importFolderForSession, resetIntakeState } from './surfaces/intake-actions.mjs';
import { QuickstartDock, resetQuickstartState } from './surfaces/quickstart.mjs';
import { SettingsEntry } from './surfaces/settings.mjs';
import { registerExpertToolViews } from './surfaces/tool-views.mjs';
import { ZH } from './dictionaries-zh.mjs';
import { EN } from './dictionaries-en.mjs';
import { resetStore } from './store.mjs';
import { resetSettings } from './settings.mjs';

    // --- Slot registration: unified BizSim right-sidebar hub, left-sidebar Cases hub, Decision view, brand & ambient slots ---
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
      var openResource = function (address, options) {
        if (ctx.sidebarRight && typeof ctx.sidebarRight.openResource === 'function') {
          ctx.sidebarRight.openResource(address, options || { preferNewPane: true });
          return true;
        }
        return false;
      };
      var openCasesHub = function () {
        var layout = typeof ctx.get === 'function' ? ctx.get('layout') : ctx.layout;
        if (layout && typeof layout.selectPanel === 'function') layout.selectPanel(CASES_ID);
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
        var disposeStyles = injectSurfaceStyles();
        var disposeGuard = installViewerReuseGuard(ctx);
        var disposeComposerLock = installReadOnlyViewerComposerLock(ctx, t);
        var disposeLocaleSync = installHeadlessLocaleSync(ctx, localeId);
        return function () {
          if (typeof disposeLocaleSync === 'function') disposeLocaleSync();
          if (typeof disposeComposerLock === 'function') disposeComposerLock();
          if (typeof disposeGuard === 'function') disposeGuard();
          if (typeof disposeStyles === 'function') disposeStyles();
          resetStore();
          resetSettings();
          resetQuickstartState();
          resetIntakeState();
        };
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
          return ctx.slots.register({ name: 'conversation.hero.brand.mark', priority: -1 }, function (props) {
            return React.createElement(BizSimHeroMark, Object.assign({}, props, {
              t: t,
              trackPreset: true,
              sessions: ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined),
            }));
          });
        });
      }, 'bizsim: hero brand mark');
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: ID,
          kind: KIND,
          title: function () { return t('tab.title'); },
          guide: [{
            id: ID,
            order: 5,
            icon: BizSimMark,
            title: function () { return t('tab.guide'); },
            description: function () { return t('brief.title'); },
          }],
        });
      }, 'bizsim-cockpit: tab type');
      var switchToDefaultWorkspace = function () {
        return useDefaultBsimWorkspace(ctx);
      };
      var resumePendingInChat = function (runPath, hitl) {
        return resumePendingCaseInChat(ctx, runPath, hitl, t);
      };
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, function (props) {
            return React.createElement(CockpitHub, Object.assign({}, props, {
              t: t,
              locale: localeId,
              localeSubscribe: localeSubscribe,
              openDocument: openDocument,
              openResource: openResource,
              onUseDefaultWorkspace: switchToDefaultWorkspace,
              onResumePendingCase: resumePendingInChat,
            }));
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
        return ctx.slots.inject('sidebar.panellist', function () {
          return ctx.slots.register({
            name: 'sidebar.panellist',
            id: CASES_ID,
            order: 20,
            label: function () { return t('cases.title'); },
          }, CasesNavIcon);
        });
      }, 'bizsim-cases: sidebar panellist');
      var startNewLeadSimulation = function () {
        var uiWorkspace = typeof ctx.get === 'function' ? ctx.get('uiWorkspace') : ctx.uiWorkspace;
        var target = resolveTargetWorkspace(ctx);
        var ws = target.workspace;
        var wsId = ws && (ws.workspaceId || ws.id);
        if (uiWorkspace && typeof uiWorkspace.openWorkspace === 'function') {
          if (wsId) {
            return Promise.resolve(uiWorkspace.openWorkspace(wsId, undefined, { agentPreset: 'lead' }));
          }
          if (typeof uiWorkspace.startSession === 'function') {
            return Promise.resolve(uiWorkspace.startSession(undefined, { agentPreset: 'lead' }));
          }
        }
        if (uiWorkspace && typeof uiWorkspace.startSession === 'function') {
          uiWorkspace.startSession(undefined, { agentPreset: 'lead' });
          return Promise.resolve({ started: true });
        }
        if (wsId && ctx.sessions && typeof ctx.sessions.create === 'function') {
          return retireWorkspaceViewers(ctx, wsId).then(function () {
            return Promise.resolve(ctx.sessions.create({ workspaceId: wsId, agentPreset: 'lead' })).then(function (sessionId) {
              if (uiWorkspace && typeof uiWorkspace.openSession === 'function') uiWorkspace.openSession(sessionId);
              return sessionId;
            });
          });
        }
        if (uiWorkspace && typeof uiWorkspace.pickDirectory === 'function') {
          return chooseProject(ctx);
        }
        return Promise.reject(new Error(t('cases.noService')));
      };
      var resolveHostRemote = function () {
        if (typeof ctx.get !== 'function') return undefined;
        var agentPresets = ctx.get('remote.agentPresets');
        return agentPresets && typeof agentPresets.list === 'function'
          ? { agentPresets: agentPresets }
          : undefined;
      };
      var resolveDraftAttachments = function (ids) {
        if (!Array.isArray(ids) || ids.length === 0) return [];
        var conv = typeof ctx.get === 'function' ? ctx.get('conversation') : ctx.conversation;
        return conv && typeof conv.resolveDraftAttachments === 'function'
          ? conv.resolveDraftAttachments(ids)
          : [];
      };
      var triggerImportFolder = function (opts) {
        return importFolderForSession(Object.assign({}, opts, { ctx: ctx, t: t }));
      };
      ctx.effect(function () {
        return ctx.slots.inject('main', function () {
          return ctx.slots.register({ name: 'main', key: CASES_ID }, function (props) {
            return React.createElement(Cases, Object.assign({}, props, {
              t: t,
              locale: localeId,
              workspaces: workspaces,
              sessions: ctx.sessions || (typeof ctx.get === 'function' ? ctx.get('sessions') : undefined),
              openCase: openSelected,
              openDocument: openDocument,
              onNewSimulation: startNewLeadSimulation,
              onUseDefaultWorkspace: switchToDefaultWorkspace,
              pickProject: function () { return chooseProject(ctx); },
            }));
          });
        });
      }, 'bizsim-cases: main panel');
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
              open: function () { openCockpitTab(ctx.sidebarRight, 'settings'); },
            }));
          });
        });
      }, 'bizsim-settings: composer entry');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.input.left', function () {
          return ctx.slots.register({
            name: 'conversation.input.left',
            id: 'bizsim-import-folder',
            order: 15,
            label: function () { return t('intake.importFolderShort'); },
            locale: NS,
          }, function (props) {
            return React.createElement(ImportFolderEntry, Object.assign({}, props, {
              t: t,
              resolveRemote: resolveHostRemote,
              onImportFolder: triggerImportFolder,
            }));
          });
        });
      }, 'bizsim-intake: folder import entry');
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
              return { cwd: summary ? summary.cwd : undefined, sessionId: sessionId, t: t, locale: localeId, openDocument: openDocument, openResource: openResource, onResumePendingCase: resumePendingInChat };
            },
          }, DecisionView);
        });
      }, 'bizsim: decision view');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.session.header.utilities', function () {
          return ctx.slots.register({
            name: 'conversation.session.header.utilities',
            id: 'bizsim-status',
            order: -4,
            locale: NS,
          }, function (props) {
            return React.createElement(SessionHeaderChip, Object.assign({}, props, {
              t: t,
              sidebarRight: ctx.sidebarRight,
              openDocument: openDocument,
              openCases: openCasesHub,
            }));
          });
        });
      }, 'bizsim: header utilities');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.input.dock', function () {
          return ctx.slots.register({
            name: 'conversation.input.dock',
            id: 'bizsim-progress',
            order: 20,
            locale: NS,
          }, function (props) {
            return React.createElement(CaseProgressDock, Object.assign({}, props, {
              t: t,
              sidebarRight: ctx.sidebarRight,
              onNewSimulation: startNewLeadSimulation,
              onResumePendingCase: resumePendingInChat,
            }));
          });
        });
      }, 'bizsim: input dock');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.input.dock', function () {
          return ctx.slots.register({
            name: 'conversation.input.dock',
            id: 'bizsim-quickstart',
            order: 15,
            locale: NS,
          }, function (props) {
            return React.createElement(QuickstartDock, Object.assign({}, props, {
              t: t,
              resolveRemote: resolveHostRemote,
              resolveDraftAttachments: resolveDraftAttachments,
              onImportFolder: triggerImportFolder,
              onOpenCases: openCasesHub,
              onUseDefaultWorkspace: switchToDefaultWorkspace,
            }));
          });
        });
      }, 'bizsim: quickstart dock');
      registerExpertToolViews(ctx, { ns: NS, t: t, openResource: openResource, openDocument: openDocument });
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.tab.document.actions', function () {
          return ctx.slots.register({
            name: 'sidebar.right.tab.document.actions',
            id: 'bizsim-doc-actions',
            order: 10,
            locale: NS,
          }, function (props) {
            return React.createElement(CaseDocActions, Object.assign({}, props, {
              t: t,
              sidebarRight: ctx.sidebarRight,
            }));
          });
        });
      }, 'bizsim: case doc actions');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.session.row.leading', function () {
          return ctx.slots.register({
            name: 'sidebar.session.row.leading',
            id: 'bizsim-mark',
            order: 12,
            locale: NS,
          }, function (props) {
            return React.createElement(SessionRowMark, Object.assign({}, props, { t: t }));
          });
        });
      }, 'bizsim: session row mark');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.session.row.hover', function () {
          return ctx.slots.register({
            name: 'sidebar.session.row.hover',
            id: 'bizsim-hover',
            order: 12,
            locale: NS,
          }, function (props) {
            return React.createElement(SessionRowHover, Object.assign({}, props, { t: t }));
          });
        });
      }, 'bizsim: session row hover');
      ctx.effect(function () {
        return ctx.slots.inject('conversation.chat.turnTail', function () {
          return ctx.slots.register({
            name: 'conversation.chat.turnTail',
            id: 'bizsim-deliverable',
            order: 25,
            locale: NS,
          }, function (props) {
            return React.createElement(DeliverableTurnCard, Object.assign({}, props, {
              t: t,
              sidebarRight: ctx.sidebarRight,
              openDocument: openDocument,
            }));
          });
        });
      }, 'bizsim: turn tail');
      mountEnhancements(ctx, t, {
        openCasesHub: openCasesHub,
        localeId: localeId,
        localeSubscribe: localeSubscribe,
        workspaces: workspaces,
        resolveRemote: resolveHostRemote,
      });
    }

    export const inject = ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'locale', 'workspaces'];
