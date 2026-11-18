// Client module: surfaces/cases.js.

import { React } from '../react.mjs';
import { caseQuestion, caseReadiness, groupCases, joinCases } from '../cases.mjs';
import { MAX_NEW_BP_BYTES } from '../constants.mjs';
import { localeOf, relativeTime } from '../helpers.mjs';
import { Section, Skeleton, StateBox, SurfaceHeader, Tag } from '../primitives.mjs';
import { CockpitShell } from '../shell.mjs';
import { normalizePath, useCases } from '../store.mjs';
import { text, tr, trParams } from '../style.mjs';

export function CaseCard(props) {
      var t = props.t;
      var row = props.row;
      var workspace = props.workspace;
      var busy = props.busy;
      var phase = row.phase ? tr(t, 'phase.' + row.phase, row.phase) : '—';
      var updated = relativeTime(row.updatedAt, localeOf(props)) || text(row.updatedAt, '—');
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
          React.createElement('button', {
            type: 'button',
            disabled: busy,
            onClick: props.open,
            className: 'bsim-button bsim-button--primary',
          }, busy ? tr(t, 'cases.opening') : tr(t, 'cases.open'))));
    }

    /**
     * The inputs the entry still needs before it can submit. Kept pure so the
     * contract test can prove the copy names the missing input, not just that a
     * button is disabled.
     */
    export function newCaseMissing(t, form) {
      var missing = [];
      if (!String((form && form.question) || '').trim()) missing.push(tr(t, 'new.needQuestion'));
      if (!String((form && form.bpText) || '').trim()) missing.push(tr(t, 'new.needBp'));
      return missing;
    }

    export function NewCaseForm(props) {
      var t = props.t;
      var state = React.useState({ question: '', slug: '', bpText: '', runType: 'decision_review', language: localeOf(props), sensitivity: 'public', advanced: false, busy: false, error: null, created: null, workspace: props.workspace || '' });
      var form = state[0];
      var setForm = state[1];
      var update = function (patch) {
        setForm(function (current) { return Object.assign({}, current, patch); });
      };
      var effectiveWorkspace = (form.workspace || props.workspace || '').trim();
      var missing = newCaseMissing(t, form);
      var byteLength = function (text) { return new TextEncoder().encode(text).length; };
      var pickWorkspace = function () {
        if (typeof props.pickProject !== 'function') {
          update({ error: tr(t, 'cases.noService') });
          return undefined;
        }
        update({ busy: true, error: null });
        return Promise.resolve(props.pickProject()).then(function (picked) {
          update({ busy: false, workspace: picked || form.workspace });
        }).catch(function (error) {
          update({ busy: false, error: error && error.message ? error.message : String(error) });
        });
      };
      var submit = function (event) {
        if (event && typeof event.preventDefault === 'function') event.preventDefault();
        if (form.busy || !form.question.trim() || !form.bpText.trim()) return undefined;
        if (!effectiveWorkspace) {
          update({ error: tr(t, 'new.workspaceRequired') });
          return undefined;
        }
        if (form.sensitivity === 'secret') {
          update({ error: tr(t, 'new.secretBlocked') });
          return undefined;
        }
        if (form.sensitivity === 'mixed' && !window.confirm(tr(t, 'new.mixedConfirm'))) return undefined;
        if (byteLength(form.bpText) > MAX_NEW_BP_BYTES) {
          update({ error: tr(t, 'new.tooLarge') });
          return undefined;
        }
        update({ busy: true, error: null });
        return props.onCreate({ question: form.question, slug: form.slug, bpText: form.bpText, runType: form.runType, language: form.language, workspace: effectiveWorkspace })
          .then(function (created) { update({ busy: false, created: created }); })
          .catch(function (error) { update({ busy: false, error: error && error.message ? error.message : String(error) }); });
      };
      var readFile = function (event) {
        var file = event && event.target && event.target.files ? event.target.files[0] : null;
        if (!file) return;
        var reader = new FileReader();
        reader.onload = function () {
          var text = String(reader.result || '');
          if (byteLength(text) > MAX_NEW_BP_BYTES) {
            update({ bpText: '', error: tr(t, 'new.tooLarge') });
            return;
          }
          update({ bpText: text, error: null });
        };
        reader.onerror = function () {
          update({ bpText: '', error: tr(t, 'new.readFailed') });
        };
        reader.readAsText(file);
      };
      var children = [
        React.createElement('div', { className: 'bsim-note', key: 'task' },
          React.createElement('p', null, tr(t, 'new.task')),
          React.createElement('p', null, tr(t, 'new.taskDetail')),
          React.createElement('p', null, tr(t, 'new.nonGoals'))),
        React.createElement('div', { className: 'bsim-field', key: 'workspace' },
          React.createElement('span', null, tr(t, 'new.workspace')),
          React.createElement('div', { style: { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' } },
            React.createElement('code', null, effectiveWorkspace || tr(t, 'new.workspaceRequired')),
            React.createElement('button', {
              type: 'button',
              className: 'bsim-button',
              disabled: form.busy || typeof props.pickProject !== 'function',
              onClick: pickWorkspace,
            }, tr(t, 'new.pickWorkspace')))),
        React.createElement('label', { className: 'bsim-field', key: 'q' },
          React.createElement('span', null, tr(t, 'new.question')),
          React.createElement('input', {
            value: form.question,
            placeholder: tr(t, 'new.questionHint'),
            onChange: function (event) { update({ question: event.target.value }); },
          })),
        React.createElement('label', { className: 'bsim-field', key: 'slug' },
          React.createElement('span', null, tr(t, 'new.slug')),
          React.createElement('input', {
            value: form.slug,
            placeholder: 'dach-2026',
            onChange: function (event) { update({ slug: event.target.value }); },
          })),
        React.createElement('label', { className: 'bsim-field', key: 'bp' },
          React.createElement('span', null, tr(t, 'new.bp')),
          React.createElement('textarea', {
            value: form.bpText,
            onChange: function (event) { update({ bpText: event.target.value }); },
          }),
          React.createElement('input', { type: 'file', accept: '.md,.markdown,.txt,text/plain', onChange: readFile })),
        React.createElement('p', { className: 'bsim-note', key: 'storage' }, tr(t, 'new.storageNote')),
        React.createElement('label', { className: 'bsim-field', key: 'sens' },
          React.createElement('span', null, tr(t, 'new.sensitivity')),
          React.createElement('select', {
            value: form.sensitivity,
            onChange: function (event) { update({ sensitivity: event.target.value }); },
          },
          React.createElement('option', { value: 'public' }, 'public'),
          React.createElement('option', { value: 'restricted' }, 'restricted'),
          React.createElement('option', { value: 'mixed' }, 'mixed'),
          React.createElement('option', { value: 'secret' }, 'secret'))),
      ];
      if (form.sensitivity === 'restricted') {
        children.push(React.createElement('p', { className: 'bsim-note', key: 'restricted' }, tr(t, 'new.restrictedNotice')));
      }
      children.push(React.createElement('label', { className: 'bsim-field', key: 'advanced' },
        React.createElement('span', null, tr(t, 'new.advanced')),
        React.createElement('input', {
          type: 'checkbox',
          checked: form.advanced,
          onChange: function (event) { update({ advanced: event.target.checked }); },
        })));
      if (form.advanced) {
        children.push(React.createElement('label', { className: 'bsim-field', key: 'type' },
          React.createElement('span', null, tr(t, 'new.type')),
          React.createElement('select', {
            value: form.runType,
            onChange: function (event) { update({ runType: event.target.value }); },
          },
          React.createElement('option', { value: 'decision_review' }, tr(t, 'level.decision')),
          React.createElement('option', { value: 'stress_test' }, tr(t, 'level.stress')),
          React.createElement('option', { value: 'quick_review' }, tr(t, 'level.quick')))));
      }
      children.push(React.createElement('label', { className: 'bsim-field', key: 'language' },
        React.createElement('span', null, tr(t, 'new.language')),
        React.createElement('select', {
          value: form.language,
          onChange: function (event) { update({ language: event.target.value }); },
        },
        React.createElement('option', { value: 'zh' }, tr(t, 'language.zh')),
        React.createElement('option', { value: 'en' }, tr(t, 'language.en'))),
        React.createElement('span', { className: 'bsim-note' }, tr(t, 'new.languageHint'))));
      if (form.error) {
        children.push(React.createElement('p', { className: 'bsim-state bsim-state--error', key: 'error' }, form.error));
      }
      if (form.created) {
        children.push(React.createElement('p', { className: 'bsim-note', key: 'created' },
          form.created.session === 'pending'
            ? trParams(t, 'new.pendingLink', { id: form.created.runId })
            : trParams(t, 'new.created', { id: form.created.runId })));
      }
      if (missing.length > 0) {
        children.push(React.createElement('p', { className: 'bsim-note', key: 'missing' },
          trParams(t, 'new.missing', { fields: missing.join(props.locale === 'en' ? ', ' : '、') })));
      }
      children.push(React.createElement('div', { className: 'bsim-form-actions', key: 'actions' },
        React.createElement('button', {
          type: 'submit',
          className: 'bsim-button bsim-button--primary',
          disabled: form.busy || !form.question.trim() || !form.bpText.trim() || form.sensitivity === 'secret',
        }, form.busy ? tr(t, 'new.submitting') : tr(t, 'new.submit'))));
      return React.createElement('form', { className: 'bsim-form', onSubmit: submit }, children);
    }

    export function NewCaseTab(props) {
      var t = props.t;
      var currentCwd = props.useSessions
        ? props.useSessions(function (state) {
          var session = state && state.byId ? state.byId[props.sessionId] : undefined;
          return session ? session.cwd : undefined;
        })
        : undefined;
      var state = React.useState(currentCwd || '');
      var workspace = state[0];
      var setWorkspace = state[1];
      React.useEffect(function () {
        if (workspace || typeof fetch !== 'function') return undefined;
        var alive = true;
        fetch('/bizsim/workspace', { cache: 'no-store' })
          .then(function (response) { return response.ok ? response.json() : null; })
          .then(function (data) {
            if (alive && data && data.workspace && data.exists) setWorkspace(data.workspace);
          })
          .catch(function () { /* the picker is the fallback */ });
        return function () { alive = false; };
      }, [workspace]);
      return React.createElement(CockpitShell, {
        kind: 'cockpit',
        header: React.createElement(SurfaceHeader, { t: t, title: tr(t, 'new.title'), locale: props.locale }),
        children: React.createElement(NewCaseForm, {
          t: t,
          locale: props.locale,
          workspace: workspace,
          pickProject: props.pickProject,
          onCreate: props.onCreate,
        }),
      });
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
      var loaded = useCases(props.workspaces, refresh);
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
      function openSelected(workspaceId, runPath, view) {
        if (typeof props.openCase !== 'function') {
          setOpening({ id: null, error: tr(t, 'cases.noService') });
          return;
        }
        var token = runPath || workspaceId;
        setOpening({ id: token, error: null });
        props.openCase(workspaceId, runPath, { view: Boolean(view) }).then(function () {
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
      // The current run is the session's bound run; a session opened on the
      // project directory has no run path there, so the rows' sessionId is the
      // authoritative binding.
      var boundRun = currentCwd;
      for (var boundIndex = 0; boundIndex < joined.cases.length; boundIndex += 1) {
        if (props.sessionId && joined.cases[boundIndex].row.sessionId === props.sessionId) {
          boundRun = joined.cases[boundIndex].row.path;
          break;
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
              current: (props.sessionId && item.row.sessionId === props.sessionId)
                || normalizePath(item.row.path) === normalizePath(boundRun),
              busy: opening.id === item.row.path,
              open: function () { openSelected(item.workspace.workspaceId, item.row.path, item.row.session === 'linked'); },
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
