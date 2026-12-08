import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import type { Duplex } from 'node:stream'
import { test } from 'vitest'
import {
  fetchInspectorSnapshot,
  parseCliArgs,
  summarizeCordisTree,
} from '../../../probes/e2e/inspector-dump.mjs'

interface SessionSummary {
  schemaVersion: number
  host: {
    sourceId: string
    connection: { state: string }
    revision: number
    fiberCount: number
    contextCount: number
  } | null
  clientCount: number
  connectedClientCount: number
  clients: Array<{
    fiberCount: number
    connection: { state: string; reason?: string }
  }>
}

interface InspectorSnapshotResult {
  ok: boolean
  mode: string
  sources: unknown[]
  summary: { host: { sourceId: string; fiberCount: number }; clientCount: number }
  network?: { enabled: boolean; count: number; failedCount: number }
}

const runFetchInspectorSnapshot = fetchInspectorSnapshot as (opts: {
  url?: string
  inspectorUrl?: string
  withNetwork?: boolean
  networkSettleMs?: number
}) => Promise<InspectorSnapshotResult>

function encodeWsTextFrame(text: string): Buffer {
  const payload = Buffer.from(text, 'utf8')
  const len = payload.length
  if (len < 126) {
    const header = Buffer.from([0x81, len])
    return Buffer.concat([header, payload])
  }
  const header = Buffer.alloc(4)
  header.writeUInt8(0x81, 0)
  header.writeUInt8(126, 1)
  header.writeUInt16BE(len, 2)
  return Buffer.concat([header, payload])
}

function attachWsConnection(socket: Duplex, onMessage: (raw: string) => void): { send: (msg: string) => void } {
  let buf: Buffer = Buffer.alloc(0)
  socket.on('data', (chunk: Buffer) => {
    buf = Buffer.concat([buf, chunk])
    while (buf.length >= 2) {
      const b0 = buf.readUInt8(0)
      const b1 = buf.readUInt8(1)
      const opcode = b0 & 0x0f
      const masked = (b1 & 0x80) !== 0
      let payloadLen = b1 & 0x7f
      let offset = 2
      if (payloadLen === 126) {
        if (buf.length < offset + 2) return
        payloadLen = buf.readUInt16BE(offset)
        offset += 2
      } else if (payloadLen === 127) {
        if (buf.length < offset + 8) return
        payloadLen = Number(buf.readBigUInt64BE(offset))
        offset += 8
      }
      const maskBytes = masked ? 4 : 0
      if (buf.length < offset + maskBytes + payloadLen) return
      const mask = masked ? buf.subarray(offset, offset + 4) : null
      offset += maskBytes
      const payload = Buffer.from(buf.subarray(offset, offset + payloadLen))
      buf = buf.subarray(offset + payloadLen)
      if (mask) {
        for (let i = 0; i < payload.length; i += 1) {
          payload.writeUInt8(payload.readUInt8(i) ^ mask.readUInt8(i % 4), i)
        }
      }
      if (opcode === 0x8) {
        socket.end()
        return
      }
      if (opcode === 0x1) {
        onMessage(payload.toString('utf8'))
      }
    }
  })
  return {
    send: (msg: string) => { socket.write(encodeWsTextFrame(msg)) },
  }
}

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
  }
}

test('parseCliArgs parses inspector-dump flags and rejects invalid options', () => {
  const defaults = parseCliArgs([])
  assert.equal(defaults.json, false)
  assert.equal(defaults.strict, false)
  assert.equal(defaults.full, false)
  assert.equal(defaults.withNetwork, false)
  assert.equal(defaults.inspectorPort, 9230)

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
  ])
  assert.equal(custom.json, true)
  assert.equal(custom.strict, true)
  assert.equal(custom.full, true)
  assert.equal(custom.withNetwork, true)
  assert.equal(custom.inspectorPort, 9444)
  assert.equal(custom.url, 'http://127.0.0.1:4123/?token=secret')
  assert.equal(custom.timeoutMs, 7500)

  assert.throws(() => parseCliArgs(['--unknown-flag']), /unknown option/i)
  assert.throws(() => parseCliArgs(['--inspector-port', 'abc']), /invalid --inspector-port/i)
  assert.throws(() => parseCliArgs(['--url']), /missing value/i)
})

