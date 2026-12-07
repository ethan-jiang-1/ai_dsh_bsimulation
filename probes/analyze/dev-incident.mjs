#!/usr/bin/env node
/**
 * Read-only one-shot snapshot of the isolated dev GUI, active session.lock
 * holders/conflicts, ghost processes, recent sessions, and redacted log alerts.
 *
 * Surface: show (probes/analyze/). Default exits 0; `--strict` exits 1 when
 * findings exist; invalid args or non-isolated home exit 2.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { repoRoot } from '../../checks/gates/lib.mjs';
import {
  assertIsolatedHome,
  canonicalPath,
  inspectHomeLocksAndProcesses,
} from '../../tools/dev/lib/dev-instance.mjs';
import { fetchInspectorSnapshot } from '../e2e/inspector-dump.mjs';

const SENSITIVE_KEY_RE = /token|secret|password|passwd|api[-_]?key|authorization|cookie|credential/i;
const ALERT_LINE_RE = /\b(?:error|warn|warning|fatal|failed|eperm|eacces|eaddrinuse)\b|session\/writer-held|timed out/i;
const INLINE_REDACTIONS = [
  [/Bearer\s+[A-Za-z0-9._~+/-]+=*/gi, 'Bearer [REDACTED]'],
  [/\bsk-[A-Za-z0-9_-]{8,}\b/g, '[REDACTED]'],
  [/([?&](?:token|api_key|apikey|access_token|secret)=)[^&\s"'<>]+/gi, '$1[REDACTED]'],
  [/(\b(?:[A-Z0-9_]*_API_KEY|[A-Z0-9_]*_TOKEN|DEEPSEEK_API_KEY|API_KEY|ACCESS_TOKEN|AUTH_TOKEN)\s*=\s*["']?)[^\s"'`]+/gi, '$1[REDACTED]'],
];

export function redactIncidentText(raw) {
  let out = String(raw ?? '');
  for (const [pattern, replacement] of INLINE_REDACTIONS) {
    out = out.replace(pattern, replacement);
  }
  return out.length > 500 ? `${out.slice(0, 500)}...(truncated)` : out;
}

export function redactIncidentValue(value, depth = 0, seen = new WeakSet()) {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') return redactIncidentText(value);
  if (typeof value === 'number' || typeof value === 'boolean') return value;
  if (typeof value !== 'object') return String(value);
  if (depth >= 5) return '[truncated]';
  if (seen.has(value)) return '[circular]';
  seen.add(value);
  if (Array.isArray(value)) return value.slice(0, 20).map((item) => redactIncidentValue(item, depth + 1, seen));
  const out = {};
  for (const [key, item] of Object.entries(value).slice(0, 40)) {
    out[key] = SENSITIVE_KEY_RE.test(key) ? '[REDACTED]' : redactIncidentValue(item, depth + 1, seen);
  }
  return out;
}

function readTailAlerts(filePath, tailCount) {
  if (!filePath || !fs.existsSync(filePath)) {
    return { present: false, path: filePath || null, tail: [], alerts: [] };
  }
  let text = '';
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch {
    return { present: false, path: filePath, tail: [], alerts: [] };
  }
  const lines = text.split(/\r?\n/).filter((l) => l.trim() !== '');
  const tail = lines.slice(-tailCount).map(redactIncidentText);
  const alerts = lines.filter((l) => ALERT_LINE_RE.test(l)).slice(-tailCount).map(redactIncidentText);
  return { present: true, path: filePath, tail, alerts };
}

function findNewestStartupLog(home) {
  const logsDir = path.join(home, 'logs');
  if (!fs.existsSync(logsDir)) return null;
  let best = null;
  let bestMtime = -1;
  try {
    for (const entry of fs.readdirSync(logsDir, { withFileTypes: true })) {
      if (!entry.isFile() || !/^startup-.*\.log$/.test(entry.name)) continue;
      const full = path.join(logsDir, entry.name);
      const stat = fs.statSync(full);
      if (stat.mtimeMs > bestMtime) {
        bestMtime = stat.mtimeMs;
        best = full;
      }
    }
  } catch {
    return null;
  }
  return best;
}

function readHostJsonlWindow(home, { windowMin = 15, tailCount = 20, nowMs = Date.now() } = {}) {
  const filePath = path.join(home, 'logs', 'bizsim-host.jsonl');
  const counts = { total: 0, info: 0, warn: 0, error: 0 };
  if (!fs.existsSync(filePath)) {
    return { present: false, path: filePath, windowMin, counts, alerts: [] };
  }
  let text = '';
  try {
    text = fs.readFileSync(filePath, 'utf8');
  } catch {
    return { present: false, path: filePath, windowMin, counts, alerts: [] };
  }
  const cutoff = nowMs - windowMin * 60 * 1000;
  const alerts = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line) continue;
    let rec;
    try {
      rec = JSON.parse(line);
    } catch {
      continue;
    }
    const tsMs = rec?.ts ? Date.parse(rec.ts) : NaN;
    if (Number.isFinite(tsMs) && tsMs < cutoff) continue;
    counts.total += 1;
    const lvl = String(rec?.level ?? 'info').toLowerCase();
    if (lvl === 'error') counts.error += 1;
    else if (lvl === 'warn') counts.warn += 1;
    else counts.info += 1;
    if (lvl === 'error' || lvl === 'warn') {
      alerts.push(redactIncidentValue(rec));
    }
  }
  return { present: true, path: filePath, windowMin, counts, alerts: alerts.slice(-tailCount) };
}

function listRecentSessions(home, limit = 5) {
  const sessionsRoot = path.join(home, 'sessions');
  if (!fs.existsSync(sessionsRoot)) return [];
  const found = [];
  let buckets = [];
  try {
    buckets = fs.readdirSync(sessionsRoot, { withFileTypes: true });
  } catch {
    return [];
  }
  for (const bucket of buckets) {
    if (!bucket.isDirectory() || bucket.name.startsWith('.')) continue;
    const bucketPath = path.join(sessionsRoot, bucket.name);
    let sessions = [];
    try {
      sessions = fs.readdirSync(bucketPath, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const sess of sessions) {
      if (!sess.isDirectory() || sess.name.startsWith('.')) continue;
      const sessDir = path.join(bucketPath, sess.name);
      try {
        const stat = fs.statSync(sessDir);
        const hasLock = fs.existsSync(path.join(sessDir, 'session.lock'));
        found.push({
          bucket: bucket.name,
          sessionId: sess.name,
          path: sessDir,
          hasLock,
          updatedAt: new Date(stat.mtimeMs).toISOString(),
          mtimeMs: stat.mtimeMs,
        });
      } catch {
        continue;
      }
    }
  }
  found.sort((a, b) => b.mtimeMs - a.mtimeMs);
  return found.slice(0, limit).map(({ mtimeMs: _m, ...rest }) => rest);
}

function buildFindings({ inspection, guiLog, startupLog, hostJsonl }) {
  const findings = [];
  if (inspection.locks.status === 'degraded' || inspection.degradedReasons.includes('lsof-missing') || inspection.degradedReasons.includes('lsof-eperm')) {
    findings.push({
      code: 'LSOF_UNAVAILABLE',
      severity: 'warn',
      message: `lock/process scan degraded (${inspection.degradedReasons.join(', ') || 'lsof unavailable'}); cannot prove absence of lock holders`,
    });
  }
  if (inspection.locks.conflicts.length > 0) {
    findings.push({
      code: 'SESSION_LOCK_CONTENTION',
      severity: 'error',
      message: `${inspection.locks.conflicts.length} session.lock conflict(s) held by ghost or multiple PIDs`,
    });
  }
  if (inspection.processes.ghosts.length > 0) {
    findings.push({
      code: 'GHOST_PROCESS',
      severity: 'warn',
      message: `${inspection.processes.ghosts.length} isolated-home process(es) outside runtime/gui.state ledger`,
    });
  }
  if (inspection.recordedGui && !inspection.recordedGui.healthy) {
    findings.push({
      code: 'RECORDED_GUI_UNHEALTHY',
      severity: 'warn',
      message: `recorded GUI pid ${inspection.recordedGui.pid} is not answering on port ${inspection.recordedGui.port}`,
    });
  }
  if (hostJsonl.counts.error > 0) {
    findings.push({
      code: 'HOST_ERROR_EVENTS',
      severity: 'error',
      message: `${hostJsonl.counts.error} error event(s) in bizsim-host.jsonl within last ${hostJsonl.windowMin}m`,
    });
  }
  if (guiLog.alerts.length > 0) {
    findings.push({
      code: 'GUI_LOG_ERRORS',
      severity: 'warn',
      message: `${guiLog.alerts.length} alert line(s) in gui.log`,
    });
  }
  if (startupLog.alerts.length > 0) {
    findings.push({
      code: 'STARTUP_LOG_ERRORS',
      severity: 'warn',
      message: `${startupLog.alerts.length} alert line(s) in ${path.basename(startupLog.path)}`,
    });
  }
  return findings;
}

export function collectDevIncidentSnapshot({
  root = repoRoot(),
  home = '',
  stateFile = '',
  guiLog = '',
  windowMin = 15,
  tail = 20,
  nowMs = Date.now(),
  deps = {},
} = {}) {
  const resolvedHome = assertIsolatedHome(home || process.env.DSH_HOME || path.join(root, 'runtime/harness-home'));
  const resolvedState = stateFile || path.join(root, 'runtime/gui.state');
  const resolvedGuiLog = guiLog || path.join(root, 'runtime/gui.log');

  const rawInspection = inspectHomeLocksAndProcesses({
    home: resolvedHome,
    stateFile: resolvedState,
    repoRoot: root,
    deps,
  });

  const recordedGui = rawInspection.recordedGui
    ? {
        ...rawInspection.recordedGui,
        url: rawInspection.recordedGui.url ? redactIncidentText(rawInspection.recordedGui.url) : null,
      }
    : null;

  const inspection = {
    ...rawInspection,
    recordedGui,
    locks: {
      status: rawInspection.lockScanStatus,
      totalFiles: rawInspection.locks.totalFiles,
      active: rawInspection.locks.active,
      conflicts: rawInspection.locks.conflicts,
    },
  };

  const guiLogSummary = readTailAlerts(resolvedGuiLog, tail);
  const startupPath = findNewestStartupLog(resolvedHome);
  const startupLogSummary = readTailAlerts(startupPath, tail);
  const hostJsonlSummary = readHostJsonlWindow(resolvedHome, { windowMin, tailCount: tail, nowMs });
  const recentSessions = listRecentSessions(resolvedHome, 5);
  const findings = buildFindings({
    inspection,
    guiLog: guiLogSummary,
    startupLog: startupLogSummary,
    hostJsonl: hostJsonlSummary,
  });

  return {
    generatedAt: new Date(nowMs).toISOString(),
    home: resolvedHome,
    stateFile: resolvedState,
    degraded: inspection.degraded,
    degradedReasons: inspection.degradedReasons,
    recordedGui,
    processes: inspection.processes,
    locks: inspection.locks,
    recentSessions,
    logs: {
      guiLog: guiLogSummary,
      startupLog: startupLogSummary,
      hostJsonl: hostJsonlSummary,
    },
    findings,
  };
}

export function formatDevIncidentReport(snapshot) {
  const lines = [];
  lines.push(`Dev Incident Snapshot (${snapshot.generatedAt})`);
  lines.push(`DSH_HOME: ${snapshot.home}`);
  if (snapshot.degraded) {
    lines.push(`DEGRADED: ${snapshot.degradedReasons.join(', ')} (lock/process scan incomplete)`);
  }
  if (snapshot.recordedGui) {
    const g = snapshot.recordedGui;
    lines.push(`Recorded GUI: pid=${g.pid} port=${g.port} healthy=${g.healthy} url=${g.url ?? 'none'}`);
  } else {
    lines.push('Recorded GUI: none');
  }
  lines.push(`Processes: recorded=${snapshot.processes.recorded.length} ghosts=${snapshot.processes.ghosts.length}`);
  for (const ghost of snapshot.processes.ghosts) {
    lines.push(`  [GHOST] pid=${ghost.pid} cmd=${ghost.command} ports=${ghost.ports.join(',') || 'none'} locks=${ghost.heldLocks.length}`);
  }
  lines.push(`Locks (${snapshot.locks.status}): total=${snapshot.locks.totalFiles} active=${snapshot.locks.active.length} conflicts=${snapshot.locks.conflicts.length}`);
  for (const c of snapshot.locks.conflicts) {
    const holders = c.holders.map((h) => `pid=${h.pid}(${h.role},ports=${h.ports.join(',') || 'none'})`).join('; ');
    lines.push(`  [CONFLICT] ${c.path} -> ${holders}`);
  }
  lines.push(`Recent sessions: ${snapshot.recentSessions.length}`);
  for (const s of snapshot.recentSessions) {
    lines.push(`  - ${s.bucket}/${s.sessionId} (lock=${s.hasLock}, updated=${s.updatedAt})`);
  }
  lines.push(`Logs (${snapshot.logs.hostJsonl.windowMin}m window): host_errors=${snapshot.logs.hostJsonl.counts.error} host_warns=${snapshot.logs.hostJsonl.counts.warn} gui_alerts=${snapshot.logs.guiLog.alerts.length} startup_alerts=${snapshot.logs.startupLog.alerts.length}`);
  if (snapshot.inspector) {
    if (snapshot.inspector.ok) {
      const h = snapshot.inspector.summary?.host;
      lines.push(`Inspector (${snapshot.inspector.mode}): ok host=${h?.sourceId ?? 'unknown'} state=${h?.connection?.state ?? 'unknown'} clients=${snapshot.inspector.summary?.clientCount ?? 0}`);
    } else {
      lines.push(`Inspector: unavailable (${redactIncidentText(snapshot.inspector.error ?? 'disconnected')})`);
    }
  }
  if (snapshot.findings.length === 0) {
    lines.push('Findings: none');
  } else {
    lines.push('Findings:');
    for (const f of snapshot.findings) {
      lines.push(`  - [${f.severity.toUpperCase()}] ${f.code}: ${redactIncidentText(f.message)}`);
    }
  }
  return `${lines.join('\n')}\n`;
}

export async function collectDevIncidentSnapshotWithInspector(options = {}) {
  const snapshot = collectDevIncidentSnapshot(options);
  if (!options.withInspector) return snapshot;
  const resolvedState = options.stateFile || path.join(options.root ?? repoRoot(), 'runtime/gui.state');
  let inspector;
  try {
    inspector = await fetchInspectorSnapshot({
      inspectorUrl: options.inspectorUrl ?? '',
      inspectorPort: options.inspectorPort ?? 9230,
      url: options.inspectorTargetUrl ?? '',
      stateFile: fs.existsSync(resolvedState) ? resolvedState : '',
      timeoutMs: options.inspectorTimeoutMs ?? 3000,
      withNetwork: Boolean(options.withNetwork),
    });
  } catch (err) {
    inspector = {
      ok: false,
      error: redactIncidentText(err?.message ?? String(err)),
    };
  }
  return { ...snapshot, inspector };
}

function parseCliArgs(argv) {
  const args = argv[0] === '--' ? argv.slice(1) : [...argv];
  const opts = { json: false, strict: false, withInspector: false, withNetwork: false, help: false, home: '', stateFile: '', guiLog: '', inspectorUrl: '', windowMin: 15, tail: 20 };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--json') opts.json = true;
    else if (a === '--strict') opts.strict = true;
    else if (a === '--with-inspector') opts.withInspector = true;
    else if (a === '--with-network') opts.withNetwork = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--home' || a === '--state' || a === '--gui-log' || a === '--inspector-url' || a === '--window-min' || a === '--tail') {
      const val = args[i + 1];
      if (!val || val.startsWith('-')) throw new Error(`missing value for ${a}`);
      i += 1;
      if (a === '--home') opts.home = val;
      else if (a === '--state') opts.stateFile = val;
      else if (a === '--gui-log') opts.guiLog = val;
      else if (a === '--inspector-url') opts.inspectorUrl = val;
      else if (a === '--window-min') {
        const n = Number(val);
        if (!Number.isFinite(n) || n <= 0) throw new Error(`invalid --window-min: ${val}`);
        opts.windowMin = n;
      } else if (a === '--tail') {
        const n = Number(val);
        if (!Number.isInteger(n) || n <= 0) throw new Error(`invalid --tail: ${val}`);
        opts.tail = n;
      }
    } else {
      throw new Error(`unknown option: ${a}`);
    }
  }
  return opts;
}

async function main() {
  const opts = parseCliArgs(process.argv.slice(2));
  if (opts.help) {
    process.stdout.write('usage: node probes/analyze/dev-incident.mjs [--json] [--strict] [--with-inspector] [--with-network] [--inspector-url <url>] [--home <dir>] [--state <file>] [--gui-log <file>] [--window-min <n>] [--tail <n>]\n');
    process.exit(0);
  }
  const snapshot = opts.withInspector
    ? await collectDevIncidentSnapshotWithInspector(opts)
    : collectDevIncidentSnapshot(opts);
  if (opts.json) {
    process.stdout.write(`${JSON.stringify(snapshot, null, 2)}\n`);
  } else {
    process.stdout.write(formatDevIncidentReport(snapshot));
  }
  if (opts.strict && snapshot.findings.length > 0) {
    process.exit(1);
  }
}

const isMain = Boolean(
  process.argv[1] && canonicalPath(process.argv[1]) === canonicalPath(fileURLToPath(import.meta.url)),
);
if (isMain) {
  main().catch((error) => {
    process.stderr.write(`dev-incident: ${error?.message ?? String(error)}\n`);
    process.exit(2);
  });
}
