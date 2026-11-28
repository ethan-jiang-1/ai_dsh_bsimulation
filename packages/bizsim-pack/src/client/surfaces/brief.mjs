// Client module: surfaces/brief.js.

import { React } from '../react.mjs';
import { DshButton, DshMarkdown, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
import { RunSetState, localeOf, projectionState, relativeTime, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
import { AskOptions, EvidenceFooter, FinalLink, Meter, NotReadyTechDetails, Paragraph, Row, Section, Skeleton, StateBox, SurfaceHeader, Tag, missingCategoryKey } from '../primitives.mjs';
import { CockpitShell } from '../shell.mjs';
import { cwdKey, retainDecisionView, useProjection } from '../store.mjs';
import { reliabilityText, reversibilityLabel, text, tr, trParams } from '../style.mjs';


/** Against rows are authored JSON; a non-object row is skipped, never dereferenced. */
function objectRows(value) {
  return Array.isArray(value) ? value.filter(function (item) { return item && typeof item === 'object'; }) : [];
}

    // --- Surface renderers: Brief, Decision, Cases, Process ---
    export function briefNotReady(props) {
      var t = props.t || function (key) { return key; };
      var p = props.p || {};
      var missing = Array.isArray(p.missing) ? p.missing : [];
      var completeness = p.readiness && p.readiness.completeness;
      var briefMissing = missing.find(function (item) { return item && item.field === 'brief'; });
      var unreadable = briefMissing && (completeness === 'unreadable:brief'
        || (!completeness && /unreadable|not valid JSON|Unexpected end|parse/i.test(String(briefMissing.why || ''))));
      var runPath = p.run ? p.run.path : null;
      var finalExists = Boolean(p.final && p.final.exists === true);
      if (unreadable) {
        return React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.unreadable')),
          React.createElement('div', null, tr(t, 'brief.unreadableHint')),
          React.createElement('div', { className: 'bsim-note' }, String(briefMissing.why || '')),
          React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      }
      var seen = {};
      var humanItems = [];
      missing.forEach(function (item) {
        var key = missingCategoryKey(item && item.field);
        if (!seen[key]) {
          seen[key] = true;
          humanItems.push(key);
        }
      });
      if (humanItems.length === 0) humanItems.push('brief.missingOther');
      var phase = p.run && p.run.phase ? tr(t, 'phase.' + p.run.phase, p.run.phase) : null;
      var canDraft = Boolean(props.inputActions && typeof props.inputActions.setDraft === 'function');
      return React.createElement(StateBox, null,
        React.createElement('div', { className: 'bsim-notready-head' },
          React.createElement('strong', null, tr(t, 'brief.notReady')),
          phase ? React.createElement(Tag, { tone: 'neutral' }, phase) : null),
        React.createElement('p', { className: 'bsim-notready-lead' }, tr(t, 'brief.notReadyLead')),
        React.createElement('ul', { className: 'bsim-notready-list' }, humanItems.map(function (key) {
          return React.createElement('li', { key: key }, tr(t, key));
        })),
        canDraft
          ? React.createElement('div', { className: 'bsim-notready-actions' },
            React.createElement(DshButton, {
              variant: 'primary',
              size: 'sm',
              onClick: function () {
                props.inputActions.setDraft(tr(t, 'brief.notReadyDraft'));
                if (typeof props.openView === 'function') props.openView('chat', '');
              },
            }, tr(t, 'brief.askInChat')))
          : null,
        React.createElement(NotReadyTechDetails, { t: t, missing: missing }),
        React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
    }

    export function Brief(props) {
      var t = props.t;
      var cwd = props.useSessions
        ? props.useSessions(function (state) {
          var session = state && state.byId ? state.byId[props.sessionId] : undefined;
          return session ? session.cwd : undefined;
        })
        : undefined;
      var key = cwdKey(props, cwd);
      var view = useProjection(key);
      var bindRef = React.useRef(null);
      React.useEffect(function () {
        if (!props.sessionId || !cwd) return undefined;
        if (!view.failure || view.failure.code !== 'no-run') return undefined;
        var alive = true;
        fetch('/bizsim/cases', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ paths: [cwd] }),
          cache: 'no-store',
        })
          .then(function (response) { return response.ok ? response.json() : null; })
          .then(function (data) {
            if (!alive || !data) return undefined;
            var rows = data.cases || [];
            var match = null;
            for (var i = 0; i < rows.length; i += 1) {
              var runs = rows[i] && rows[i].runs ? rows[i].runs : [];
              for (var j = 0; j < runs.length; j += 1) {
                if (runs[j].isRun && runs[j].sessionId === props.sessionId) { match = runs[j]; break; }
              }
              if (match) break;
            }
            if (!match) return undefined;
            var token = props.sessionId + '|' + match.path;
            if (bindRef.current === token) return undefined;
            bindRef.current = token;
            return fetch('/bizsim/session/enter', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: props.sessionId, run: match.path }),
              cache: 'no-store',
            }).then(function (response) {
              if (!response.ok) {
                // A refused bind is not a successful one; let the next
                // projection poll retry instead of pinning the token forever.
                bindRef.current = null;
                return;
              }
              if (typeof view.reload === 'function') view.reload();
            }).catch(function () { bindRef.current = null; });
          })
          .catch(function () {});
        return function () { alive = false; };
      }, [props.sessionId, cwd, view.failure]);
      var p = view.data;
      var level = null;
      var readiness = null;
      var body = null;
      if (p) {
        level = p.process && p.process.level ? tr(t, 'level.' + p.process.level, p.process.level) : null;
        readiness = p.readiness && p.readiness.state
          ? { label: tr(t, 'readiness.' + p.readiness.state, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
          : null;
      }
      var runPath = p && p.run ? p.run.path : null;
      if (!cwd && !props.sessionId) {
        body = React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
      } else if (view.loading && !p) {
        body = React.createElement(Skeleton, null);
      } else if (projectionState(view).kind === 'run-set') {
        body = React.createElement(RunSetState, { t: t, workspace: projectionState(view).workspace, runSet: cwd });
      } else if (projectionState(view).kind === 'no-case') {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.noCase')),
          React.createElement('div', null, tr(t, 'brief.noCaseHint')));
      } else if (!p) {
        body = React.createElement(StateBox, { error: true }, tr(t, 'brief.error'));
      } else if (p.legacy) {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.legacy')),
          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      } else if (p.readiness.state === 'not_ready') {
        body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, inputActions: props.inputActions });
      } else {
        body = briefDocument({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument });
      }
      if (props.embedded) {
        return React.createElement('div', { className: 'bsim-embedded' }, body);
      }
      var caseId = p && p.run ? p.run.id : null;
      var header = React.createElement(SurfaceHeader, {
        t: t,
        title: tr(t, 'brief.title'),
        level: [level, caseId].filter(Boolean).join(' · ') || null,
        readiness: readiness,
        asOf: p && p.run ? p.run.as_of : null,
        locale: props.locale,
      });
      return React.createElement(CockpitShell, {
        kind: 'cockpit',
        header: header,
        children: body,
      });
    }

    export function briefDocument(props) {
      var t = props.t;
      var p = props.p;
      var cwd = props.cwd;
      var b = p.brief || {};
      var call = b.call || {};
      var crux = b.crux || [];
      var ask = b.ask || {};
      var against = b.against || {};
      var gaps = b.gaps || [];
      var degraded = p.errors && p.errors.length > 0;
      var recommendation = call.recommendation ? tr(t, 'recommendation.' + call.recommendation, call.recommendation) : null;
      var confidence = call.confidence ? tr(t, 'confidence.' + call.confidence, call.confidence) : null;
      var counter = [];
      objectRows(against.dissent).slice(0, 2).forEach(function (item) {
        counter.push({
          label: tr(t, 'brief.againstDissent') + ' ' + text(item.lens, ''),
          body: text(item.claim, '') + (item.what_would_resolve || item.resolved_by ? ' — ' + tr(t, 'view.resolve', 'resolve') + ': ' + text(item.what_would_resolve, item.resolved_by) : ''),
        });
      });
      if (counter.length === 0) {
        objectRows(against.red_team).slice(0, 2).forEach(function (item) {
          counter.push({
            label: tr(t, 'brief.againstRedTeam'),
            body: text(item.failure_mode, '') + (item.kill_criterion ? ' — ' + tr(t, 'view.trigger') + ': ' + text(item.kill_criterion, '') : ''),
          });
        });
      }
      var next = p.ask && p.ask.hitl
        ? (p.ask.hitl.type === 'blocked'
          ? tr(t, 'hitl.blocked') + (p.ask.hitl.reason ? ' — ' + p.ask.hitl.reason : '')
          : trParams(t, 'brief.hitl', { type: tr(t, 'hitl.' + p.ask.hitl.type, p.ask.hitl.type) }))
        : tr(t, 'brief.noHuman');
      var heroTone = call.recommendation ? ' bsim-hero--' + String(call.recommendation).replace(/[^a-z_]/gi, '') : '';
      var runPath = p.run ? p.run.path : null;
      return React.createElement('div', { className: 'bsim-doc' },
        degraded ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'brief.degraded')) : null,
        React.createElement('section', { className: 'bsim-hero' + heroTone },
          React.createElement('div', { className: 'bsim-hero-meta' },
            recommendation ? React.createElement(Tag, { tone: toneForRecommendation(call.recommendation) }, recommendation) : null,
            confidence ? React.createElement('span', { className: 'bsim-hero-confidence' }, confidence, React.createElement(Meter, { level: call.confidence, label: confidence })) : null),
          (hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText)
            ? React.createElement(DshMarkdown, { className: 'bsim-hero-reason', text: text(call.confidence_reason, '') })
            : React.createElement('p', { className: 'bsim-hero-reason' }, text(call.confidence_reason, ''))),
          React.createElement(Row, { label: tr(t, 'view.owner'), value: call.owner }),
          React.createElement(Row, { label: tr(t, 'view.clock'), value: call.clock }),
          call.reversibility ? React.createElement(Row, { label: tr(t, 'view.reversibility'), value: reversibilityLabel(t, call.reversibility) }) : null,
          call.review_date ? React.createElement(Row, { label: tr(t, 'view.review'), value: call.review_date }) : null,
          call.trigger ? React.createElement(Row, { label: tr(t, 'view.trigger'), value: call.trigger }) : null,
          React.createElement('p', { className: 'bsim-note bsim-reliability' },
            React.createElement('strong', null, tr(t, 'process.reliability') + ': '),
            reliabilityText(t, p.reliability))),
        crux.length ? React.createElement(Section, { title: tr(t, 'brief.crux') },
          crux.slice(0, 3).map(function (item, index) {
            var status = item.status ? tr(t, 'crux.' + item.status, item.status) : null;
            return React.createElement('div', { key: index, className: 'bsim-crux' },
              React.createElement('div', { className: 'bsim-crux-head' },
                React.createElement('span', { className: 'bsim-crux-claim' }, text(item.claim, '')),
                status ? React.createElement(Tag, { tone: item.status === 'verified' ? 'success' : (item.status === 'rejected' ? 'danger' : 'neutral') }, status) : null),
              item.why ? React.createElement('p', { className: 'bsim-crux-why' }, text(item.why, '')) : null,
              item.falsifier ? React.createElement('p', { className: 'bsim-note' }, tr(t, 'brief.falsifier') + ': ' + text(item.falsifier, '')) : null);
          })) : null,
        React.createElement(Section, { title: tr(t, 'brief.against') },
          counter.length
            ? React.createElement('div', null, counter.map(function (item, index) {
              return React.createElement(Paragraph, { key: index, muted: true }, item.label + ': ' + item.body);
            }))
            : React.createElement(Paragraph, { muted: true }, tr(t, 'brief.noAgainst'))),
        React.createElement(Section, { title: tr(t, 'brief.gaps') },
          gaps.length
            ? React.createElement('div', null, gaps.slice(0, 3).map(function (item, index) {
              var impact = text(item.impact, text(item.why, tr(t, 'view.notProvided')));
              return React.createElement(Paragraph, { key: index, muted: true },
                text(item.gap, '') + ' — ' + tr(t, 'brief.impact') + ': ' + impact
                + (item.route ? ' · ' + tr(t, 'view.route') + ': ' + text(item.route, '') : '')
                + (item.owner ? ' · ' + tr(t, 'brief.gapOwner') + ': ' + text(item.owner, '') : '')
                + (item.due ? ' · ' + tr(t, 'brief.gapDue') + ': ' + text(item.due, '') : ''));
            }))
            : React.createElement(Paragraph, { muted: true }, tr(t, 'brief.noGaps'))),
        React.createElement(Section, { title: tr(t, 'brief.ask') },
          React.createElement('div', { className: 'bsim-ask' },
            React.createElement('p', { className: 'bsim-ask-question' }, text(ask.question, '')),
            React.createElement(AskOptions, { t: t, ask: ask, footnote: tr(t, 'brief.answer') }))),
        React.createElement('p', { className: 'bsim-next' },
          React.createElement('strong', null, tr(t, 'brief.next') + ': '), next),
        EvidenceFooter({
          t: t, cwd: cwd, sessionId: props.sessionId, runPath: runPath,
          finalExists: Boolean(p.final && p.final.exists === true),
          openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
          steps: p.process && p.process.steps,
        }));
    }

    export function DecisionView(props) {
      var t = props.t || function (key) { return key; };
      var cwd = props.cwd;
      var key = cwdKey(props, cwd);
      var view = useProjection(key);
      React.useEffect(function () { return retainDecisionView(); }, []);
      var p = view.data;
      var body = null;
      var runPath = p && p.run ? p.run.path : null;
      if (!cwd && !props.sessionId) {
        body = React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
      } else if (view.loading && !p) {
        body = React.createElement(Skeleton, null);
      } else if (projectionState(view).kind === 'run-set') {
        body = React.createElement(RunSetState, { t: t, workspace: projectionState(view).workspace, runSet: cwd });
      } else if (projectionState(view).kind === 'no-case') {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.noCase')),
          React.createElement('div', null, tr(t, 'brief.noCaseHint')));
      } else if (!p) {
        body = React.createElement(StateBox, { error: true }, tr(t, 'brief.error'));
      } else if (p.legacy) {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.legacy')),
          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: Boolean(p.final && p.final.exists === true), openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      } else if (p.readiness.state === 'not_ready') {
        body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, inputActions: props.inputActions, openView: props.openView });
      } else {
        body = decisionDocument({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, locale: localeOf(props), openDocument: props.openDocument });
      }
      return React.createElement('div', { className: 'bsim-view' }, body);
    }

    export function decisionDocument(props) {
      var t = props.t;
      var p = props.p;
      var cwd = props.cwd;
      var b = p.brief || {};
      var call = b.call || {};
      var ask = b.ask || {};
      var recommendation = call.recommendation ? tr(t, 'recommendation.' + call.recommendation, call.recommendation) : null;
      var confidence = call.confidence ? tr(t, 'confidence.' + call.confidence, call.confidence) : null;
      var rows = function (items, key) {
        if (!items || items.length === 0) return React.createElement(Paragraph, { muted: true }, tr(t, 'view.none'));
        return React.createElement('div', null, items.map(function (item, index) {
          return React.createElement(Paragraph, { key: key + '-' + index }, item);
        }));
      };
      var changeRows = (b.change || []).map(function (item, index) {
        return React.createElement('tr', { key: 'change-' + index },
          React.createElement('td', null, text(item.variable, '')),
          React.createElement('td', null, text(item.current, '')),
          React.createElement('td', null, text(item.threshold, tr(t, 'view.none'))),
          React.createElement('td', null, text(item.effect, '') + ' ' + text(item.unit, '') + ' / ' + text(item.period, '')),
          React.createElement('td', null, text(item.source, text(item.reason, ''))));
      });
      var heroTone = call.recommendation ? ' bsim-hero--' + String(call.recommendation).replace(/[^a-z_]/gi, '') : '';
      var runPath = p.run ? p.run.path : null;
      var asOf = p.run.as_of;
      var asOfText = relativeTime(asOf, props.locale || 'zh') || text(asOf, '—');
      var againstItems = /** @type {string[]} */ ([])
        .concat(objectRows(b.against && b.against.dissent).map(function (item) {
          return tr(t, 'brief.againstDissent') + ' ' + text(item.lens, '') + ': ' + text(item.claim, '') + ' — ' + tr(t, 'view.resolve', 'resolve') + ': ' + text(item.what_would_resolve, text(item.resolved_by, tr(t, 'view.none')));
        }))
        .concat(objectRows(b.against && b.against.red_team).map(function (item) {
          return tr(t, 'brief.againstRedTeam') + ': ' + text(item.failure_mode, '') + ' — ' + tr(t, 'view.kill', 'kill') + ': ' + text(item.kill_criterion, '');
        }));
      return React.createElement('div', { className: 'bsim-doc' },
        p.errors && p.errors.length ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'brief.degraded')) : null,
        React.createElement('div', { style: { display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'baseline', marginBottom: 10 } },
          React.createElement('strong', null, tr(t, 'view.decision') + ' · ' + text(p.run.id, '')),
          React.createElement('time', { className: 'bsim-note', dateTime: asOf || undefined, title: asOf || undefined, style: { margin: 0 } }, tr(t, 'brief.updated') + ' ' + asOfText)),
        React.createElement('section', { className: 'bsim-hero' + heroTone },
          React.createElement('div', { className: 'bsim-hero-meta' },
            recommendation ? React.createElement(Tag, { tone: toneForRecommendation(call.recommendation) }, recommendation) : null,
            confidence ? React.createElement('span', { className: 'bsim-hero-confidence' }, confidence, React.createElement(Meter, { level: call.confidence, label: confidence })) : null),
          (hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText)
            ? React.createElement(DshMarkdown, { className: 'bsim-hero-reason', text: text(call.confidence_reason, '') })
            : React.createElement('p', { className: 'bsim-hero-reason' }, text(call.confidence_reason, ''))),
          React.createElement(Row, { label: tr(t, 'view.owner'), value: call.owner }),
          React.createElement(Row, { label: tr(t, 'view.clock'), value: call.clock }),
          call.reversibility ? React.createElement(Row, { label: tr(t, 'view.reversibility'), value: reversibilityLabel(t, call.reversibility) }) : null,
          call.review_date ? React.createElement(Row, { label: tr(t, 'view.review'), value: call.review_date }) : null,
          call.trigger ? React.createElement(Row, { label: tr(t, 'view.trigger'), value: call.trigger }) : null),
        React.createElement(Section, { title: tr(t, 'view.crux') },
          rows((b.crux || []).map(function (item) {
            return text(item.claim, '') + ' — ' + text(item.why, '') + ' (' + (item.refs || []).join(', ') + ')';
          }), 'crux')),
        React.createElement(Section, { title: tr(t, 'view.change') },
          React.createElement('div', { className: 'bsim-table-wrap' },
            React.createElement('table', { className: 'bsim-table' },
              React.createElement('thead', null, React.createElement('tr', null,
                React.createElement('th', null, tr(t, 'view.variable', 'variable')),
                React.createElement('th', null, tr(t, 'view.currentValue', 'current')),
                React.createElement('th', null, tr(t, 'view.threshold', 'threshold')),
                React.createElement('th', null, tr(t, 'view.effect', 'effect')),
                React.createElement('th', null, tr(t, 'view.source')))),
              React.createElement('tbody', null, changeRows)))),
        React.createElement(Section, { title: tr(t, 'view.against') },
          againstItems.length
            ? React.createElement('div', { className: 'bsim-against-grid' }, againstItems.map(function (item, index) {
              return React.createElement('div', { key: 'against-' + index, className: 'bsim-against-card' },
                React.createElement(Paragraph, null, item));
            }))
            : React.createElement(Paragraph, { muted: true }, tr(t, 'view.none'))),
        React.createElement(Section, { title: tr(t, 'view.gaps') },
          rows((b.gaps || []).map(function (item) {
            return text(item.gap, '') + (item.critical ? ' (critical)' : '') + ' — ' + text(item.owner, '') + ' / ' + text(item.route, '') + ' / ' + text(item.due, '');
          }), 'gaps')),
        React.createElement(Section, { title: tr(t, 'view.instrument') },
          React.createElement('div', null,
            rows((p.process.steps || []).map(function (step) { return step.id + ': ' + step.state; }), 'step'),
            React.createElement(Paragraph, { muted: true }, text(b.instrument && b.instrument.not_done, '')))),
        React.createElement(Section, { title: tr(t, 'view.ask') },
          React.createElement('div', { className: 'bsim-ask' },
            React.createElement('p', { className: 'bsim-ask-question' }, text(ask.question, '')),
            React.createElement(AskOptions, { t: t, ask: ask, expanded: true, footnote: tr(t, 'view.answerInComposer') }))),
        React.createElement(Section, { title: tr(t, 'view.evidence') },
          React.createElement('div', null,
            React.createElement(Row, { label: tr(t, 'view.source'), value: (p.provenance.sources || []).join(', ') }),
            React.createElement(Row, { label: 'D-ID', value: p.audit.dids }),
            React.createElement(Row, { label: 'DEC', value: p.audit.decisions }),
            EvidenceFooter({
              t: t, cwd: cwd, sessionId: props.sessionId, runPath: runPath,
              finalExists: Boolean(p.final && p.final.exists === true),
              openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
              steps: p.process && p.process.steps,
            }))));
    }