test('summarizeCordisTree summarizes real DSH CordisRuntimeTree host and client realms', () => {
  const tree = sampleTree()
  const summary = summarizeCordisTree(tree) as SessionSummary
  assert.ok(summary.host)
  const [c0, c1] = summary.clients
  assert.ok(c0 && c1)
  assert.equal(summary.schemaVersion, 0)
  assert.equal(summary.host.sourceId, 'host-0')
  assert.equal(summary.host.connection.state, 'connected')
  assert.equal(summary.host.revision, 4)
  assert.equal(summary.host.fiberCount, 2)
  assert.equal(summary.host.contextCount, 3)
  assert.equal(summary.clientCount, 2)
  assert.equal(summary.connectedClientCount, 1)
  assert.equal(c0.fiberCount, 1)
  assert.equal(c1.connection.state, 'disconnected')
  assert.equal(c1.connection.reason, 'tab closed')
})

interface MockServerContext {
  port: number
  baseUrl: string
}

async function withMockServers(
  {
    dshHandler,
    inspectorOnPort = false,
  }: {
    dshHandler: (req: http.IncomingMessage, res: http.ServerResponse, port: number) => void
    inspectorOnPort?: boolean
  },
  fn: (ctx: MockServerContext) => Promise<void>,
): Promise<void> {
  const tree = sampleTree()
  const sources = [
    { sourceId: 'host-0', kind: 'host', label: 'DSH Host', state: 'connected' },
    { sourceId: 'client-1', kind: 'client', label: 'Web Tab 1', state: 'connected' },
  ]
  const sockets = new Set<Duplex>()

  const server = http.createServer((req, res) => { dshHandler(req, res, port) })
  server.on('upgrade', (req, socket) => {
    const pathname = new URL(req.url ?? '/', 'http://127.0.0.1').pathname
    if (pathname === '/inspector/devtools/cdp' || pathname === '/devtools/page/cordis') {
      if (!inspectorOnPort && req.headers.cookie !== 'dsh_auth=cookie-ok') {
        socket.end('HTTP/1.1 401 Unauthorized\r\n\r\n')
        return
      }
      const key = req.headers['sec-websocket-key'] ?? ''
      const accept = crypto
        .createHash('sha1')
        .update(`${key}258EAFA5-E914-47DA-95CA-C5AB0DC85B11`)
        .digest('base64')
      socket.write(
        'HTTP/1.1 101 Switching Protocols\r\n'
        + 'Upgrade: websocket\r\n'
        + 'Connection: Upgrade\r\n'
        + `Sec-WebSocket-Accept: ${accept}\r\n\r\n`,
      )
      sockets.add(socket)
      socket.on('close', () => { sockets.delete(socket) })
      const conn = attachWsConnection(socket, (raw) => {
        const msg = JSON.parse(raw) as { id: number; method: string }
        if (msg.method === 'Network.enable') {
          conn.send(JSON.stringify({ id: msg.id, result: {} }))
          conn.send(JSON.stringify({
            method: 'Network.responseReceived',
            params: {
              response: { url: 'http://127.0.0.1:4123/bizsim/cases?token=net-secret-tok', status: 400 },
            },
          }))
          return
        }
        if (msg.method === 'Network.disable') {
          conn.send(JSON.stringify({ id: msg.id, result: {} }))
          return
        }
        if (msg.method === 'DSHInspector.getSources') {
          conn.send(JSON.stringify({ id: msg.id, result: { sources } }))
          return
        }
        if (msg.method === 'DSHInspector.getCordisTree') {
          conn.send(JSON.stringify({ id: msg.id, result: { tree } }))
          return
        }
        conn.send(JSON.stringify({ id: msg.id, error: { code: -32601, message: `unknown ${msg.method}` } }))
      })
      return
    }
    socket.destroy()
  })

  await new Promise<void>((resolve) => { server.listen(0, '127.0.0.1', resolve) })
  const address = server.address()
  assert.ok(address && typeof address === 'object')
  const { port } = address
  try {
    await fn({ port, baseUrl: `http://127.0.0.1:${port}` })
  } finally {
    for (const sock of sockets) sock.destroy()
    await new Promise<void>((resolve) => { server.close(() => { resolve() }) })
  }
}

