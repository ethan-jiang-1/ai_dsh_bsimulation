// Client module: surfaces/brief.js.

import { React } from '../react.mjs';
import { POLL_MS } from '../constants.mjs';
import { DshButton, DshMarkdown, DshStateDot, PRIMITIVES, hasDshPrimitives, isHostPrimitive } from '../dsh-primitives.mjs';
import { RunSetState, nextStepLabel, projectionState, toneForReadiness, toneForRecommendation } from '../helpers.mjs';
import { deriveCaseViewModel } from '../view-model.mjs';
import { AskOptions, EvidenceFooter, FinalLink, Meter, NotReadyTechDetails, Paragraph, Section, Skeleton, StateBox, SurfaceHeader, Tag, ValidationConditions, missingCategoryKey } from '../primitives.mjs';
import { CockpitShell } from '../shell.mjs';
import { cwdKey, useProjection } from '../store.mjs';
import { reliabilityText, reversibilityLabel, text, tr } from '../style.mjs';
import { EvidenceCoverageBar } from './charts.mjs';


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
      var vm = deriveCaseViewModel({
        projection: p,
        readonly: props.readonly,
        inputActions: props.inputActions,
        onResumePendingCase: props.onResumePendingCase,
      });
      var runPath = vm.runPath;
      var finalExists = vm.finalExists;
      if (unreadable) {
        return React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.unreadable')),
          React.createElement('div', null, tr(t, 'brief.unreadableHint')),
          React.createElement('div', { className: 'bsim-note' }, String(briefMissing.why || '')),
          React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, preferRunHref: props.preferRunHref, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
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
      var isLive = !props.readonly && Boolean(p.run && p.run.phase && p.run.phase !== 'closed');
      var question = p.run && typeof p.run.question === 'string' && p.run.question.trim() ? p.run.question.trim() : null;
      var rawSteps = p.process && Array.isArray(p.process.steps) ? p.process.steps : [];
      var liveSteps = rawSteps.filter(function (step) { return step && step.state !== 'n/a'; });
      var stepName = function (stepId) {
        var key = 'step.' + stepId;
        var mapped = t ? t(key) : null;
        return mapped && mapped !== key ? mapped : tr(t, 'phase.' + stepId, stepId);
      };
      var canDraft = vm.canDraftInComposer;
      var canResumePending = vm.canResumeInChat;
      var pendingHitl = vm.pendingHitl;
      var pendingAsk = vm.pendingAsk;
      return React.createElement(StateBox, null,
        React.createElement('div', { className: 'bsim-notready-head' },
          React.createElement('strong', null, tr(t, isLive ? 'brief.inProgress' : 'brief.notReady')),
          phase ? React.createElement(Tag, { tone: isLive ? 'info' : 'neutral' }, phase) : null,
          pendingHitl ? React.createElement(Tag, { tone: 'warn' }, pendingHitl.type === 'blocked' ? tr(t, 'hitl.blocked') : tr(t, 'hitl.' + pendingHitl.type, pendingHitl.type)) : null),
        question ? React.createElement('p', { className: 'bsim-live-question' }, question) : null,
        liveSteps.length
          ? React.createElement('div', { className: 'bsim-live-steps' }, liveSteps.map(function (step) {
            var dotState = step.state === 'ran' ? 'done'
              : (step.state === 'running' || step.state === 'active') ? 'active'
                : (step.state === 'blocked' || step.state === 'unreadable') ? 'blocked'
                  : 'pending';
            var label = stepName(step.id);
            return React.createElement('span', { key: step.id, className: 'bsim-dock-step', title: label },
              React.createElement(DshStateDot, { state: dotState, size: 6 }),
              React.createElement('span', null, label));
          }))
          : null,
        React.createElement('p', { className: 'bsim-notready-lead' }, tr(t, 'brief.notReadyLead')),
        React.createElement('ul', { className: 'bsim-notready-list' }, humanItems.map(function (key) {
          return React.createElement('li', { key: key }, tr(t, key));
        })),
        pendingAsk ? React.createElement('div', { className: 'bsim-ask', style: { marginTop: 8 } },
          React.createElement('p', { className: 'bsim-ask-question' }, text(pendingAsk.question, tr(t, 'hitl.question.' + pendingHitl.type, ''))),
          React.createElement(AskOptions, { t: t, ask: pendingAsk, footnote: props.readonly ? null : tr(t, 'brief.answer') }),
          React.createElement('p', { className: 'bsim-next' }, React.createElement('strong', null, tr(t, 'brief.next') + ': '), nextStepLabel(t, p))) : null,
        canResumePending
          ? React.createElement('div', { className: 'bsim-notready-actions' },
            React.createElement(DshButton, {
              variant: 'primary',
              size: 'sm',
              onClick: function () {
                props.onResumePendingCase(runPath, {
                  type: vm.pendingHitl.type,
                  question: vm.pendingHitl.question || (pendingAsk && pendingAsk.question) || '',
                });
              },
            }, tr(t, 'viewer.resumePendingInChat')))
          : null,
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
        React.createElement(FinalLink, { cwd: props.cwd, sessionId: props.sessionId, preferRunHref: props.preferRunHref, runPath: runPath, finalExists: finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
    }

    export function Brief(props) {
      var t = props.t;
      var sessionInfo = props.useSessions
        ? props.useSessions(function (state) {
          return state && state.byId ? state.byId[props.sessionId] : undefined;
        })
        : undefined;
      var cwd = sessionInfo ? sessionInfo.cwd : undefined;
      var key = cwdKey(props, cwd);
      var view = useProjection(key);
      var bindRef = React.useRef(null);
      var bindAttemptsRef = React.useRef({ scope: '', count: 0 });
      var bindRetryState = React.useState(0);
      var bindRetry = bindRetryState[0];
      var setBindRetry = bindRetryState[1];
      // An unbound session reads as no-case either way: the new host answers a
      // 200 empty projection (BUG-329) and an old host a 404 no-run refusal.
      var noCase = projectionState(view).kind === 'no-case';
      React.useEffect(function () {
        var scope = (props.sessionId || '') + '|' + (cwd || '');
        if (!noCase) {
          bindRef.current = null;
          bindAttemptsRef.current = { scope: scope, count: 0 };
          return undefined;
        }
        if (bindAttemptsRef.current.scope !== scope) {
          bindAttemptsRef.current = { scope: scope, count: 0 };
        }
        if (!props.sessionId || !cwd) return undefined;
        var alive = true;
        var retryTimer = null;
        var scheduleBindRetry = function () {
          if (!alive || retryTimer !== null || typeof setTimeout !== 'function') return;
          if (bindAttemptsRef.current.scope !== scope || bindAttemptsRef.current.count >= 3) return;
          bindAttemptsRef.current.count += 1;
          retryTimer = setTimeout(function () {
            retryTimer = null;
            if (alive) setBindRetry(function (value) { return value + 1; });
          }, POLL_MS);
          if (retryTimer && typeof retryTimer.unref === 'function') retryTimer.unref();
        };
        fetch('bizsim/cases', {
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
            return fetch('bizsim/session/enter', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId: props.sessionId, run: match.path }),
              cache: 'no-store',
            }).then(function (response) {
              if (!response.ok) {
                // A refused bind is not a successful one; clear only our token
                // and retry up to the bounded cap instead of repolling every 2s.
                if (bindRef.current === token) bindRef.current = null;
                if (alive) scheduleBindRetry();
                return;
              }
              if (alive && typeof view.reload === 'function') view.reload();
            }).catch(function () {
              if (bindRef.current === token) bindRef.current = null;
              if (alive) scheduleBindRetry();
            });
          })
          .catch(function (err) {
            if (typeof console !== 'undefined' && typeof console.warn === 'function') {
              console.warn('bizsim: case lookup for auto-bind failed', err);
            }
          });
        return function () {
          alive = false;
          if (retryTimer !== null) {
            clearTimeout(retryTimer);
            retryTimer = null;
          }
        };
      }, [props.sessionId, cwd, noCase, bindRetry]);
      var p = view.data;
      var vm = deriveCaseViewModel({
        view: view,
        session: props.session || sessionInfo,
        cwd: cwd,
        missingWorkspace: !cwd && !props.sessionId,
        inputActions: props.inputActions,
        onResumePendingCase: props.onResumePendingCase,
      });
      var isBlankViewer = vm.capabilities.readonly;
      var level = null;
      var readiness = null;
      var body = null;
      if (p) {
        level = p.process && p.process.level ? tr(t, 'level.' + p.process.level, p.process.level) : null;
        readiness = p.readiness && p.readiness.state
          ? { label: tr(t, 'readiness.' + p.readiness.state, p.readiness.state), tone: toneForReadiness(p.readiness.state) }
          : null;
      }
      var runPath = vm.runPath;
      if (vm.status === 'no-workspace') {
        body = React.createElement(StateBox, null, tr(t, 'brief.noWorkspace'));
      } else if (vm.status === 'loading') {
        body = React.createElement(Skeleton, null);
      } else if (vm.status === 'run-set') {
        body = React.createElement(RunSetState, { t: t, workspace: vm.workspace, runSet: cwd });
      } else if (vm.status === 'no-case') {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.noCase')),
          React.createElement('div', null, tr(t, 'brief.noCaseHint')));
      } else if (vm.status === 'error') {
        body = React.createElement(StateBox, { error: true }, tr(t, 'brief.error'));
      } else if (vm.status === 'legacy') {
        body = React.createElement(StateBox, null,
          React.createElement('div', null, tr(t, 'brief.legacy')),
          React.createElement(FinalLink, { cwd: cwd, sessionId: props.sessionId, runPath: runPath, finalExists: vm.finalExists, openDocument: props.openDocument, label: tr(t, 'brief.final') }));
      } else if (vm.status === 'not_ready') {
        body = briefNotReady({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, readonly: isBlankViewer, inputActions: isBlankViewer ? null : props.inputActions, onResumePendingCase: props.onResumePendingCase });
      } else {
        body = briefDocument({ t: t, p: p, cwd: cwd, sessionId: props.sessionId, openDocument: props.openDocument, onOpenDecision: props.onOpenDecision, openView: props.openView, readonly: isBlankViewer, onResumePendingCase: props.onResumePendingCase });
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
      var vm = deriveCaseViewModel({ projection: p, allowImplicitReadiness: true, readonly: props.readonly, onResumePendingCase: props.onResumePendingCase });
      var ask = vm.ask;
      var against = b.against || {};
      var gaps = b.gaps || [];
      var degraded = vm.degraded;
      var recommendation = vm.recommendation ? tr(t, 'recommendation.' + vm.recommendation, vm.recommendation) : null;
      var confidence = vm.confidence ? tr(t, 'confidence.' + vm.confidence, vm.confidence) : null;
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
      var next = nextStepLabel(t, p);
      var heroTone = call.recommendation ? ' bsim-hero--' + String(call.recommendation).replace(/[^a-z_]/gi, '') : '';
      var hitlType = p.ask && p.ask.hitl ? p.ask.hitl.type : null;
      var hitlFocus = hitlType === 'H1' || hitlType === 'H2' || hitlType === 'review_route' || hitlType === 'candidate_selection' || hitlType === 'candidate_disposition';
      var focusClass = hitlFocus ? 'bsim-section--highlight' : undefined;
      return React.createElement('div', { className: 'bsim-doc' },
        degraded ? React.createElement('div', { className: 'bsim-state bsim-state--error', style: { marginBottom: 10 } }, tr(t, 'brief.degraded')) : null,
        React.createElement('section', { className: 'bsim-hero' + heroTone },
          React.createElement('div', { className: 'bsim-hero-meta' },
            recommendation ? React.createElement(Tag, { tone: toneForRecommendation(call.recommendation) }, recommendation) : null,
            confidence ? React.createElement('span', { className: 'bsim-hero-confidence' }, confidence, React.createElement(Meter, { level: call.confidence, label: confidence })) : null,
            typeof props.onOpenDecision === 'function'
              ? React.createElement(DshButton, { variant: 'ghost', size: 'sm', className: 'bsim-ml-auto', onClick: props.onOpenDecision }, tr(t, 'ambient.openStudio'))
              : null),
          (hasDshPrimitives() && PRIMITIVES && isHostPrimitive(PRIMITIVES.MarkdownText)
            ? React.createElement(DshMarkdown, { className: 'bsim-hero-reason', text: text(call.confidence_reason, ''), t: t })
            : React.createElement('p', { className: 'bsim-hero-reason' }, text(call.confidence_reason, ''))),
          React.createElement('div', { className: 'bsim-brief-meta-strip' },
            call.owner ? React.createElement('span', null, tr(t, 'view.owner') + ': ' + call.owner) : null,
            call.clock ? React.createElement('span', null, tr(t, 'view.clock') + ': ' + call.clock) : null,
            call.reversibility ? React.createElement('span', null, reversibilityLabel(t, call.reversibility)) : null,
            call.review_date ? React.createElement('span', null, tr(t, 'view.review') + ': ' + call.review_date) : null),
          call.trigger ? React.createElement('p', { className: 'bsim-note', style: { marginTop: 2 } }, tr(t, 'view.trigger') + ': ' + call.trigger) : null,
          p.reliability && p.reliability.evidence ? React.createElement(EvidenceCoverageBar, { t: t, evidence: p.reliability.evidence, compact: true }) : null,
          React.createElement('p', { className: 'bsim-note bsim-reliability' },
            React.createElement('strong', null, tr(t, 'process.reliability') + ': '),
            reliabilityText(t, p.reliability)),
          React.createElement(ValidationConditions, { t: t, conditions: vm.conditions })),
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
        React.createElement(Section, { title: tr(t, 'brief.against'), className: focusClass },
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
        React.createElement(Section, { title: tr(t, 'brief.ask'), className: focusClass },
          hitlFocus ? React.createElement('div', { className: 'bsim-hitl-cue' },
            React.createElement(Tag, { tone: 'warn' }, tr(t, 'hitl.' + hitlType, hitlType)),
            React.createElement('span', { className: 'bsim-note', style: { margin: 0 } }, tr(t, 'brief.hitlFocus'))) : null,
          React.createElement('div', { className: 'bsim-ask' },
            React.createElement('p', { className: 'bsim-ask-question' }, text(ask.question, '')),
            React.createElement(AskOptions, { t: t, ask: ask, footnote: props.readonly || ask.recorded ? null : tr(t, 'brief.answer') }),
            vm.canResumeInChat
              ? React.createElement('div', { className: 'bsim-notready-actions' },
                React.createElement(DshButton, {
                  variant: 'primary',
                  size: 'sm',
                  onClick: function () {
                    props.onResumePendingCase(vm.runPath, {
                      type: vm.pendingHitl.type,
                      question: vm.pendingHitl.question || (ask && ask.question) || '',
                    });
                  },
                }, tr(t, 'viewer.resumePendingInChat')))
              : (hitlType && !props.readonly
                ? React.createElement('div', { className: 'bsim-notready-actions bsim-hitl-return' },
                  typeof props.openView === 'function'
                    ? React.createElement(DshButton, { variant: 'ghost', size: 'sm', onClick: function () { props.openView('chat', ''); } }, tr(t, 'brief.answerInChat'))
                    : React.createElement('span', { className: 'bsim-note', style: { margin: 0, fontWeight: 500 } }, tr(t, 'brief.answerInChat')))
                : null))),
        React.createElement('p', { className: 'bsim-next' },
          React.createElement('strong', null, tr(t, 'brief.next') + ': '), next),
        EvidenceFooter({
          t: t, cwd: cwd, sessionId: props.sessionId, preferRunHref: props.preferRunHref, runPath: vm.runPath,
          finalExists: vm.finalExists,
          openDocument: props.openDocument, finalLabel: tr(t, 'brief.final'),
          steps: p.process && p.process.steps,
        }));
    }

export { DecisionView, decisionDocument } from './decision-studio.mjs';
