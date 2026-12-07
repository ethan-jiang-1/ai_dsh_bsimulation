#!/usr/bin/env node
/**
 * Read-only programmatic snapshot of DSH 0.2.2 `@deepseek-ai/dsh-experimental-inspector`
 * runtime topology (`DSHInspector.getSources` + `DSHInspector.getCordisTree`).
 *
 * Surface: show (`probes/e2e/`). Connects via DSH Web authenticated bootstrap
 * (`/api/experimental-inspector/bootstrap` + WS `/inspector/devtools/cdp`) or
 * direct inspector endpoint (`http://127.0.0.1:<port>/json/list`).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import WebSocket from 'ws';
import { repoRoot } from '../../checks/gates/lib.mjs';
import { parseGuiState } from '../../tools/dev/lib/dev-instance.mjs';
import { redactIncidentText, redactIncidentValue } from '../analyze/dev-incident.mjs';

function countTreeNodes(root) {
  let contextCount = 0;
  let fiberCount = 0;
  let maxDepth = 0;
  const walk = (node, depth) => {
    if (!node || typeof node !== 'object') return;
    if (depth > maxDepth) maxDepth = depth;
    if (node.kind === 'context') contextCount += 1;
    else if (node.kind === 'fiber') fiberCount += 1;
    if (Array.isArray(node.children)) {
      for (const child of node.children) walk(child, depth + 1);
    }
  };
  walk(root, 0);
  return { contextCount, fiberCount, maxDepth };
}

function summarizeRealm(realm) {
  if (!realm || typeof realm !== 'object') return null;
  const counts = countTreeNodes(realm.root);
  return {
    sourceId: realm.source?.sourceId ?? null,
    kind: realm.source?.kind ?? null,
    label: realm.source?.label ?? null,
    connection: realm.connection ?? { state: 'unknown' },
    revision: realm.revision ?? 0,
    truncated: Boolean(realm.truncated),
    ...counts,
  };
}

/**
 * Summarize a consumer-neutral DSH `CordisRuntimeTree` (`schemaVersion: 0`) into
 * realm connection states, revisions, truncation flags, and context/fiber counts.
 */
export function summarizeCordisTree(tree) {
  if (!tree || typeof tree !== 'object') {
    throw new Error('inspector tree must be an object');
  }
  const host = summarizeRealm(tree.host);
  const clients = Array.isArray(tree.clients) ? tree.clients.map(summarizeRealm).filter(Boolean) : [];
  const connectedClientCount = clients.filter((c) => c.connection?.state === 'connected').length;
  const disconnectedClients = clients.filter((c) => c.connection?.state === 'disconnected');
  const anyTruncated = Boolean(host?.truncated) || clients.some((c) => c.truncated);
  return {
    schemaVersion: tree.schemaVersion ?? null,
    host,
    clientCount: clients.length,
    connectedClientCount,
    disconnectedClients,
    anyTruncated,
    clients,
  };
}

function extractSetCookieHeader(response) {
  const cookies = typeof response.headers?.getSetCookie === 'function'
    ? response.headers.getSetCookie()
    : response.headers?.get('set-cookie')
      ? [response.headers.get('set-cookie')]
      : [];
  return cookies
    .map((entry) => String(entry).split(';')[0].trim())
    .filter(Boolean)
    .join('; ');
}

function cdpSessionQuery(wsUrl, { headers = {}, timeoutMs = 10000, withNetwork = false, networkSettleMs = 150 } = {}) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(wsUrl, headers && Object.keys(headers).length ? { headers } : undefined);
    const pending = new Map();
    const networkEvents = [];
    let nextId = 0;
    let settled = false;

    const fail = (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      for (const { reject: rej } of pending.values()) rej(err);
      pending.clear();
      try { ws.close(); } catch { /* ignore */ }
      reject(err);
    };

    const timer = setTimeout(() => fail(new Error(`Inspector CDP request timed out after ${timeoutMs}ms`)), timeoutMs);
    timer.unref?.();

    const call = (method, params = {}) => new Promise((res, rej) => {
      const id = ++nextId;
      pending.set(id, { resolve: res, reject: rej });
      ws.send(JSON.stringify({ id, method, params }));
    });

    ws.on('message', (raw) => {
      let msg;
      try {
        msg = JSON.parse(String(raw));
      } catch {
        return;
      }
      if (!msg.id) {
        if (withNetwork && typeof msg.method === 'string' && msg.method.startsWith('Network.') && networkEvents.length < 50) {
          networkEvents.push({ method: msg.method, params: msg.params ?? null });
        }
        return;
      }
      if (!pending.has(msg.id)) return;
      const entry = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) entry.reject(new Error(`CDP ${msg.error.message || 'error'} (${msg.error.code ?? 'unknown'})`));
      else entry.resolve(msg.result);
    });

    ws.once('error', fail);
    ws.once('close', (code) => {
      if (!settled) fail(new Error(`Inspector CDP WebSocket closed early (code=${code})`));
    });
    ws.once('open', async () => {
      try {
        let network = null;
        if (withNetwork) {
          try {
            await call('Network.enable');
            if (networkSettleMs > 0) await new Promise((r) => setTimeout(r, networkSettleMs));
          } catch {
            /* Network domain optional on older endpoints */
          }
        }
        const [sourcesRes, treeRes] = await Promise.all([
          call('DSHInspector.getSources'),
          call('DSHInspector.getCordisTree'),
        ]);
        if (withNetwork) {
          try { await call('Network.disable'); } catch { /* best effort */ }
          const failed = networkEvents.filter((ev) => ev.method === 'Network.loadingFailed'
            || (ev.method === 'Network.responseReceived' && Number(ev.params?.response?.status ?? 200) >= 400));
          network = {
            enabled: true,
            count: networkEvents.length,
            failedCount: failed.length,
            events: networkEvents,
          };
        }
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        try { ws.close(); } catch { /* ignore */ }
        resolve({
          sources: Array.isArray(sourcesRes?.sources) ? sourcesRes.sources : [],
          tree: treeRes?.tree ?? null,
          ...(network ? { network } : {}),
        });
      } catch (err) {
        fail(err);
      }
    });
  });
}

