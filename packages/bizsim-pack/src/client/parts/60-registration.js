    // --- Slot registration: four sidebar tabs (Cockpit, Cases, Process, one Decision view), brand ---
    function apply(ctx) {
      var t = ctx.locale.bind(NS);
      var workspaces = ctx.workspaces || (typeof ctx.get === 'function' ? ctx.get('workspaces') : undefined);
      var openSelected = function (workspaceId) { return openCase(ctx, workspaceId); };
      var localeId = function () {
        try {
          var snapshot = ctx.locale && typeof ctx.locale.getLocale === 'function' ? ctx.locale.getLocale() : null;
          return snapshot && snapshot.id ? snapshot.id : 'zh';
        } catch (error) {
          return 'zh';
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
        return ctx.sidebarRightTabs.register({
          id: ID,
          kind: KIND,
          title: function () { return t('tab.title'); },
          guide: [{
            id: ID,
            order: 40,
            title: function () { return t('tab.guide'); },
            description: function () { return t('brief.title'); },
          }],
        });
      }, 'bizsim-cockpit: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: ID }, function (props) {
            return React.createElement(Brief, Object.assign({}, props, { t: t, locale: localeId }));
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
            title: function () { return t('process.guide'); },
            description: function () { return t('process.guideDesc'); },
          }],
        });
      }, 'bizsim-process: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: PROCESS_ID }, function (props) {
            return React.createElement(ProcessTab, Object.assign({}, props, { t: t, locale: localeId }));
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
          id: NEW_ID,
          kind: NEW_KIND,
          title: function () { return t('new.title'); },
          guide: [{
            id: NEW_ID,
            order: 39,
            title: function () { return t('new.guide'); },
            description: function () { return t('new.guideDesc'); },
          }],
        });
      }, 'bizsim-new: tab type');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab', key: NEW_ID }, function (props) {
            return React.createElement(NewCaseTab, Object.assign({}, props, {
              t: t,
              locale: localeId,
              onCreate: function (input) { return createNewCase(ctx, input); },
              pickProject: function () { return chooseProject(ctx); },
            }));
          });
        });
      }, 'bizsim-new: tab body');
      ctx.effect(function () {
        return ctx.slots.inject('sidebar.right.pane.tab.title', function () {
          return ctx.slots.register({ name: 'sidebar.right.pane.tab.title', key: NEW_ID }, function () {
            return chipNode(t('new.title'));
          });
        });
      }, 'bizsim-new: tab title');
      ctx.effect(function () {
        return ctx.sidebarRightTabs.register({
          id: SETTINGS_ID,
          kind: SETTINGS_KIND,
          title: function () { return t('settings.title'); },
          guide: [{
            id: SETTINGS_ID,
            order: 40,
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
          }, function () {
            return React.createElement(SettingsEntry, {
              t: t,
              label: t('settings.entry'),
              title: t('settings.title'),
              open: function () { ctx.sidebarRight.openTab(SETTINGS_KIND); },
            });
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
              return { cwd: summary ? summary.cwd : undefined, t: t, locale: localeId };
            },
          }, DecisionView);
        });
      }, 'bizsim: decision view');
    }

    exports.apply = apply;
    exports.openCase = openCase;
    exports.CockpitShell = CockpitShell;
    exports.SHELL = SHELL;
    exports.SURFACE_CSS = SURFACE_CSS;
    exports.askOptions = askOptions;
    exports.projectionState = projectionState;
    exports.newCaseMissing = newCaseMissing;
    exports.relativeTime = relativeTime;
    exports.groupCases = groupCases;
    // Pure document builders are exported for the model-free surface replay;
    // they take a projection and return an element tree, with no fetch or hooks.
    exports.briefDocument = briefDocument;
    exports.decisionDocument = decisionDocument;
    exports.processDocument = processDocument;
    exports.inject = ['slots', 'sessions', 'sidebarRightTabs', 'sidebarRight', 'locale', 'workspaces'];
    return module.exports;
  },
});
