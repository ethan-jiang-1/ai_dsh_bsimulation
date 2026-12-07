import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { WebSocketServer } from 'ws';
import {
  fetchInspectorSnapshot,
  parseCliArgs,
  summarizeCordisTree,
} from '../../../probes/e2e/inspector-dump.mjs';

function sampleTree() {
  return {
    schemaVersion: 0,
    host: {
      source: { sourceId: 'host-0', kind: 'host', label: 'DSH Host' },
      connection: { state: 'connected' },
      revision: 4,
      truncated: false,
      root: {
        kind: 'context',
        children: [
          {
            kind: 'fiber',
            uid: 1,
            children: [
              {
                kind: 'context',
                children: [
                  {
                    kind: 'fiber',
                    uid: 2,
                    children: [{ kind: 'context', children: [] }],
                  },
                ],
              },
            ],
          },
        ],
      },
    },
    clients: [
      {
        source: { sourceId: 'client-1', kind: 'client', label: 'Web Tab 1' },
        connection: { state: 'connected' },
        revision: 2,
        truncated: false,
        root: {
          kind: 'context',
          children: [
            {
              kind: 'fiber',
              uid: 10,
              children: [{ kind: 'context', children: [] }],
            },
          ],
        },
      },
      {
        source: { sourceId: 'client-2', kind: 'client', label: 'Disconnected Tab' },
        connection: { state: 'disconnected', reason: 'tab closed' },
        revision: 1,
        truncated: false,
        root: { kind: 'context', children: [] },
      },
    ],
  };
}

test('parseCliArgs parses inspector-dump flags and rejects invalid options', () => {
  const defaults = parseCliArgs([]);
  assert.equal(defaults.json, false);
  assert.equal(defaults.strict, false);
  assert.equal(defaults.full, false);
  assert.equal(defaults.withNetwork, false);
  assert.equal(defaults.inspectorPort, 9230);

  const custom = parseCliArgs([
    '--',
    '--json',
    '--strict',
    '--full',
    '--with-network',
    '--inspector-port',
    '9444',
    '--url',
    'http://127.0.0.1:4123/?token=secret',
    '--timeout-ms',
    '7500',
  ]);
  assert.equal(custom.json, true);
  assert.equal(custom.strict, true);
  assert.equal(custom.full, true);
  assert.equal(custom.withNetwork, true);
  assert.equal(custom.inspectorPort, 9444);
  assert.equal(custom.url, 'http://127.0.0.1:4123/?token=secret');
  assert.equal(custom.timeoutMs, 7500);

  assert.throws(() => parseCliArgs(['--unknown-flag']), /unknown option/i);
  assert.throws(() => parseCliArgs(['--inspector-port', 'abc']), /invalid --inspector-port/i);
  assert.throws(() => parseCliArgs(['--url']), /missing value/i);
});

test('summarizeCordisTree summarizes real DSH CordisRuntimeTree host and client realms', () => {
  const tree = sampleTree();
  const summary = summarizeCordisTree(tree);
  assert.equal(summary.schemaVersion, 0);
  assert.equal(summary.host.sourceId, 'host-0');
  assert.equal(summary.host.connection.state, 'connected');
  assert.equal(summary.host.revision, 4);
  assert.equal(summary.host.fiberCount, 2);
  assert.equal(summary.host.contextCount, 3);
  assert.equal(summary.clientCount, 2);
  assert.equal(summary.connectedClientCount, 1);
  assert.equal(summary.clients[0].fiberCount, 1);
  assert.equal(summary.clients[1].connection.state, 'disconnected');
  assert.equal(summary.clients[1].connection.reason, 'tab closed');
});