async function resolveDshWebInspectorConnection(webUrl, timeoutMs) {
  const target = new URL(webUrl);
  const origin = `${target.protocol}//${target.host}`;
  let cookie = '';
  if (target.searchParams.has('token')) {
    const authRes = await fetch(target.toString(), {
      redirect: 'manual',
      signal: AbortSignal.timeout(timeoutMs),
    });
    cookie = extractSetCookieHeader(authRes);
    if (!authRes.ok && authRes.status !== 302 && authRes.status !== 303 && authRes.status !== 307) {
      throw new Error(`DSH Web auth exchange failed (${authRes.status}) at ${redactIncidentText(origin)}`);
    }
  }
  const headers = cookie ? { cookie } : {};
  const bootRes = await fetch(`${origin}/api/experimental-inspector/bootstrap`, {
    headers,
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!bootRes.ok) {
    throw new Error(
      `experimental-inspector bootstrap unavailable at ${origin} (HTTP ${bootRes.status}); start dev GUI with tools/dev/gui.sh --inspector`,
    );
  }
  const bootstrap = await bootRes.json().catch(() => null);
  const wsProto = target.protocol === 'https:' ? 'wss:' : 'ws:';
  return {
    mode: 'dsh-web-cdp',
    endpoint: redactIncidentText(origin),
    bootstrap,
    wsUrl: `${wsProto}//${target.host}/inspector/devtools/cdp`,
    headers,
  };
}

async function resolveDirectInspectorConnection(inspectorUrl, timeoutMs) {
  const base = inspectorUrl.replace(/\/+$/, '');
  const res = await fetch(`${base}/json/list`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) {
    throw new Error(
      `Inspector endpoint ${base}/json/list returned HTTP ${res.status}; ensure gui.sh --inspector is running`,
    );
  }
  const targets = await res.json();
  const hit = Array.isArray(targets) ? targets.find((item) => typeof item?.webSocketDebuggerUrl === 'string') : null;
  if (!hit) {
    throw new Error(`No CDP target found at ${base}/json/list`);
  }
  return {
    mode: 'inspector-direct',
    endpoint: redactIncidentText(base),
    bootstrap: null,
    wsUrl: hit.webSocketDebuggerUrl,
    headers: {},
  };
}

/**
 * Fetch and redact one live DSH 0.2.2 Inspector snapshot (`sources` + `CordisRuntimeTree`).
 */
export async function fetchInspectorSnapshot({
  inspectorUrl = '',
  inspectorPort = 9230,
  url = '',
  stateFile = '',
  timeoutMs = 10000,
  full = false,
  withNetwork = false,
  networkSettleMs = 150,
} = {}) {
  let webUrl = url;
  if (!inspectorUrl && !webUrl && stateFile) {
    const state = parseGuiState(stateFile);
    if (state?.GUI_URL) webUrl = state.GUI_URL;
  }

  const conn = inspectorUrl
    ? await resolveDirectInspectorConnection(inspectorUrl, timeoutMs)
    : webUrl
      ? await resolveDshWebInspectorConnection(webUrl, timeoutMs)
      : await resolveDirectInspectorConnection(`http://127.0.0.1:${inspectorPort}`, timeoutMs);

  const { sources, tree, network } = await cdpSessionQuery(conn.wsUrl, {
    headers: conn.headers,
    timeoutMs,
    withNetwork,
    networkSettleMs,
  });
  const summary = tree ? summarizeCordisTree(tree) : null;
  const payload = {
    ok: Boolean(summary && summary.host?.connection?.state === 'connected'),
    mode: conn.mode,
    endpoint: conn.endpoint,
    collectedAt: new Date().toISOString(),
    bootstrap: conn.bootstrap ? redactIncidentValue(conn.bootstrap) : null,
    sources: redactIncidentValue(sources),
    summary: summary ? redactIncidentValue(summary) : null,
    ...(network ? { network: redactIncidentValue(network) } : {}),
    ...(full && tree ? { tree: redactIncidentValue(tree) } : {}),
  };
  return payload;
}

export function formatInspectorSummary(snapshot) {
  const lines = [];
  lines.push(`DSH Inspector Snapshot (${snapshot.collectedAt}) [${snapshot.mode}]`);
  lines.push(`Endpoint: ${snapshot.endpoint}`);
  const s = snapshot.summary;
  if (!s) {
    lines.push('Cordis tree: unavailable');
    return `${lines.join('\n')}\n`;
  }
  const h = s.host;
  lines.push(
    `Host: ${h ? `${h.sourceId} state=${h.connection?.state} rev=${h.revision} fibers=${h.fiberCount} contexts=${h.contextCount} truncated=${h.truncated}` : 'missing'}`,
  );
  lines.push(`Clients: total=${s.clientCount} connected=${s.connectedClientCount} disconnected=${s.disconnectedClients.length}`);
  for (const c of s.clients) {
    lines.push(
      `  - ${c.sourceId} (${c.label}) state=${c.connection?.state}${c.connection?.reason ? ` (${c.connection.reason})` : ''} rev=${c.revision} fibers=${c.fiberCount}`,
    );
  }
  return `${lines.join('\n')}\n`;
}

export function parseCliArgs(argv) {
  const args = argv[0] === '--' ? argv.slice(1) : [...argv];
  const opts = {
    json: false,
    strict: false,
    full: false,
    withNetwork: false,
    help: false,
    inspectorPort: 9230,
    inspectorUrl: '',
    url: '',
    fromGuiState: false,
    out: '',
    timeoutMs: 10000,
  };
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--json') opts.json = true;
    else if (a === '--strict') opts.strict = true;
    else if (a === '--full') opts.full = true;
    else if (a === '--with-network') opts.withNetwork = true;
    else if (a === '--from-gui-state') opts.fromGuiState = true;
    else if (a === '-h' || a === '--help') opts.help = true;
    else if (a === '--inspector-port' || a === '--inspector-url' || a === '--url' || a === '--out' || a === '--timeout-ms') {
      const val = args[i + 1];
      if (!val || val.startsWith('-')) throw new Error(`missing value for ${a}`);
      i += 1;
      if (a === '--inspector-url') opts.inspectorUrl = val;
      else if (a === '--url') opts.url = val;
      else if (a === '--out') opts.out = val;
      else if (a === '--inspector-port') {
        const n = Number(val);
        if (!Number.isInteger(n) || n <= 0 || n > 65535) throw new Error(`invalid --inspector-port: ${val}`);
        opts.inspectorPort = n;
      } else if (a === '--timeout-ms') {
        const n = Number(val);
        if (!Number.isFinite(n) || n <= 0) throw new Error(`invalid --timeout-ms: ${val}`);
        opts.timeoutMs = n;
      }
    } else {
      throw new Error(`unknown option: ${a}`);
    }
  }
  return opts;
}

