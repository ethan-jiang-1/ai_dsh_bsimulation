// Client module: surfaces/cases.js.

import { React } from '../react.mjs';
import { DshButton, hasDshPrimitives } from '../dsh-primitives.mjs';
import { caseQuestion, caseReadiness, groupCases, joinCases } from '../cases.mjs';
import { localeOf, relativeTime } from '../helpers.mjs';
import { Section, Skeleton, StateBox, SurfaceHeader, Tag } from '../primitives.mjs';
import { CockpitShell } from '../shell.mjs';
import { normalizePath, useCases } from '../store.mjs';
import { text, tr } from '../style.mjs';

export function CaseCard(props) {
      var t = props.t;
      var row = props.row;
      var workspace = props.workspace;
      var busy = props.busy;
      var phase = row.phase ? tr(t, 'phase.' + row.phase, row.phase) : '—';
      var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, '—');
      // A row whose bundle cannot be read is its own state, not an unstarted
      // case: name the failure and refuse an Open that is known to fail.
      if (row.error) {
        return React.createElement('div', { className: 'bsim-case' },
          React.createElement('div', { className: 'bsim-case-head' },
            React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
            React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
          React.createElement('p', { className: 'bsim-case-question', title: String(row.error) }, tr(t, 'cases.unreadableHint')),
          React.createElement('div', { className: 'bsim-case-meta' },
            React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.unreadable')),
            React.createElement(hasDshPrimitives() ? DshButton : 'button', {
              type: 'button',
              disabled: true,
              variant: 'ghost',
              size: 'sm',
              className: 'bsim-button',
            }, tr(t, 'cases.open'))));
      }
      return React.createElement('div', { className: 'bsim-case' },
        React.createElement('div', { className: 'bsim-case-head' },
          React.createElement('span', { className: 'bsim-case-title' }, text(workspace.title, workspace.workspaceId)),
          React.createElement('span', { className: 'bsim-case-slug' }, text(row.slug, '—'))),
        React.createElement('p', { className: 'bsim-case-question' }, caseQuestion(t, row.question)),
        React.createElement('div', { className: 'bsim-case-meta' },
          React.createElement('span', { className: 'bsim-dot' }),
          React.createElement('span', null, phase),
          React.createElement('time', { className: 'bsim-time', dateTime: text(row.updatedAt, ''), title: text(row.updatedAt, '') }, updated),
          row.pending === 'blocked'
            ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.blocked'))
            : row.pending ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'cases.pending')) : null,
          props.current ? React.createElement(Tag, { tone: 'success' }, tr(t, 'cases.current')) : null,
          React.createElement(Tag, { tone: 'neutral' }, caseReadiness(t, row.ready)),
          React.createElement(Tag, { tone: row.session === 'linked' ? 'success' : 'warn' }, tr(t, row.session === 'linked' ? 'cases.linked' : 'cases.unlinked')),
          React.createElement(hasDshPrimitives() ? DshButton : 'button', {
            type: 'button',
            disabled: busy,
            variant: 'primary',
            size: 'sm',
            onClick: props.open,
            className: 'bsim-button bsim-button--primary',
          }, busy ? tr(t, 'cases.opening') : tr(t, 'cases.open'))));
    }

    export function Cases(props) {
      var t = props.t || function (key) { return key; };
      var currentCwd = props.useSessions
        ? props.useSessions(function (state) {
          var session = state && state.byId ? state.byId[props.sessionId] : undefined;
          return session ? session.cwd : undefined;
        })
        : undefined;
      var refreshState = React.useState(0);
      var refresh = refreshState[0];
      var setRefresh = refreshState[1];
      var loaded = useCases(props.workspaces, refresh, props.sessionId);
      var view = loaded.view;
      var joined = joinCases(loaded.items, view.rows, loaded.paths);
      var snapshot = loaded.snapshot;
      var workspaceError = snapshot && snapshot.error
        ? text(snapshot.error.message, String(snapshot.error))
        : null;
      var workspacePending = !snapshot || snapshot.phase !== 'ready';
      var openState = React.useState({ id: null, error: null });
      var opening = openState[0];
      var setOpening = openState[1];
      var pickState = React.useState({ busy: false, error: null, canceled: false, workspace: null });
      var picking = pickState[0];
      var setPicking = pickState[1];
      var retry = function () { setRefresh(refresh + 1); };
      var retryButton = React.createElement('div', { style: { marginTop: 6 } },
        React.createElement('button', { type: 'button', onClick: retry, className: 'bsim-button' }, tr(t, 'cases.refresh')));
      function openSelected(workspaceId, runPath, options) {
        if (typeof props.openCase !== 'function') {
          setOpening({ id: null, error: tr(t, 'cases.noService') });
          return;
        }
        var token = runPath || workspaceId;
        setOpening({ id: token, error: null });
        props.openCase(workspaceId, runPath, options).then(function () {
          setOpening({ id: null, error: null });
        }).catch(function (error) {
          setOpening({ id: null, error: error && error.message ? error.message : String(error) });
        });
      }
      var count = joined.cases.length;
      var header = React.createElement(SurfaceHeader, {
        t: t,
        title: tr(t, 'cases.title'),
        level: count ? tr(t, 'cases.found').replace('{n}', String(count)) : null,
        locale: props.locale,
        actions: React.createElement('div', { style: { display: 'flex', gap: 6, flexShrink: 0 } },
          React.createElement('button', {
            type: 'button',
            onClick: retry,
            className: 'bsim-button',
          }, tr(t, 'cases.refresh'))),
      });
      var panel = function (body) {
        return React.createElement(CockpitShell, { kind: 'cases', header: header, children: body });
      };
      if (!props.workspaces) {
        return panel(React.createElement(StateBox, { error: true }, tr(t, 'cases.noService')));
      }
      if (workspaceError) {
        return panel(React.createElement('div', null,
          React.createElement(StateBox, { error: true }, tr(t, 'cases.error') + ': ' + workspaceError, retryButton)));
      }
      if ((workspacePending || view.loading) && joined.cases.length === 0) {
        return panel(React.createElement(Skeleton, null));
      }
      // A failed refresh keeps the last good rows; only a home with no rows
      // becomes the error page.
      if (view.error && joined.cases.length === 0) {
        return panel(React.createElement('div', null,
          React.createElement(StateBox, { error: true }, tr(t, 'cases.error') + ': ' + view.error, retryButton)));
      }
      if (joined.cases.length === 0) {
        return panel(React.createElement('div', null,
          React.createElement(StateBox, null, tr(t, 'cases.empty')),
          React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.entryHint')),
          React.createElement('p', { className: 'bsim-note' }, tr(t, 'new.taskDetail')),
          React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickHint')),
          React.createElement('div', { style: { marginTop: 8 } },
            React.createElement('button', {
              type: 'button',
              className: 'bsim-button bsim-button--primary',
              disabled: picking.busy || typeof props.pickProject !== 'function',
              onClick: function () {
                if (typeof props.pickProject !== 'function') return;
                setPicking({ busy: true, error: null, canceled: false, workspace: picking.workspace });
                Promise.resolve(props.pickProject()).then(function (picked) {
                  setPicking({ busy: false, error: null, canceled: picked === null, workspace: picked || picking.workspace });
                  if (picked) retry();
                }).catch(function (error) {
                  setPicking({ busy: false, error: error && error.message ? error.message : String(error), canceled: false, workspace: picking.workspace });
                });
              },
            }, picking.busy ? tr(t, 'new.submitting') : tr(t, 'cases.pickProject'))),
          picking.canceled ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.pickCanceled')) : null,
          picking.error ? React.createElement('p', { className: 'bsim-state bsim-state--error' }, tr(t, 'cases.pickFailed') + ': ' + picking.error) : null,
          joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null));
      }
      var openError = opening.error
        ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'cases.openFailed') + ': ' + opening.error)
        : null;
      // The current run is the session's bound run: the host resolves it from the
      // effective working directory (which a viewer session sets), so it wins over
      // the header cwd; the owner row remains the fallback.
      // A host that answers `currentRun` — even with null — has spoken: null means
      // "no run bound", not "fall back to the owner row". The owner row is only a
      // fallback for a legacy projection that carries no `currentRun` key.
      var hostBound = !!view && view.currentRun !== undefined;
      var boundRun = hostBound ? view.currentRun : currentCwd;
      if (!hostBound) {
        for (var boundIndex = 0; boundIndex < joined.cases.length; boundIndex += 1) {
          if (props.sessionId && joined.cases[boundIndex].row.sessionId === props.sessionId) {
            boundRun = joined.cases[boundIndex].row.path;
            break;
          }
        }
      }
      var groups = groupCases(joined.cases, boundRun);
      var renderGroup = function (key, label, items) {
        if (!items.length) return null;
        return React.createElement(Section, { key: key, title: label },
          React.createElement('div', { className: 'bsim-list' }, items.map(function (item) {
            return React.createElement(CaseCard, {
              key: item.row.path,
              t: t,
              locale: props.locale,
              workspace: item.workspace,
              row: item.row,
              current: Boolean(boundRun) && normalizePath(item.row.path) === normalizePath(boundRun),
              busy: opening.id === item.row.path,
              open: function () {
                // The card disabled the button; the closure is guarded too, so a
                // programmatic click cannot start an open that must fail.
                if (item.row.error) return;
                openSelected(item.workspace.workspaceId, item.row.path, {
                  view: item.row.session === 'linked',
                  workspacePath: item.workspace.path,
                });
              },
            });
          })));
      };
      return panel(React.createElement('div', null,
        view.error ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'cases.error') + ': ' + view.error, retryButton) : null,
        openError,
        joined.notRun ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'cases.notRun') + ': ' + joined.notRun) : null,
        renderGroup('needsYou', tr(t, 'cases.needsYou'), groups.needsYou),
        renderGroup('active', tr(t, 'cases.active'), groups.active),
        renderGroup('closed', tr(t, 'cases.closed'), groups.closed)));
    }
