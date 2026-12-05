// Client module: surfaces/process.js.

import { React } from '../react.mjs';
import { DshButton, DshStateDot } from '../dsh-primitives.mjs';
import { RunSetState, confidenceDisplay, localeOf, projectionState, relativeTime, toneForReadiness } from '../helpers.mjs';
import { EvidenceFooter, FinalLink, Paragraph, Row, Section, Skeleton, StateBox, SurfaceHeader, Tag, ValidationConditions } from '../primitives.mjs';
import { CockpitShell } from '../shell.mjs';
import { cwdKey, useProcess, useProjection } from '../store.mjs';
import { exceptionText, summaryText, text, tr, trParams, verdictLabel } from '../style.mjs';

export function subagentChatAddress(parentSessionId, childSessionId, mode) {
  var validMode = mode === 'one-shot' || mode === 'continuable' ? mode : 'unknown';
  return 'dsh-resource://subagentchat/session/' + encodeURIComponent(String(childSessionId || ''))
    + '?parent=' + encodeURIComponent(String(parentSessionId || ''))
    + '&mode=' + encodeURIComponent(validMode);
}

function collectSubagents(d) {
  var list = Array.isArray(d && d.subagents) ? d.subagents : [];
  return list.filter(function (item) { return item && item.sessionId; });
}