async function withMockServers({ dshHandler, inspectorOnPort = false }, fn) {
  const tree = sampleTree();
  const sources = [
    { sourceId: 'host-0', kind: 'host', label: 'DSH Host', state: 'connected' },
    { sourceId: 'client-1', kind: 'client', label: 'Web Tab 1', state: 'connected' },
  ];

  const wss = new WebSocketServer({ noServer: true });
  wss.on('connection', (ws) => {
    ws.on('message', (raw) => {
      const req = JSON.parse(String(raw));
      if (req.method === 'Network.enable') {
        ws.send(JSON.stringify({ id: req.id, result: {} }));
        ws.send(JSON.stringify({
          method: 'Network.responseReceived',
          params: {
            response: { url: 'http://127.0.0.1:4123/bizsim/cases?token=net-secret-tok', status: 400 },
          },
        }));
        return;
      }
      if (req.method === 'Network.disable') {
        ws.send(JSON.stringify({ id: req.id, result: {} }));
        return;
      }
      if (req.method === 'DSHInspector.getSources') {
        ws.send(JSON.stringify({ id: req.id, result: { sources } }));
        return;
      }
      if (req.method === 'DSHInspector.getCordisTree') {
        ws.send(JSON.stringify({ id: req.id, result: { tree } }));
        return;
      }
      ws.send(JSON.stringify({ id: req.id, error: { code: -32601, message: `unknown ${req.method}` } }));
    });
  });

  const server = http.createServer((req, res) => dshHandler(req, res, port));
  server.on('upgrade', (req, socket, head) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname;
    if (pathname === '/inspector/devtools/cdp' || pathname === '/devtools/page/cordis') {
      if (!inspectorOnPort && req.headers.cookie !== 'dsh_auth=cookie-ok') {
        socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n');
        return;
      }
      wss.handleUpgrade(req, socket, head, (ws) => wss.emit('connection', ws, req));
      return;
    }
    socket.destroy();
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const { port } = server.address();
  try {
    await fn({ port, baseUrl: `http://127.0.0.1:${port}` });
  } finally {
    await new Promise((resolve) => {
      wss.close(() => server.close(resolve));
    });
  }
}

test('fetchInspectorSnapshot connects through DSH Web token -> cookie -> bootstrap -> CDP and redacts secrets', async () => {
  await withMockServers({
    dshHandler: (req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/' && url.searchParams.get('token') === 'secret-boot-token-123') {
        res.writeHead(200, {
          'content-type': 'text/html',
          'set-cookie': 'dsh_auth=cookie-ok; Path=/; HttpOnly',
        });
        res.end('<html>ok</html>');
        return;
      }
      if (url.pathname === '/api/experimental-inspector/bootstrap') {
        if (req.headers.cookie !== 'dsh_auth=cookie-ok') {
          res.writeHead(401).end('unauthorized');
          return;
        }
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify({ ingestUrl: 'ws://127.0.0.1:9230/ingest', authToken: 'sk-should-be-redacted-123456' }));
        return;
      }
      res.writeHead(404).end('not found');
    },
  }, async ({ baseUrl }) => {
    const snap = await fetchInspectorSnapshot({ url: `${baseUrl}/?token=secret-boot-token-123` });
    assert.equal(snap.ok, true);
    assert.equal(snap.mode, 'dsh-web-cdp');
    assert.equal(snap.sources.length, 2);
    assert.equal(snap.summary.host.fiberCount, 2);
    assert.equal(snap.summary.clientCount, 2);
    const serialized = JSON.stringify(snap);
    assert.doesNotMatch(serialized, /secret-boot-token-123/, 'must redact URL token');
    assert.doesNotMatch(serialized, /sk-should-be-redacted/, 'must redact bootstrap secrets');
  });
});

test('fetchInspectorSnapshot connects directly to Inspector HTTP /json/list + CDP and fails loud when unmounted', async () => {
  await withMockServers({
    inspectorOnPort: true,
    dshHandler: (req, res, port) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/json/list') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify([{ webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/cordis` }]));
        return;
      }
      if (url.pathname === '/api/experimental-inspector/bootstrap') {
        res.writeHead(503).end('unavailable');
        return;
      }
      res.writeHead(404).end('not found');
    },
  }, async ({ baseUrl }) => {
    const direct = await fetchInspectorSnapshot({ inspectorUrl: baseUrl });
    assert.equal(direct.ok, true);
    assert.equal(direct.mode, 'inspector-direct');
    assert.equal(direct.summary.host.sourceId, 'host-0');

    await assert.rejects(
      fetchInspectorSnapshot({ url: `${baseUrl}/` }),
      /--inspector|not mounted|503/i,
    );
  });
});

test('fetchInspectorSnapshot --with-network enables CDP Network domain, counts failures, and redacts query tokens', async () => {
  await withMockServers({
    inspectorOnPort: true,
    dshHandler: (req, res, port) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      if (url.pathname === '/json/list') {
        res.writeHead(200, { 'content-type': 'application/json' });
        res.end(JSON.stringify([{ webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/cordis` }]));
        return;
      }
      res.writeHead(404).end('not found');
    },
  }, async ({ baseUrl }) => {
    const snap = await fetchInspectorSnapshot({ inspectorUrl: baseUrl, withNetwork: true, networkSettleMs: 30 });
    assert.equal(snap.ok, true);
    assert.equal(snap.network?.enabled, true);
    assert.equal(snap.network?.count, 1);
    assert.equal(snap.network?.failedCount, 1);
    const dumped = JSON.stringify(snap);
    assert.doesNotMatch(dumped, /net-secret-tok/);
    assert.match(dumped, /\[REDACTED\]/);
  });
});
