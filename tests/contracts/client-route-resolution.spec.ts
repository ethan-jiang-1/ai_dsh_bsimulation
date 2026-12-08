import { test } from 'vitest'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import ts from 'typescript'
import { at } from '../helpers/paths.mjs'

/**
 * Browser-face client route-resolution guard (adapted from DSH 0.2.2
 * `vendor/dsh/scripts/verify-client-route-resolution.ts`):
 *
 * Every BizSim app-owned route (`bizsim/*`, `api/*`, `plugins/*`) addressed
 * from browser code MUST be document-relative (`bizsim/workspace`,
 * `bizsim/projection?run=...`) rather than root-absolute (`/bizsim/...`),
 * protocol-relative (`//host/bizsim/...`), or rebuilt from `window.location`.
 * Document-relative routes resolve cleanly both at root (`/`) and behind a
 * prefix-stripping reverse proxy (`dsh web --public-url https://host/ui/`).
 */

const APP_ROUTE_PREFIX = '(?:bizsim|api|plugins|open-in-app)(?:/|$)'
const ROOT_ABSOLUTE_ROUTE = new RegExp(`^/{1,2}${APP_ROUTE_PREFIX}`)
const ABSOLUTE_ROUTE = new RegExp(`^(?:[A-Za-z][A-Za-z\\d+.-]*:)?//[^/]+/${APP_ROUTE_PREFIX}`)
const LOCATION_EXPR = /^(?:(?:window|self|globalThis|document|top|parent|frames)\.)?(?:defaultView\.)?location(?:\.|$)/
const REQUEST_CALLS = new Set(['fetch', 'fetcher'])
const REQUEST_CTORS = new Set(['Request', 'EventSource', 'WebSocket', 'URL'])
const RESOURCE_PROPS = new Set(['href', 'src'])

export interface ClientRouteViolation {
  file: string
  line: number
  column: number
  rule: string
  pattern: string
}

interface StringLiteralHit {
  node: ts.Node
  text: string
}

function walkClientSources(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkClientSources(full, out)
    else if (entry.isFile() && /\.(?:ts|tsx|mjs)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full)
  }
  return out
}

function collectStringLiterals(node: ts.Node, acc: StringLiteralHit[] = []): StringLiteralHit[] {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    acc.push({ node, text: node.text })
    return acc
  }
  if (ts.isTemplateExpression(node)) {
    acc.push({ node: node.head, text: node.head.text })
    for (const span of node.templateSpans) collectStringLiterals(span.expression, acc)
    return acc
  }
  node.forEachChild((child) => { collectStringLiterals(child, acc) })
  return acc
}

function readsLocation(node: ts.Node): boolean {
  if (ts.isPropertyAccessExpression(node) || ts.isIdentifier(node)) {
    const compact = node.getText().replace(/\s+/g, '')
    if (LOCATION_EXPR.test(compact)) return true
  }
  let found = false
  node.forEachChild((child) => {
    if (!found && readsLocation(child)) found = true
  })
  return found
}

function calleeName(expr: ts.Expression): string | undefined {
  if (ts.isIdentifier(expr)) return expr.text
  if (ts.isPropertyAccessExpression(expr)) return expr.name.text
  return undefined
}

/**
 * Scan one client JS/MJS module with the real TypeScript AST parser and return
 * every root-absolute, absolute, or location-based app route violation.
 */
export function scanClientRoutes(fileLabel: string, sourceText: string): ClientRouteViolation[] {
  const kind = fileLabel.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : (fileLabel.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS)
  const sf = ts.createSourceFile(fileLabel, sourceText, ts.ScriptTarget.Latest, true, kind)
  const violations: ClientRouteViolation[] = []

  function report(node: ts.Node, rule: string, pattern: string): void {
    const { line, character } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
    violations.push({ file: fileLabel, line: line + 1, column: character + 1, rule, pattern })
  }

  function inspectTarget(expr: ts.Expression | undefined): void {
    if (!expr) return
    if (readsLocation(expr)) {
      report(expr, 'location-base', expr.getText(sf).slice(0, 80))
    }
    for (const { node, text } of collectStringLiterals(expr)) {
      if (ROOT_ABSOLUTE_ROUTE.test(text) || ABSOLUTE_ROUTE.test(text)) {
        report(node, 'request-target', text)
      }
    }
  }

  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node)) {
      const name = calleeName(node.expression)
      if (name && REQUEST_CALLS.has(name) && node.arguments.length > 0) {
        inspectTarget(node.arguments[0])
      }
    } else if (ts.isNewExpression(node)) {
      const name = calleeName(node.expression)
      if (name && REQUEST_CTORS.has(name) && node.arguments && node.arguments.length > 0) {
        inspectTarget(node.arguments[0])
      }
    } else if (ts.isPropertyAssignment(node)) {
      const prop = ts.isIdentifier(node.name) || ts.isStringLiteral(node.name) ? node.name.text : ''
      if (RESOURCE_PROPS.has(prop)) inspectTarget(node.initializer)
    } else if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.EqualsToken) {
      if (ts.isPropertyAccessExpression(node.left) && RESOURCE_PROPS.has(node.left.name.text)) {
        inspectTarget(node.right)
      }
    }
    node.forEachChild(visit)
  }

  // Also scan direct route-builder string literals (e.g. `var base = '/bizsim/projection?...'`).
  function visitRouteLiterals(node: ts.Node): void {
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (ROOT_ABSOLUTE_ROUTE.test(node.text) || ABSOLUTE_ROUTE.test(node.text)) {
        const already = violations.some((v) => {
          const { line } = sf.getLineAndCharacterOfPosition(node.getStart(sf))
          return v.line === line + 1 && v.pattern === node.text
        })
        if (!already) report(node, 'request-target', node.text)
      }
    }
    node.forEachChild(visitRouteLiterals)
  }

  visit(sf)
  visitRouteLiterals(sf)
  return violations
}

