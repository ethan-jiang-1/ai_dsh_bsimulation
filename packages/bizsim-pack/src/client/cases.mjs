// Client module: cases.js.

import { normalizePath } from './store.mjs';
import { tr } from './style.mjs';

export function caseReadiness(t, ready) {
      if (ready === true) return tr(t, 'readiness.ready');
      if (ready === false) return tr(t, 'readiness.not_ready');
      if (typeof ready === 'string' && ready !== '') return tr(t, 'readiness.' + ready, ready);
      return '—';
    }

    export function caseQuestion(t, question) {
      var q = typeof question === 'string' ? question.trim() : '';
      if (!q || q === '(H0 pending)') return tr(t, 'cases.pendingQuestion');
      return q;
    }

    function isEmptyDefaultBsimWorkspace(pathValue, row) {
      if (!row || row.error || row.legacyRun || !Array.isArray(row.runs) || row.runs.length > 0) return false;
      if (row.isDefaultWorkspace === true) return true;
      var parts = String(pathValue || '').replace(/\\/g, '/').replace(/\/+$/, '').split('/');
      return parts[parts.length - 1] === 'default-bsim-workspace' && parts[parts.length - 2] === 'deepseek-harness';
    }

    // Join the host project rows to the workspace snapshot by canonical path.
    // A row is a project workspace with its runs; a run is never a project.
    export function joinCases(items, rows, paths) {
      var byPath = {};
      var posted = {};
      var i;
      for (i = 0; i < rows.length; i += 1) {
        var rowPath = normalizePath(rows[i] && rows[i].path);
        if (rowPath) byPath[rowPath] = rows[i];
      }
      for (i = 0; i < paths.length; i += 1) posted[paths[i]] = true;
      var cases = [];
      var notRun = 0;
      var caseWorkspaces = {};
      var seen = {};
      for (i = 0; i < items.length; i += 1) {
        var item = items[i];
        var path = normalizePath(item && item.path);
        if (!path || !posted[path] || seen[path]) continue;
        seen[path] = true;
        var row = byPath[path];
        if (!row) continue;
        if (!row.isWorkspace || !Array.isArray(row.runs)) {
          if (!isEmptyDefaultBsimWorkspace(path, row)) notRun += 1;
          continue;
        }
        if (row.runs.length > 0) caseWorkspaces[path] = true;
        for (var runIndex = 0; runIndex < row.runs.length; runIndex += 1) {
          cases.push({ workspace: item, row: row.runs[runIndex] });
        }
      }
      cases.sort(function (left, right) {
        return String(right.row.updatedAt || '').localeCompare(String(left.row.updatedAt || ''));
      });
      return { cases: cases, notRun: notRun, workspaceCount: Object.keys(caseWorkspaces).length };
    }

export function isClosedCaseRow(row) {
      return Boolean(row && (row.phase === 'closed' || row.status === 'superseded'));
    }

    /**
     * Check whether a linked session ID is currently live in DSH stores
     * (`!archived && summary && summary.blank === false && !summary.archived`).
     */
    export function isLinkedSessionLive(sessionSnapshot, listed, sessionId) {
      if (typeof sessionId !== 'string' || !sessionId) return false;
      var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
      if (archived.indexOf(sessionId) >= 0) return false;
      var byId = sessionSnapshot && sessionSnapshot.byId;
      if (!byId) return false;
      var summary = byId[sessionId];
      return Boolean(summary && summary.blank === false && !summary.archived);
    }

    /**
     * Shared liveness verdict for a case row: `'live' | 'stale' | 'unlinked'`.
     * When DSH stores are loaded, dead/archived/blank linked IDs report `'stale'`
     * rather than optimistically claiming the session is still attached.
     */
    export function sessionLivenessOf(row, sessionSnapshot, listed) {
      if (!row || row.session === 'unlinked' || !row.sessionId) return 'unlinked';
      var archived = listed && Array.isArray(listed.archivedSessionIds) ? listed.archivedSessionIds : [];
      if (archived.indexOf(row.sessionId) >= 0) return 'stale';
      if (!sessionSnapshot || !sessionSnapshot.byId) return row.session === 'linked' ? 'live' : 'unlinked';
      var summary = sessionSnapshot.byId[row.sessionId];
      if (summary) {
        return summary.blank !== true && !summary.archived ? 'live' : 'stale';
      }
      var hasLoadedRoster = Array.isArray(sessionSnapshot.ids)
        || sessionSnapshot.phase === 'ready'
        || Object.keys(sessionSnapshot.byId).length > 0;
      return hasLoadedRoster ? 'stale' : (row.session === 'linked' ? 'live' : 'unlinked');
    }

    export function unreadableRowHint(t, row) {
      var err = row && row.error ? String(row.error) : '';
      return /^decisions\/DECISIONS\.md:/i.test(err)
        ? tr(t, 'cases.unreadableDecisionsHint')
        : tr(t, 'cases.unreadableHint');
    }

    export function rowNeedsHuman(row) {
      return Boolean(row && (row.pending || (!isClosedCaseRow(row) && row.status === 'human_review_needed')));
    }

    export function groupCases(cases, currentCwd) {
      /** @type {{ needsYou: any[], active: any[], closed: any[], unreadable: any[] }} */
      var groups = { needsYou: [], active: [], closed: [], unreadable: [] };
      var current = normalizePath(currentCwd);
      for (var index = 0; index < cases.length; index += 1) {
        var item = cases[index];
        if (item && item.row && item.row.error) groups.unreadable.push(item);
        else if (rowNeedsHuman(item.row)) groups.needsYou.push(item);
        else if (isClosedCaseRow(item.row)) groups.closed.push(item);
        else groups.active.push(item);
      }
      for (var key in groups) {
        groups[key].sort(function (left, right) {
          var leftCurrent = normalizePath(left.row && left.row.path) === current ? 0 : 1;
          var rightCurrent = normalizePath(right.row && right.row.path) === current ? 0 : 1;
          if (leftCurrent !== rightCurrent) return leftCurrent - rightCurrent;
          return String((right.row && right.row.updatedAt) || '').localeCompare(String((left.row && left.row.updatedAt) || ''));
        });
      }
      return groups;
    }