export function ProcessTab(props) {
      var t = props.t;
      var cwd = props.useSessions
        ? props.useSessions(function (state) {
          var session = state && state.byId ? state.byId[props.sessionId] : undefined;
          return session ? session.cwd : undefined;
        })
        : undefined;
      var key = cwdKey(props, cwd);
      var base = useProjection(key);
      var detail = useProcess(key);
      var p = base.data;
      var d = detail.data;
      var level = p && p.run ? p.run.id : null;
      var readiness = p && p.readiness && p.readiness.state
        ? { label: tr(t, 'readiness.' + p.readiness.state, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
        : null;
      var body = null;
      if (!cwd && !props.sessionId) {
        body = React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
      } else if (base.loading && !p) {
        body = React.createElement(Skeleton, null);
      } else if (projectionState(base).kind === 'run-set') {
        body = React.createElement(RunSetState, { t: t, workspace: projectionState(base).workspace, runSet: cwd });
      } else if (projectionState(base).kind === 'no-case') {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.noCase')),
          React.createElement('div', null, tr(t, 'brief.noCaseHint')));
      } else if (!p) {
        body = React.createElement(StateBox, { error: true }, tr(t, 'brief.error'));
      } else if (p.legacy) {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.legacy')),
          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      } else if (detail.loading && !d) {
        body = React.createElement(Skeleton, null);
      } else if (!d) {
        body = React.createElement(StateBox, { error: true }, tr(t, 'process.error'));
      } else if (p.readiness && p.readiness.state === 'not_ready' && !d) {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.notReady')),
          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: p.run && p.run.path, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      } else {
        body = processDocument({ t: t, p: p, d: d, cwd: cwd, sessionId: props.sessionId, locale: props.locale, openDocument: props.openDocument, openResource: props.openResource });
      }
      if (props.embedded) {
        return React.createElement('div', { className: 'bsim-embedded' }, body);
      }
      var header = React.createElement(SurfaceHeader, {
        t: t,
        title: tr(t, 'process.title'),
        level: level,
        readiness: readiness,
        asOf: p && p.run ? p.run.as_of : null,
        locale: props.locale,
      });
      return React.createElement(CockpitShell, {
        kind: 'process',
        header: header,
        children: body,
      });
    }

    export function processDocument(props) {
      var t = props.t;
      var p = props.p;
      var d = props.d;
      var scope = d.scope || { kind: 'unknown', counts: {} };
      var scopeText = scope.kind === 'simulated'
        ? tr(t, 'process.scopeSimulated')
        : scope.kind === 'human'
          ? tr(t, 'process.scopeHuman')
          : scope.kind === 'mixed'
            ? trParams(t, 'process.scopeMixed', { o: (scope.counts && scope.counts.operator) || 0, u: (scope.counts && scope.counts.user) || 0 })
            : tr(t, 'process.scopeUnknown');
      var scopeTone = scope.kind === 'simulated' || scope.kind === 'mixed' ? 'warn' : 'neutral';
      var gaps = (p.brief && p.brief.gaps) || [];
      var trigger = p.brief && p.brief.call ? p.brief.call.trigger : null;
      var exceptions = (d.phases || []).filter(function (phase) { return phase.exception; });
      var attempts = (d.gates || []).reduce(function (sum, gate) { return sum + (gate.attempts || 0); }, 0);
      var fails = (d.gates || []).reduce(function (sum, gate) { return sum + (gate.fails || 0); }, 0);
      var techTitle = tr(t, 'process.techDetail') + ' · ' + trParams(t, 'process.techSummary', { attempts: attempts, fails: fails });
      var subagents = collectSubagents(d);
      var rawConditions = Array.isArray(d.conditions) && d.conditions.length
        ? d.conditions
        : (p && p.process && Array.isArray(p.process.conditions) ? p.process.conditions : []);
      var conditions = rawConditions.filter(Boolean);
      var detailErrors = Array.isArray(d.errors) ? d.errors.filter(Boolean) : [];
      return React.createElement('div', { className: 'bsim-doc' },
        detailErrors.length
          ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } },
            React.createElement('div', null, tr(t, 'process.degraded')),
            React.createElement('div', { className: 'bsim-note', style: { marginTop: 4, marginBottom: 0 } }, detailErrors.slice(0, 5).join('; ')))
          : null,
        React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 8 } },
          React.createElement(Tag, { tone: scopeTone }, scopeText),
          React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'process.notBoard'))),
        exceptions.length
          ? React.createElement(Section, { title: tr(t, 'process.exceptionTitle') },
            exceptions.map(function (phase) {
              return React.createElement('p', { key: phase.id, className: 'bsim-exception' },
                tr(t, 'phase.' + phase.id, phase.id) + ': ' + exceptionText(t, phase.exception));
            }))
          : null,
        React.createElement(Section, { title: tr(t, 'process.phases') },
          React.createElement('div', { className: 'bsim-rail' },
            d.phases.map(function (phase) {
              var stage = phase.stage || phase.state;
              var stageLabel = tr(t, 'process.stage.' + stage, stage);
              return React.createElement('div', {
                key: phase.id,
                className: 'bsim-phase' + (stage === 'active' ? ' bsim-phase--current' : '') + (stage === 'blocked' ? ' bsim-phase--blocked' : ''),
              },
              React.createElement(DshStateDot, { state: stage, style: { marginTop: 5 } }),
              React.createElement('span', { className: 'bsim-phase-id' }, tr(t, 'phase.' + phase.id, phase.id)),
              React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, stageLabel),
              React.createElement('div', { className: 'bsim-phase-meta' },
                React.createElement('span', null, summaryText(t, phase.summary)),
                phase.exception
                  ? React.createElement('span', { className: 'bsim-exception' }, exceptionText(t, phase.exception))
                  : null));
            }))),
        React.createElement('details', { className: 'bsim-tech' },
          React.createElement('summary', null, techTitle),
          React.createElement('div', { style: { marginTop: 6 } },
            (d.phases || []).map(function (phase) {
              return React.createElement('div', { key: phase.id, className: 'bsim-tech-phase' },
                React.createElement('strong', null, tr(t, 'phase.' + phase.id, phase.id)),
                (phase.gates || []).map(function (gate) {
                  return React.createElement(Row, {
                    key: gate.gate,
                    label: gate.gate,
                    value: gate.last + ' · ' + gate.attempts + ' / ' + gate.fails,
                  });
                }));
            }),
            React.createElement('div', null,
              React.createElement('span', { className: 'bsim-note' }, d.checks.total + ' → ' + d.checks.shown),
              d.truncated ? React.createElement(Tag, { tone: 'warn' }, tr(t, 'process.truncated')) : null),
            d.checks.rows && d.checks.rows.length
              ? React.createElement('div', { style: { marginTop: 4 } },
                d.checks.rows.slice(-10).reverse().map(function (row) {
                  return React.createElement(Row, {
                    key: row.at + row.gate + row.result,
                    label: row.gate,
                    value: row.result + ' · ' + (relativeTime(row.at, localeOf(props)) || row.at),
                  });
                }))
              : React.createElement(Paragraph, { muted: true }, tr(t, 'process.noChecks')))),
        d.verdicts && d.verdicts.length
          ? React.createElement(Section, { title: tr(t, 'process.verdicts') },
            d.verdicts.map(function (verdict) {
              return React.createElement('div', { key: verdict.lens, className: 'bsim-verdict' },
                React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
                  React.createElement('strong', null, verdict.lens),
                  React.createElement(Tag, { tone: verdict.verdict === 'conditional' ? 'warn' : (verdict.verdict === 'oppose' || verdict.verdict === 'strong_oppose' ? 'danger' : 'neutral') }, verdictLabel(t, verdict.verdict)),
                  (function () {
                    var conf = confidenceDisplay(verdict.confidence);
                    return conf ? React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, conf.spaced) : null;
                  }())),
                verdict.dissent
                  ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'process.dissent') + ': ' + verdict.dissent)
                  : null);
            }))
          : null,
        d.pev && d.pev.iteration
          ? React.createElement(Section, { title: tr(t, 'process.pev') },
            React.createElement('div', { style: { display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' } },
              React.createElement(Tag, { tone: d.pev.verdict === 'pass' ? 'success' : 'danger' }, tr(t, 'process.verdict.' + d.pev.verdict, d.pev.verdict || '—')),
              React.createElement('span', { className: 'bsim-note', style: { margin: 0 } },
                d.pev.iteration + ' · ' + tr(t, 'process.findings') + ' ' + d.pev.findings.total
                + ' (' + d.pev.findings.minor + ' ' + tr(t, 'process.minor', 'minor')
                + ' / ' + d.pev.findings.major + ' ' + tr(t, 'process.major', 'major')
                + ' / ' + d.pev.findings.critical + ' ' + tr(t, 'process.critical', 'critical') + ')')),
            d.pev.items && d.pev.items.length
              ? React.createElement('div', { style: { marginTop: 6 } }, d.pev.items.map(function (item) {
                var sev = item && item.severity ? String(item.severity) : '';
                var sevLabel = sev ? tr(t, 'process.' + sev.toLowerCase(), sev) : '';
                return React.createElement(Paragraph, { key: item.id, muted: true },
                  item.id + ' ' + sevLabel + ' — ' + item.summary);
              }))
              : null,
            React.createElement(ValidationConditions, { t: t, conditions: conditions }))
          : (conditions.length
            ? React.createElement(Section, { title: tr(t, 'process.conditions') },
              React.createElement(ValidationConditions, { t: t, conditions: conditions, hideTitle: true }))
            : null),
        d.hitl && d.hitl.length
          ? React.createElement(Section, { title: tr(t, 'process.hitl') },
            d.hitl.map(function (row) {
              return React.createElement(Row, {
                key: row.id,
                label: row.id + ' · ' + tr(t, 'hitl.' + row.type, row.type),
                value: tr(t, 'hitl.option.' + row.option, row.option) + ' · ' + tr(t, 'hitl.owner.' + row.owner, row.owner) + ' · ' + tr(t, 'hitl.status.' + row.status, row.status),
              });
            }))
          : null,
        gaps.length
          ? React.createElement(Section, { title: tr(t, 'process.gaps') },
            gaps.map(function (item) {
              var impact = text(item.impact, text(item.why, tr(t, 'view.notProvided')));
              return React.createElement(Paragraph, { key: item.gap, muted: true },
                text(item.gap, '') + (item.critical ? ' (' + tr(t, 'process.critical', 'critical') + ')' : '')
                + ' — ' + tr(t, 'brief.impact') + ': ' + impact
                + (item.route ? ' · ' + tr(t, 'view.route') + ': ' + text(item.route, '') : '')
                + (item.owner ? ' · ' + tr(t, 'brief.gapOwner') + ': ' + text(item.owner, '') : ''));
            }))
          : null,
        trigger
          ? React.createElement(Section, { title: tr(t, 'view.trigger') },
            React.createElement(Paragraph, null, trigger))
          : null,
        subagents.length && props.sessionId && typeof props.openResource === 'function'
          ? React.createElement(Section, { title: tr(t, 'process.subagentSection') },
            React.createElement('div', { className: 'bsim-doc-actions' }, subagents.map(function (sub) {
              var available = sub.available !== false;
              var label = tr(t, 'process.openSubagent') + (sub.role ? ' (' + sub.role + ')' : '');
              return React.createElement(DshButton, {
                key: sub.sessionId,
                variant: 'ghost',
                size: 'sm',
                disabled: !available,
                title: available ? undefined : tr(t, 'process.subagentUnavailable'),
                onClick: available ? function () {
                  props.openResource(subagentChatAddress(props.sessionId, sub.sessionId, sub.mode), { preferNewPane: true });
                } : undefined,
              }, available ? label : label + ' · ' + tr(t, 'process.subagentUnavailable'));
            })))
          : null,
        EvidenceFooter({
          t: t, cwd: props.cwd, sessionId: props.sessionId, runPath: p.run && p.run.path,
          finalExists: Boolean(p && p.final && p.final.exists === true),
          openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
          steps: p.process && p.process.steps,
        }));
    }