test('fetchInspectorSnapshot connects through DSH Web token -> cookie -> bootstrap -> CDP and redacts secrets', async () => {
  await withMockServers({
    dshHandler: (req, res) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname === '/' && url.searchParams.get('token') === 'secret-boot-token-123') {
        res.writeHead(200, {
          'content-type': 'text/html',
          'set-cookie': 'dsh_auth=cookie-ok; Path=/; HttpOnly',
        })
        res.end('<html>ok</html>')
        return
      }
      if (url.pathname === '/api/experimental-inspector/bootstrap') {
        if (req.headers.cookie !== 'dsh_auth=cookie-ok') {
          res.writeHead(401).end('unauthorized')
          return
        }
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify({ ingestUrl: 'ws://127.0.0.1:9230/ingest', authToken: 'sk-should-be-redacted-123456' }))
        return
      }
      res.writeHead(404).end('not found')
    },
  }, async ({ baseUrl }) => {
    const snap = await runFetchInspectorSnapshot({ url: `${baseUrl}/?token=secret-boot-token-123` })
    assert.equal(snap.ok, true)
    assert.equal(snap.mode, 'dsh-web-cdp')
    assert.equal(snap.sources.length, 2)
    assert.equal(snap.summary.host.fiberCount, 2)
    assert.equal(snap.summary.clientCount, 2)
    const serialized = JSON.stringify(snap)
    assert.doesNotMatch(serialized, /secret-boot-token-123/, 'must redact URL token')
    assert.doesNotMatch(serialized, /sk-should-be-redacted/, 'must redact bootstrap secrets')
  })
})

test('fetchInspectorSnapshot connects directly to Inspector HTTP /json/list + CDP and fails loud when unmounted', async () => {
  await withMockServers({
    inspectorOnPort: true,
    dshHandler: (req, res, port) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname === '/json/list') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify([{ webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/cordis` }]))
        return
      }
      if (url.pathname === '/api/experimental-inspector/bootstrap') {
        res.writeHead(503).end('unavailable')
        return
      }
      res.writeHead(404).end('not found')
    },
  }, async ({ baseUrl }) => {
    const direct = await runFetchInspectorSnapshot({ inspectorUrl: baseUrl })
    assert.equal(direct.ok, true)
    assert.equal(direct.mode, 'inspector-direct')
    assert.equal(direct.summary.host.sourceId, 'host-0')

    await assert.rejects(
      runFetchInspectorSnapshot({ url: `${baseUrl}/` }),
      /--inspector|not mounted|503/i,
    )
  })
})

test('fetchInspectorSnapshot --with-network enables CDP Network domain, counts failures, and redacts query tokens', async () => {
  await withMockServers({
    inspectorOnPort: true,
    dshHandler: (req, res, port) => {
      const url = new URL(req.url ?? '/', 'http://127.0.0.1')
      if (url.pathname === '/json/list') {
        res.writeHead(200, { 'content-type': 'application/json' })
        res.end(JSON.stringify([{ webSocketDebuggerUrl: `ws://127.0.0.1:${port}/devtools/page/cordis` }]))
        return
      }
      res.writeHead(404).end('not found')
    },
  }, async ({ baseUrl }) => {
    const snap = await runFetchInspectorSnapshot({ inspectorUrl: baseUrl, withNetwork: true, networkSettleMs: 30 })
    assert.equal(snap.ok, true)
    assert.equal(snap.network?.enabled, true)
    assert.equal(snap.network?.count, 1)
    assert.equal(snap.network?.failedCount, 1)
    const dumped = JSON.stringify(snap)
    assert.doesNotMatch(dumped, /net-secret-tok/)
    assert.match(dumped, /\[REDACTED\]/)
  })
})