async function main() {
  let opts;
  try {
    opts = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    process.stderr.write(`probe:inspector: ${err.message}\n`);
    process.exitCode = 2;
    return;
  }
  if (opts.help) {
    process.stdout.write(
      'Usage: pnpm probe:inspector -- [--url <dsh-token-url> | --from-gui-state | --inspector-url <url> | --inspector-port <port>] [--json] [--strict] [--full] [--with-network] [--out <file>]\n',
    );
    return;
  }
  const root = repoRoot();
  const stateFile = opts.fromGuiState || (!opts.url && !opts.inspectorUrl)
    ? path.join(root, 'runtime/gui.state')
    : '';
  const snapshot = await fetchInspectorSnapshot({
    inspectorUrl: opts.inspectorUrl,
    inspectorPort: opts.inspectorPort,
    url: opts.url,
    stateFile: fs.existsSync(stateFile) ? stateFile : '',
    timeoutMs: opts.timeoutMs,
    full: opts.full,
    withNetwork: opts.withNetwork,
  });
  if (opts.out) {
    const outPath = path.resolve(opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, `${JSON.stringify(snapshot, null, 2)}\n`);
  }
  process.stdout.write(opts.json ? `${JSON.stringify(snapshot, null, 2)}\n` : formatInspectorSummary(snapshot));
  if (opts.strict && (!snapshot.ok || snapshot.summary?.disconnectedClients?.length > 0 || snapshot.summary?.anyTruncated)) {
    process.exitCode = 1;
  }
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((err) => {
    process.stderr.write(`probe:inspector: ${err.message}\n`);
    process.exitCode = 1;
  });
}