test('all client source modules and shipped client.js use document-relative bizsim/* routes (zero root-absolute routes)', () => {
  const clientDir = at('packages/bizsim-pack/src/client')
  const files = walkClientSources(clientDir).sort()
  assert.ok(files.length >= 20, `expected >= 20 client source modules, found ${files.length}`)

  const allViolations: ClientRouteViolation[] = []
  for (const file of files) {
    const rel = path.relative(at(''), file)
    const source = fs.readFileSync(file, 'utf8')
    allViolations.push(...scanClientRoutes(rel, source))
  }
  assert.deepEqual(
    allViolations,
    [],
    `client source modules must use document-relative bizsim/* routes:\n${JSON.stringify(allViolations, null, 2)}`,
  )

  const built = fs.readFileSync(at('packages/bizsim-pack/lib/client.js'), 'utf8')
  assert.doesNotMatch(
    built,
    /['"`]\/bizsim\//,
    'built packages/bizsim-pack/lib/client.js must contain zero root-absolute /bizsim/ route literals',
  )
})

test('scanClientRoutes catches root-absolute, protocol-relative, href, and location-base violations (negative control)', () => {
  const badSample = `
    export function bad(run) {
      fetch('/bizsim/cases');
      fetch('//evil.example/bizsim/workspace');
      fetch(window.location.origin + '/bizsim/run-settings');
      return { href: '/bizsim/final?run=' + run };
    }
  `
  const violations = scanClientRoutes('synthetic-bad.mjs', badSample)
  assert.ok(violations.some(v => v.rule === 'request-target' && v.pattern === '/bizsim/cases'))
  assert.ok(violations.some(v => v.rule === 'request-target' && v.pattern === '//evil.example/bizsim/workspace'))
  assert.ok(violations.some(v => v.rule === 'location-base'))
  assert.ok(violations.some(v => v.rule === 'request-target' && v.pattern === '/bizsim/final?run='))
})

test('document-relative bizsim/* routes survive a prefix-stripping reverse proxy (/ui/) while root-absolute /bizsim/* 404s', async () => {
  // Upstream DSH + BizSim host serving routes at root `/bizsim/*`.
  const upstream = http.createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://127.0.0.1')
    if (url.pathname === '/bizsim/workspace') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true, route: url.pathname }))
      return
    }
    if (url.pathname === '/bizsim/projection') {
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ ok: true, route: url.pathname, run: url.searchParams.get('run') }))
      return
    }
    res.writeHead(404, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ error: 'upstream-not-found', path: url.pathname }))
  })
  await new Promise<void>((resolve) => {
    upstream.listen(0, '127.0.0.1', () => { resolve() })
  })
  const upstreamAddr = upstream.address()
  assert.ok(upstreamAddr && typeof upstreamAddr === 'object')
  const upstreamOrigin = `http://127.0.0.1:${upstreamAddr.port}`

  // Prefix-stripping reverse proxy mounted at `/ui/` (mirrors `vendor/dsh/apps/web/tests/prefix-proxy.ts`).
  const PREFIX = '/ui'
  const handleProxyRequest = async (req: http.IncomingMessage, res: http.ServerResponse): Promise<void> => {
    const incoming = req.url ?? '/'
    if (!incoming.startsWith(`${PREFIX}/`)) {
      res.writeHead(404, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: 'proxy-prefix-bypass', path: incoming }))
      return
    }
    const stripped = incoming.slice(PREFIX.length)
    const forwarded = await fetch(`${upstreamOrigin}${stripped}`)
    res.writeHead(forwarded.status, { 'content-type': forwarded.headers.get('content-type') ?? 'application/json' })
    res.end(await forwarded.text())
  }
  const proxy = http.createServer((req, res) => {
    void handleProxyRequest(req, res).catch((err: unknown) => {
      res.writeHead(500, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ error: String(err) }))
    })
  })
  await new Promise<void>((resolve) => {
    proxy.listen(0, '127.0.0.1', () => { resolve() })
  })
  const proxyAddr = proxy.address()
  assert.ok(proxyAddr && typeof proxyAddr === 'object')
  const proxyOrigin = `http://127.0.0.1:${proxyAddr.port}`
  const documentBase = `${proxyOrigin}${PREFIX}/`

  try {
    // Document-relative client routes resolve under `/ui/bizsim/*` and succeed through the proxy.
    const wsRes = await fetch(new URL('bizsim/workspace', documentBase))
    assert.equal(wsRes.status, 200)
    assert.deepEqual(await wsRes.json(), { ok: true, route: '/bizsim/workspace' })

    const projRes = await fetch(new URL('bizsim/projection?run=case-alpha', documentBase))
    assert.equal(projRes.status, 200)
    assert.deepEqual(await projRes.json(), { ok: true, route: '/bizsim/projection', run: 'case-alpha' })

    // Contrast: a root-absolute `/bizsim/workspace` escapes `/ui/` and 404s at the proxy.
    const brokenRes = await fetch(new URL('/bizsim/workspace', documentBase))
    assert.equal(brokenRes.status, 404)
    assert.deepEqual(await brokenRes.json(), { error: 'proxy-prefix-bypass', path: '/bizsim/workspace' })
  } finally {
    await new Promise<void>((resolve) => { proxy.close(() => { resolve() }) })
    await new Promise<void>((resolve) => { upstream.close(() => { resolve() }) })
  }
})
