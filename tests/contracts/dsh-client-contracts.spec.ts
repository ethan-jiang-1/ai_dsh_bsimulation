import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import ts from 'typescript'
import { ROOT } from '../helpers/paths.ts'
import { dshIcon, setDshPrimitives, setStrictPrimitivesCheck } from '../../packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'

const CLIENT_SRC_DIR = path.join(ROOT, 'packages/bizsim-pack/src/client')

function readRequired(relPath: string): { full: string; text: string } {
  const full = path.join(ROOT, relPath)
  assert.equal(fs.existsSync(full), true, `expected vendor/dsh contract file to exist: ${relPath}`)
  return { full, text: fs.readFileSync(full, 'utf8') }
}

function walkClientCode(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) walkClientCode(full, out)
    else if (/\.(ts|tsx|mjs)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) out.push(full)
  }
  return out.sort()
}

function scriptKindFor(fileLabel: string): ts.ScriptKind {
  if (fileLabel.endsWith('.tsx')) return ts.ScriptKind.TSX
  if (fileLabel.endsWith('.ts')) return ts.ScriptKind.TS
  return ts.ScriptKind.JS
}

/** Collect every exported value symbol name from a TS/TSX file (following local re-exports one hop). */
function collectTsValueExports(relPath: string, visited = new Set<string>()): Set<string> {
  const normalized = relPath.replaceAll('\\', '/')
  if (visited.has(normalized)) return new Set()
  visited.add(normalized)
  const { full, text } = readRequired(normalized)
  const sf = ts.createSourceFile(full, text, ts.ScriptTarget.Latest, true, normalized.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS)
  const names = new Set<string>()

  const isExported = (node: ts.Node): boolean =>
    ts.canHaveModifiers(node) && Boolean(ts.getModifiers(node)?.some(m => m.kind === ts.SyntaxKind.ExportKeyword))

  for (const stmt of sf.statements) {
    if (ts.isExportDeclaration(stmt)) {
      if (stmt.isTypeOnly) continue
      if (stmt.exportClause && ts.isNamedExports(stmt.exportClause)) {
        for (const el of stmt.exportClause.elements) {
          if (!el.isTypeOnly) names.add(el.name.text)
        }
      } else if (!stmt.exportClause && stmt.moduleSpecifier && ts.isStringLiteral(stmt.moduleSpecifier)) {
        const spec = stmt.moduleSpecifier.text
        if (spec.startsWith('.')) {
          const base = path.dirname(normalized)
          const candidate = path.posix.normalize(path.posix.join(base, spec))
          for (const ext of ['', '.ts', '.tsx', '/index.ts', '/index.tsx']) {
            const target = candidate.endsWith('.ts') || candidate.endsWith('.tsx') ? candidate : `${candidate}${ext}`
            if (fs.existsSync(path.join(ROOT, target))) {
              for (const n of collectTsValueExports(target, visited)) names.add(n)
              break
            }
          }
        }
      }
      continue
    }
    if (!isExported(stmt)) continue
    if (ts.isFunctionDeclaration(stmt) || ts.isClassDeclaration(stmt)) {
      if (stmt.name) names.add(stmt.name.text)
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) names.add(decl.name.text)
      }
    }
  }
  return names
}

type MemberContract = { kind: 'method'; minArgs: number; maxArgs: number } | { kind: 'prop' }

/** Collect `{ methodName -> { minArgs, maxArgs } | { prop: true } }` from a TS class/interface declaration. */
function collectTsTypeMembers(relPath: string, typeNames: readonly string[]): Map<string, MemberContract> {
  const { full, text } = readRequired(relPath)
  const sf = ts.createSourceFile(full, text, ts.ScriptTarget.Latest, true)
  const targetSet = new Set(typeNames)
  const members = new Map<string, MemberContract>()

  function visit(node: ts.Node): void {
    if ((ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)) && node.name && targetSet.has(node.name.text)) {
      for (const m of node.members) {
        const memberName = 'name' in m ? m.name : undefined
        if (!memberName || !ts.isPropertyName(memberName)) continue
        const name = ts.isIdentifier(memberName) || ts.isStringLiteral(memberName) ? memberName.text : memberName.getText(sf)
        if (ts.isMethodDeclaration(m) || ts.isMethodSignature(m)) {
          const minArgs = m.parameters.filter(p => !p.questionToken && !p.initializer && !p.dotDotDotToken).length
          const hasRest = m.parameters.some(p => Boolean(p.dotDotDotToken))
          members.set(name, { kind: 'method', minArgs, maxArgs: hasRest ? Infinity : m.parameters.length })
        } else if (ts.isPropertyDeclaration(m) || ts.isPropertySignature(m) || ts.isGetAccessorDeclaration(m)) {
          if (m.type && ts.isFunctionTypeNode(m.type)) {
            const minArgs = m.type.parameters.filter(p => !p.questionToken && !p.dotDotDotToken).length
            const hasRest = m.type.parameters.some(p => Boolean(p.dotDotDotToken))
            members.set(name, { kind: 'method', minArgs, maxArgs: hasRest ? Infinity : m.type.parameters.length })
          } else {
            members.set(name, { kind: 'prop' })
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  assert.ok(members.size > 0, `expected non-empty member contract for ${typeNames.join(',')} in ${relPath}`)
  return members
}

/**
 * Inspect a JS/MJS source string for:
 * 1) `dshIcon('...')` string literals & `ROLE_ICONS` string values
 * 2) `PRIMITIVES.<prop>` property accesses
 * 3) Direct method calls on named DSH service receivers
 *    (`layout`, `inputActions`, `sidebarRight`, `sidebarRightTabs`, `commandUi`, `uiWorkspace`)
 */
function findClientBoundaryViolations(
  fileLabel: string,
  sourceText: string,
  {
    primitivesExports,
    serviceContracts,
  }: {
    primitivesExports: ReadonlySet<string>
    serviceContracts: ReadonlyMap<string, ReadonlyMap<string, MemberContract>>
  },
): string[] {
  const sf = ts.createSourceFile(fileLabel, sourceText, ts.ScriptTarget.Latest, true, scriptKindFor(fileLabel))
  const violations: string[] = []

  function receiverServiceName(expr: ts.Expression): string | null {
    if (ts.isIdentifier(expr) && serviceContracts.has(expr.text)) return expr.text
    if (
      ts.isPropertyAccessExpression(expr)
      && ts.isIdentifier(expr.expression)
      && ['ctx', 'props', 'scope', 'remote'].includes(expr.expression.text)
      && serviceContracts.has(expr.name.text)
    ) {
      return expr.name.text
    }
    return null
  }

  function hasExplicitArityGuard(callNode: ts.CallExpression, svc: string, method: string): boolean {
    let cur: ts.Node | undefined = callNode.parent
    while (cur) {
      if (ts.isIfStatement(cur)) {
        const condText = cur.expression.getText(sf).replace(/\s+/g, '')
        if (
          condText.includes(`${svc}.${method}.length<=1`)
          || condText.includes(`ctx.${svc}.${method}.length<=1`)
          || condText.includes(`props.${svc}.${method}.length<=1`)
        ) {
          return true
        }
      }
      cur = cur.parent
    }
    return false
  }

  function visit(node: ts.Node): void {
    // 1. dshIcon('IconName', ...)
    if (ts.isCallExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'dshIcon') {
      const first = node.arguments[0]
      if (first && ts.isStringLiteral(first) && !primitivesExports.has(first.text)) {
        violations.push(`${fileLabel}: dshIcon('${first.text}') does not exist in @deepseek-ai/dsh-client-ui-primitives`)
      }
    }

    // 2. ROLE_ICONS = { role: 'IconName', ... }
    if (
      ts.isVariableDeclaration(node)
      && ts.isIdentifier(node.name)
      && /ICONS$/i.test(node.name.text)
      && node.initializer
      && ts.isObjectLiteralExpression(node.initializer)
    ) {
      for (const prop of node.initializer.properties) {
        if (ts.isPropertyAssignment(prop) && ts.isStringLiteral(prop.initializer) && /^Icon[A-Z]/.test(prop.initializer.text)) {
          if (!primitivesExports.has(prop.initializer.text)) {
            violations.push(
              `${fileLabel}: ${node.name.text}.${prop.name.getText(sf)}='${prop.initializer.text}' does not exist in @deepseek-ai/dsh-client-ui-primitives`,
            )
          }
        }
      }
    }

    // 3. PRIMITIVES.<prop>
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'PRIMITIVES') {
      const prop = node.name.text
      if (!primitivesExports.has(prop)) {
        violations.push(`${fileLabel}: PRIMITIVES.${prop} is not exported by @deepseek-ai/dsh-client-ui-primitives`)
      }
    }

    // 4. Service method calls: layout.foo(...), ctx.sidebarRight.bar(...), inputActions.insertText(...)
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const svc = receiverServiceName(node.expression.expression)
      if (svc) {
        const method = node.expression.name.text
        const contract = serviceContracts.get(svc)
        const sig = contract?.get(method)
        if (!sig) {
          violations.push(`${fileLabel}: ${svc}.${method}() does not exist on real vendor/dsh ${svc} contract`)
        } else if (sig.kind === 'method') {
          const argc = node.arguments.length
          if (argc < sig.minArgs && !hasExplicitArityGuard(node, svc, method)) {
            violations.push(`${fileLabel}: ${svc}.${method}() called with ${argc} arg(s), but real vendor/dsh requires >= ${sig.minArgs}`)
          } else if (argc > sig.maxArgs) {
            violations.push(`${fileLabel}: ${svc}.${method}() called with ${argc} arg(s), but real vendor/dsh accepts <= ${sig.maxArgs}`)
          }
        }
      }
    }

    // 5. typeof <service>.<method> === 'function' guards must still name real DSH methods (prevents BUG-546 silent dead no-ops)
    if (
      ts.isTypeOfExpression(node)
      && ts.isPropertyAccessExpression(node.expression)
    ) {
      const svc = receiverServiceName(node.expression.expression)
      if (svc) {
        const member = node.expression.name.text
        const contract = serviceContracts.get(svc)
        if (!contract?.has(member)) {
          violations.push(`${fileLabel}: typeof ${svc}.${member} checks nonexistent real vendor/dsh ${svc} member`)
        }
      }
    }

    ts.forEachChild(node, visit)
  }

  visit(sf)
  return violations
}

const PRIMITIVES_EXPORTS = collectTsValueExports('vendor/dsh/packages/client/ui-primitives/src/client/index.ts')
const SERVICE_CONTRACTS = new Map<string, Map<string, MemberContract>>([
  ['layout', collectTsTypeMembers('vendor/dsh/packages/client/ui-layout/src/client/service.ts', ['LayoutController'])],
  ['inputActions', collectTsTypeMembers('vendor/dsh/packages/client/ui-conversation/src/client/contract/input.ts', ['InputActions'])],
  ['sidebarRight', collectTsTypeMembers('vendor/dsh/packages/client/ui-sidebar-right/src/client/service.ts', ['SidebarRightController'])],
  ['sidebarRightTabs', collectTsTypeMembers('vendor/dsh/packages/client/ui-sidebar-right/src/client/tab-registry.ts', ['SidebarRightTabRegistry'])],
  ['commandUi', collectTsTypeMembers('vendor/dsh/packages/client/ui-commands/src/client/service.ts', ['CommandUiRuntime'])],
  ['shortcuts', collectTsTypeMembers('vendor/dsh/packages/client/shortcuts/src/client/types.ts', ['Shortcuts'])],
  ['uiWorkspace', collectTsTypeMembers('vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts', ['UiWorkspace'])],
  ['conversation', collectTsTypeMembers('vendor/dsh/packages/client/ui-conversation/src/client/service.ts', ['IConversation'])],
  ['blocks', collectTsTypeMembers('vendor/dsh/packages/client/ui-conversation/src/client/contract/composer-blocks.ts', ['ComposerBlocks'])],
  ['sessions', collectTsTypeMembers('vendor/dsh/packages/api/session-controller/src/client/contract/sessions.ts', ['ISessions'])],
  ['workspaces', collectTsTypeMembers('vendor/dsh/packages/api/workspace-controller/src/client/service.ts', ['IWorkspaces'])],
  ['workspaceFiles', collectTsTypeMembers('vendor/dsh/packages/api/workspace-files/src/index.ts', ['WorkspaceFiles'])],
])

test('every dshIcon, PRIMITIVES property, and DSH client service call in src/client/ matches real vendor/dsh contracts', () => {
  assert.ok(PRIMITIVES_EXPORTS.size >= 40, `expected >= 40 real ui-primitives exports, got ${PRIMITIVES_EXPORTS.size}`)
  const files = walkClientCode(CLIENT_SRC_DIR)
  assert.ok(files.length >= 20, `expected >= 20 client source modules, got ${files.length}`)

  const allViolations: string[] = []
  for (const file of files) {
    const rel = path.relative(ROOT, file).replaceAll('\\', '/')
    const text = fs.readFileSync(file, 'utf8')
    allViolations.push(...findClientBoundaryViolations(rel, text, {
      primitivesExports: PRIMITIVES_EXPORTS,
      serviceContracts: SERVICE_CONTRACTS,
    }))
  }
  assert.deepEqual(allViolations, [], `DSH client contract violations:\n${allViolations.join('\n')}`)
})

test('negative controls: AST boundary checker catches nonexistent icon, layout.openMainPanel, and 1-arg inputActions.insertText', () => {
  const badIcon = findClientBoundaryViolations('synthetic/tool-views.mjs', `
    var ROLE_ICONS = { critic: 'IconAlertCircleOutlineRegular' };
    export function x() { return dshIcon('IconDoesNotExistRegular'); }
  `, { primitivesExports: PRIMITIVES_EXPORTS, serviceContracts: SERVICE_CONTRACTS })
  assert.equal(badIcon.length, 2, `expected 2 icon errors, got ${JSON.stringify(badIcon)}`)
  assert.match(badIcon[0] ?? '', /IconAlertCircleOutlineRegular/)
  assert.match(badIcon[1] ?? '', /IconDoesNotExistRegular/)

  const badLayout = findClientBoundaryViolations('synthetic/registration.mjs', `
    export function openCasesHub(ctx) {
      var layout = ctx.get('layout');
      if (layout && typeof layout.openMainPanel === 'function') layout.openMainPanel('cases');
    }
  `, { primitivesExports: PRIMITIVES_EXPORTS, serviceContracts: SERVICE_CONTRACTS })
  assert.ok(badLayout.length >= 2, `expected both typeof and call violations for layout.openMainPanel, got ${JSON.stringify(badLayout)}`)
  assert.match(badLayout.join('\n'), /layout\.openMainPanel/)

  const badInsertText = findClientBoundaryViolations('synthetic/intake-actions.mjs', `
    export function insert(inputActions, props, line) {
      inputActions.insertText(line);
      props.inputActions.insertText(line);
      props.sidebarRight.nonexistentPanel();
    }
  `, { primitivesExports: PRIMITIVES_EXPORTS, serviceContracts: SERVICE_CONTRACTS })
  assert.equal(badInsertText.length, 3, `expected 3 violations (bare + props.inputActions + props.sidebarRight), got ${JSON.stringify(badInsertText)}`)
  assert.match(badInsertText[0] ?? '', /requires >= 2/)
  assert.match(badInsertText[1] ?? '', /requires >= 2/)
  assert.match(badInsertText[2] ?? '', /sidebarRight\.nonexistentPanel/)
})

test('host Config schema accepts real DSH credentials and defaultWorkspace config shapes and rejects invalid types', async () => {
  const hostMod = await import('../../packages/bizsim-pack/src/index.ts')
  const validate = hostMod.Config?.['~standard']?.validate
  assert.equal(typeof validate, 'function', 'host plugin must export Standard-Schema Config["~standard"].validate')

  const valid = validate({
    defaultWorkspace: { directoryName: 'my-bizsim-ws', env: { BSIM_DEFAULT_WORKSPACE_NAME: 'override-ws' } },
    credentials: { inherit: true, sourceHome: '/tmp/dsh-source-home' },
  })
  assert.equal('issues' in valid, false, `valid config should produce no issues, got ${JSON.stringify(valid)}`)
  assert.ok('value' in valid)
  assert.equal(valid.value.defaultWorkspace?.directoryName, 'my-bizsim-ws')
  assert.equal(valid.value.credentials?.inherit, true)
  assert.equal(valid.value.credentials?.sourceHome, '/tmp/dsh-source-home')

  const badEnv = validate({ defaultWorkspace: { env: 'not-an-object' } })
  assert.ok('issues' in badEnv && badEnv.issues.length > 0, 'Config must reject string defaultWorkspace.env (BUG-503 regression guard)')

  const badBadInherit = validate({ credentials: { inherit: 'yes' } })
  assert.ok(
    'issues' in badBadInherit && badBadInherit.issues.length > 0,
    'Config must reject non-boolean credentials.inherit (BUG-478 regression guard)',
  )
})

interface BridgeDiagnostic {
  code: number
  file: string
  message: string
}

let cachedBridgeConfig: ts.ParsedCommandLine | null = null
let cachedBridgeProgram: ts.Program | null = null
let cachedBaseHost: ts.CompilerHost | null = null
const cachedSourceFiles = new Map<string, ts.SourceFile>()
function compileVirtualBridgeProbe(
  probeName: string,
  probeSource: string,
  { onlyVirtual = false }: { onlyVirtual?: boolean } = {},
): BridgeDiagnostic[] {
  if (!cachedBridgeConfig) {
    const cfgPath = path.join(ROOT, 'packages/bizsim-pack/tsconfig.client.json')
    const read = ts.readConfigFile(cfgPath, (fileName: string) => ts.sys.readFile(fileName))
    assert.equal(read.error, undefined, 'packages/bizsim-pack/tsconfig.client.json must load cleanly')
    cachedBridgeConfig = ts.parseJsonConfigFileContent(read.config, ts.sys, path.dirname(cfgPath))
  }
  const parsed = cachedBridgeConfig
  if (!cachedBaseHost) cachedBaseHost = ts.createCompilerHost(parsed.options, true)
  const baseHost = cachedBaseHost
  const virtualPath = path.join(ROOT, 'packages/bizsim-pack/src/client/contract', probeName).replaceAll('\\', '/')
  const host: ts.CompilerHost = {
    ...baseHost,
    fileExists: (fileName: string) => fileName.replaceAll('\\', '/') === virtualPath || baseHost.fileExists(fileName),
    readFile: (fileName: string) => (fileName.replaceAll('\\', '/') === virtualPath ? probeSource : baseHost.readFile(fileName)),
    getSourceFile: (
      fileName: string,
      languageVersion: ts.ScriptTarget | ts.CreateSourceFileOptions,
      onError?: (message: string) => void,
      shouldCreateNewSourceFile?: boolean,
    ) => {
      const normalized = fileName.replaceAll('\\', '/')
      if (normalized === virtualPath) {
        return ts.createSourceFile(fileName, probeSource, languageVersion, true, ts.ScriptKind.TS)
      }
      const cached = cachedSourceFiles.get(normalized)
      if (cached) return cached
      const sf = baseHost.getSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile)
      if (sf) cachedSourceFiles.set(normalized, sf)
      return sf
    },
  }
  const program = ts.createProgram([...parsed.fileNames, virtualPath], parsed.options, host, cachedBridgeProgram ?? undefined)
  cachedBridgeProgram = program
  const targetSf = onlyVirtual ? program.getSourceFile(virtualPath) : undefined
  return ts.getPreEmitDiagnostics(program, targetSf).map(d => ({
    code: d.code,
    file: d.file?.fileName.replaceAll('\\', '/') ?? '',
    message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  }))
}

test('real vendor/dsh TS contracts compile against client tsconfig and catch ToolResultNode, MarkdownLabels, PartialArguments, and conversation shape regressions', () => {
  const okDiags = compileVirtualBridgeProbe('__probe-ok.ts', `
    import type { StartedToolCall, ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client';
    import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives';
    import type { IConversation } from '@deepseek-ai/dsh-client-ui-conversation/client';
    import type { WorkspaceFilesNamespace } from '../../../../../vendor/dsh/packages/api/workspace-files/lib/types/client/remote.d.ts';
    export function verifyOk(
      node: ToolResultNode,
      call: StartedToolCall,
      blocks: IConversation['blocks'],
      conv: IConversation,
      wf: WorkspaceFilesNamespace,
      sid: Parameters<IConversation['blocks']['set']>[0],
      ac: AbortSignal,
    ) {
      const t: number | null = node.callTime;
      const desc: string | undefined = call.args.text('description');
      const labels: MarkdownLabels = {
        code: { copyLabel: 'Copy', copiedLabel: 'Copied' },
        footnotes: 'Footnotes',
      };
      blocks.set(sid, { reason: 'Read-only viewer' });
      const stream = wf.changes(sid as never, '/ws', ac);
      return { t, desc, labels, conv, stream };
    }
  `)
  assert.deepEqual(okDiags, [], `valid DSH TS bridge probe must have 0 diagnostics:\n${JSON.stringify(okDiags, null, 2)}`)

  const badCallTime = compileVirtualBridgeProbe('__probe-bad-calltime.ts', `
    import type { ToolResultNode } from '@deepseek-ai/dsh-client-ui-chat/client';
    export function bad(node: ToolResultNode) {
      return node.call?.time;
    }
  `, { onlyVirtual: true })
  assert.ok(badCallTime.some(d => /time/.test(d.message)), `expected TS error on ToolResultNode.call.time, got ${JSON.stringify(badCallTime)}`)

  const badMdLabels = compileVirtualBridgeProbe('__probe-bad-mdlabels.ts', `
    import type { MarkdownLabels } from '@deepseek-ai/dsh-client-ui-primitives';
    export const labels: MarkdownLabels = { code: 'Copy', footnotes: 'Footnotes' };
  `, { onlyVirtual: true })
  assert.ok(badMdLabels.some(d => /code|string/i.test(d.message)), `expected TS error on string MarkdownLabels.code, got ${JSON.stringify(badMdLabels)}`)

  const badPartialArgs = compileVirtualBridgeProbe('__probe-bad-partialargs.ts', `
    import type { StartedToolCall } from '@deepseek-ai/dsh-client-ui-chat/client';
    export function bad(call: StartedToolCall) {
      return call.args.description;
    }
  `, { onlyVirtual: true })
  assert.ok(badPartialArgs.some(d => /description/.test(d.message)), `expected TS error on raw PartialArguments property access, got ${JSON.stringify(badPartialArgs)}`)

  const badConv = compileVirtualBridgeProbe('__probe-bad-conv.ts', `
    import type { IConversation } from '@deepseek-ai/dsh-client-ui-conversation/client';
    export function bad(conv: IConversation) {
      return conv.nonexistent();
    }
  `, { onlyVirtual: true })
  assert.ok(badConv.some(d => /nonexistent/.test(d.message)), `expected TS error on missing IConversation method, got ${JSON.stringify(badConv)}`)
}, 90_000)

test('client sources use MarkdownCodeLabels object and primary block.callTime, and strict primitives mode fails loud on unknown icons', () => {
  const primSource = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/src/client/contract/dsh-primitives.tsx'), 'utf8')
  assert.match(primSource, /const MD_LABELS = \{\s*code:\s*\{\s*copyLabel:/, 'MD_LABELS.code must be a MarkdownCodeLabels object')
  const toolViewsSource = fs.readFileSync(path.join(ROOT, 'packages/bizsim-pack/src/client/expert/tool-views.tsx'), 'utf8')
  assert.match(toolViewsSource, /typeof block\.callTime === 'number'/, 'ExpertToolCard elapsedLabel must read primary ToolResultNode.callTime')

  setDshPrimitives({ Button: () => null, Tag: () => null, StateDot: () => null })
  try {
    setStrictPrimitivesCheck(false)
    assert.equal(dshIcon('IconDoesNotExistRegular'), null, 'production fallback returns null when strict mode is off')
    setStrictPrimitivesCheck(true)
    assert.throws(() => dshIcon('IconDoesNotExistRegular'), /unknown DSH primitive icon: IconDoesNotExistRegular/)
  } finally {
    setStrictPrimitivesCheck(false)
    setDshPrimitives(null)
  }
})

interface SlotMapEntry {
  kind: string | null
  scope: string | null
  file: string
}

/** Recursively walk compiled `vendor/dsh/packages/.../lib/types/` `.d.ts` files and collect every merged `SlotMap` declaration. */
function collectDshSlotMap(): Map<string, SlotMapEntry> {
  const packagesRoot = path.join(ROOT, 'vendor/dsh/packages')
  const dtsFiles: string[] = []
  function walkTypes(dir: string): void {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.')) continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walkTypes(full)
      else if (full.replaceAll('\\', '/').includes('/lib/types/') && entry.name.endsWith('.d.ts')) dtsFiles.push(full)
    }
  }
  walkTypes(packagesRoot)
  const slotMap = new Map<string, SlotMapEntry>()
  for (const file of dtsFiles.sort()) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
    function visit(node: ts.Node): void {
      if (ts.isInterfaceDeclaration(node) && node.name.text === 'SlotMap') {
        for (const member of node.members) {
          const memberName = member.name
          if (!memberName || (!ts.isStringLiteral(memberName) && !ts.isIdentifier(memberName))) continue
          const slotName = memberName.text
          const memberType = ts.isPropertySignature(member) ? member.type : undefined
          const bodyText = memberType ? memberType.getText(sf) : ''
          const kind = bodyText.match(/\bkind\s*:\s*['"]([^'"]+)['"]/)?.[1] ?? null
          const scope = bodyText.match(/\bscope\s*:\s*['"]([^'"]+)['"]/)?.[1] ?? null
          slotMap.set(slotName, { kind, scope, file: path.relative(ROOT, file).replaceAll('\\', '/') })
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }
  return slotMap
}

interface RegisteredSlotEntry {
  name: string
  kind: string | null
  scope: string | null
}

/** Check every `slots.register` and `slots.inject` call in a client module against DSH's merged `SlotMap`. */
function findClientSlotViolations(
  fileLabel: string,
  sourceText: string,
  slotMap: ReadonlyMap<string, SlotMapEntry>,
): { violations: string[]; registered: RegisteredSlotEntry[] } {
  const sf = ts.createSourceFile(fileLabel, sourceText, ts.ScriptTarget.Latest, true, scriptKindFor(fileLabel))
  const violations: string[] = []
  const registered: RegisteredSlotEntry[] = []

  function propStringOrExpr(
    objLit: ts.ObjectLiteralExpression,
    keyName: string,
  ): { present: boolean; value: string | null } {
    for (const prop of objLit.properties) {
      if (!ts.isPropertyAssignment(prop)) continue
      const propKey = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : null
      if (propKey !== keyName) continue
      if (ts.isStringLiteral(prop.initializer)) return { present: true, value: prop.initializer.text }
      return { present: true, value: prop.initializer.getText(sf) }
    }
    return { present: false, value: null }
  }

  function visit(node: ts.Node): void {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression)) {
      const recv = node.expression.expression.getText(sf)
      const method = node.expression.name.text
      if ((recv === 'slots' || recv.endsWith('.slots')) && method === 'inject') {
        const arg0 = node.arguments[0]
        if (arg0 && ts.isStringLiteral(arg0) && !slotMap.has(arg0.text)) {
          violations.push(`${fileLabel}: slots.inject('${arg0.text}') is absent from vendor/dsh SlotMap`)
        }
      }
      if ((recv === 'slots' || recv.endsWith('.slots')) && method === 'register') {
        const arg0 = node.arguments[0]
        if (arg0 && ts.isObjectLiteralExpression(arg0)) {
          const nameProp = propStringOrExpr(arg0, 'name')
          const keyProp = propStringOrExpr(arg0, 'key')
          const idProp = propStringOrExpr(arg0, 'id')
          if (!nameProp.present || typeof nameProp.value !== 'string') {
            violations.push(`${fileLabel}: slots.register(...) missing literal slot name`)
          } else {
            const spec = slotMap.get(nameProp.value)
            if (!spec) {
              violations.push(`${fileLabel}: slots.register({ name: '${nameProp.value}' }) is absent from vendor/dsh SlotMap`)
            } else {
              registered.push({ name: nameProp.value, kind: spec.kind, scope: spec.scope })
              if (spec.kind === 'keyed' && !keyProp.present) {
                violations.push(`${fileLabel}: keyed slot '${nameProp.value}' registered without required key property`)
              }
              if (spec.kind === 'list' && !idProp.present) {
                violations.push(`${fileLabel}: list slot '${nameProp.value}' registered without stable id property`)
              }
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return { violations, registered }
}

/** Discover child slots declared via `slots.registerFactory({ children: { ... } })` inside BizSim client source. */
function collectPluginFactoryChildSlots(clientDir: string): Map<string, SlotMapEntry> {
  const out = new Map<string, SlotMapEntry>()
  const constants = new Map<string, string>()
  for (const file of walkClientCode(clientDir)) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, scriptKindFor(file))
    const scanConsts = (node: ts.Node): void => {
      if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isStringLiteral(node.initializer)) {
        constants.set(node.name.text, node.initializer.text)
      }
      ts.forEachChild(node, scanConsts)
    }
    scanConsts(sf)
  }
  const keyText = (name: ts.PropertyName): string | null => {
    if (ts.isStringLiteral(name) || ts.isIdentifier(name)) return name.text
    if (ts.isComputedPropertyName(name)) {
      if (ts.isStringLiteral(name.expression)) return name.expression.text
      if (ts.isIdentifier(name.expression)) return constants.get(name.expression.text) ?? null
    }
    return null
  }
  for (const file of walkClientCode(clientDir)) {
    const rel = path.relative(ROOT, file).replaceAll('\\', '/')
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, scriptKindFor(file))
    const visit = (node: ts.Node): void => {
      if (
        ts.isCallExpression(node)
        && ts.isPropertyAccessExpression(node.expression)
        && node.expression.name.text === 'registerFactory'
      ) {
        const arg0 = node.arguments[0]
        if (arg0 && ts.isObjectLiteralExpression(arg0)) {
          for (const prop of arg0.properties) {
            if (!ts.isPropertyAssignment(prop)) continue
            const pKey = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : null
            if (pKey !== 'children' || !ts.isObjectLiteralExpression(prop.initializer)) continue
            for (const child of prop.initializer.properties) {
              if (!ts.isPropertyAssignment(child)) continue
              const childName = keyText(child.name)
              if (!childName) continue
              const bodyText = child.initializer.getText(sf)
              const kind = bodyText.match(/\bkind\s*:\s*['"]([^'"]+)['"]/)?.[1] ?? null
              const scope = bodyText.match(/\bscope\s*:\s*['"]([^'"]+)['"]/)?.[1] ?? null
              out.set(childName, { kind, scope, file: rel })
            }
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }
  return out
}

test('recursive vendor/dsh SlotMap walk validates every client slot registration and catches unknown or mis-keyed slots', () => {
  const slotMap = collectDshSlotMap()
  assert.ok(slotMap.size >= 100, `expected >= 100 merged SlotMap entries in compiled vendor/dsh types, got ${slotMap.size}`)
  const factoryChildren = collectPluginFactoryChildSlots(CLIENT_SRC_DIR)
  assert.ok(factoryChildren.has('bizsim.studio.lab'), 'expected root SlotFactory to declare keyed child slot bizsim.studio.lab')
  const mergedSlotMap = new Map<string, SlotMapEntry>([...slotMap, ...factoryChildren])

  const allViolations: string[] = []
  const seenSlots = new Set<string>()
  for (const file of walkClientCode(CLIENT_SRC_DIR)) {
    const rel = path.relative(ROOT, file).replaceAll('\\', '/')
    const res = findClientSlotViolations(rel, fs.readFileSync(file, 'utf8'), mergedSlotMap)
    allViolations.push(...res.violations)
    for (const item of res.registered) seenSlots.add(item.name)
  }
  assert.deepEqual(allViolations, [], `DSH SlotMap violations:\n${allViolations.join('\n')}`)
  assert.ok(seenSlots.size >= 16, `expected >= 16 distinct registered client slots across src/client/, got ${seenSlots.size}`)

  const negUnknown = findClientSlotViolations('synthetic/bad-slot.mjs', `
    export function apply(ctx) {
      ctx.slots.inject('conversation.hero.nonexistent', () => () => {});
      ctx.slots.register({ name: 'conversation.hero.nonexistent', id: 'x' }, () => null);
    }
  `, slotMap)
  assert.equal(negUnknown.violations.length, 2, `expected 2 unknown-slot violations, got ${JSON.stringify(negUnknown.violations)}`)

  const negUnkeyed = findClientSlotViolations('synthetic/unkeyed-slot.mjs', `
    export function apply(ctx) {
      ctx.slots.register({ name: 'tool.call.toolview' }, () => null);
    }
  `, slotMap)
  assert.equal(negUnkeyed.violations.length, 1, `expected unkeyed keyed-slot error, got ${JSON.stringify(negUnkeyed.violations)}`)
  assert.match(negUnkeyed.violations[0] ?? '', /without required key/)
})

/**
 * Zero-allowlist client service discovery from read-only `vendor/dsh`:
 * 1) `vendor/dsh/packages/<...>/src/client/` (all `.ts`/`.tsx` files, excluding tests):
 *    - `<expr>.provide('<name>', ...)` (ctx.provide, ctx.reflect.provide, rootCtx.reflect.provide)
 *    - `super(ctx, '<name>', ...)` (Cordis Service subclasses)
 *    - `declare module '@deepseek-ai/cordis' { interface Context { ... } }`
 * 2) `vendor/dsh/packages/<...>/lib/typert.remote-client.d.ts`:
 *    - keys of `interface TypertRemoteNamespaceMap` registered as `remote.<ns>`
 */
let cachedDshClientServices: Set<string> | null = null
function collectDshClientServices(): Set<string> {
  if (cachedDshClientServices) return cachedDshClientServices
  const services = new Set<string>()
  const walkFiles = (dir: string, pred: (full: string) => boolean, out: string[] = []): string[] => {
    if (!fs.existsSync(dir)) return out
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name === 'node_modules' || entry.name.startsWith('.') || entry.name === 'tests' || entry.name === '__tests__') continue
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) walkFiles(full, pred, out)
      else if (pred(full)) out.push(full)
    }
    return out
  }

  const clientFiles = walkFiles(
    path.join(ROOT, 'vendor/dsh/packages'),
    (full) => {
      const norm = full.replaceAll('\\', '/')
      return /\.(ts|tsx)$/.test(norm) && !norm.endsWith('.d.ts') && norm.includes('/src/client/')
    },
  ).sort()
  for (const file of clientFiles) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true, scriptKindFor(file))
    const visit = (node: ts.Node): void => {
      if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'provide') {
        const arg0 = node.arguments[0]
        if (arg0 && ts.isStringLiteral(arg0)) services.add(arg0.text)
      }
      if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.SuperKeyword && node.arguments.length >= 2) {
        const arg1 = node.arguments[1]
        if (arg1 && ts.isStringLiteral(arg1)) services.add(arg1.text)
      }
      if (
        ts.isModuleDeclaration(node)
        && ts.isStringLiteral(node.name)
        && node.name.text === '@deepseek-ai/cordis'
        && node.body
        && ts.isModuleBlock(node.body)
      ) {
        for (const stmt of node.body.statements) {
          if (ts.isInterfaceDeclaration(stmt) && stmt.name.text === 'Context') {
            for (const member of stmt.members) {
              const name = member.name
              if (name && (ts.isIdentifier(name) || ts.isStringLiteral(name))) services.add(name.text)
            }
          }
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }

  const remoteDts = walkFiles(
    path.join(ROOT, 'vendor/dsh/packages'),
    full => full.replaceAll('\\', '/').endsWith('/lib/typert.remote-client.d.ts'),
  ).sort()
  for (const file of remoteDts) {
    const sf = ts.createSourceFile(file, fs.readFileSync(file, 'utf8'), ts.ScriptTarget.Latest, true)
    const visit = (node: ts.Node): void => {
      if (ts.isInterfaceDeclaration(node) && node.name.text === 'TypertRemoteNamespaceMap') {
        for (const member of node.members) {
          const name = member.name
          if (name && (ts.isStringLiteral(name) || ts.isIdentifier(name))) services.add(`remote.${name.text}`)
        }
      }
      ts.forEachChild(node, visit)
    }
    visit(sf)
  }

  cachedDshClientServices = services
  return services
}

function findClientServiceLookupViolations(
  fileLabel: string,
  sourceText: string,
  validServices: ReadonlySet<string>,
): { violations: string[]; lookups: string[] } {
  const sf = ts.createSourceFile(fileLabel, sourceText, ts.ScriptTarget.Latest, true, scriptKindFor(fileLabel))
  const violations: string[] = []
  const lookups: string[] = []
  const ctxNames = new Set(['ctx', 'scope', 'pluginCtx'])

  const visit = (node: ts.Node): void => {
    if (
      ts.isCallExpression(node)
      && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === 'get'
      && ts.isIdentifier(node.expression.expression)
      && ctxNames.has(node.expression.expression.text)
    ) {
      const arg0 = node.arguments[0]
      if (arg0 && ts.isStringLiteral(arg0)) {
        lookups.push(arg0.text)
        if (!validServices.has(arg0.text)) {
          violations.push(`${fileLabel}: ${node.expression.expression.text}.get('${arg0.text}') is absent from vendor/dsh client services`)
        }
      }
    }
    if (
      ts.isCallExpression(node)
      && ts.isPropertyAccessExpression(node.expression)
      && node.expression.name.text === 'inject'
      && ts.isIdentifier(node.expression.expression)
      && ctxNames.has(node.expression.expression.text)
    ) {
      const arg0 = node.arguments[0]
      if (arg0 && ts.isArrayLiteralExpression(arg0)) {
        for (const el of arg0.elements) {
          if (ts.isStringLiteral(el)) {
            lookups.push(`ctx.inject:${el.text}`)
            if (!validServices.has(el.text)) {
              violations.push(
                `${fileLabel}: ${node.expression.expression.text}.inject(['${el.text}']) is absent from vendor/dsh client services`,
              )
            }
          }
        }
      }
    }
    if (
      ts.isVariableDeclaration(node)
      && ts.isIdentifier(node.name)
      && node.name.text === 'inject'
      && node.initializer
    ) {
      const init = ts.isAsExpression(node.initializer) ? node.initializer.expression : node.initializer
      if (ts.isArrayLiteralExpression(init)) {
        for (const el of init.elements) {
          if (ts.isStringLiteral(el)) {
            lookups.push(`inject:${el.text}`)
            if (!validServices.has(el.text)) {
              violations.push(`${fileLabel}: export const inject names '${el.text}', which is absent from vendor/dsh client services`)
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return { violations, lookups }
}

function findTestFakeServiceViolations(
  fileLabel: string,
  sourceText: string,
  validServices: ReadonlySet<string>,
): string[] {
  const sf = ts.createSourceFile(fileLabel, sourceText, ts.ScriptTarget.Latest, true, scriptKindFor(fileLabel))
  const violations: string[] = []

  const checkGetHandlerBody = (fnNode: ts.FunctionLikeDeclaration): void => {
    const param = fnNode.parameters[0]
    if (!param || !ts.isIdentifier(param.name)) return
    const paramName = param.name.text
    const body = fnNode.body
    if (!body) return
    const scan = (node: ts.Node): void => {
      if (
        ts.isBinaryExpression(node)
        && (
          node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken
          || node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken
        )
      ) {
        const leftId = ts.isIdentifier(node.left) && node.left.text === paramName
        const rightId = ts.isIdentifier(node.right) && node.right.text === paramName
        const lit = leftId && ts.isStringLiteral(node.right)
          ? node.right.text
          : rightId && ts.isStringLiteral(node.left)
            ? node.left.text
            : null
        if (lit !== null && !validServices.has(lit)) {
          violations.push(`${fileLabel}: fake ctx get() matches nonexistent vendor/dsh service '${lit}'`)
        }
      }
      if (ts.isCaseClause(node) && ts.isStringLiteral(node.expression) && !validServices.has(node.expression.text)) {
        violations.push(`${fileLabel}: fake ctx get() case matches nonexistent vendor/dsh service '${node.expression.text}'`)
      }
      if (
        ts.isElementAccessExpression(node)
        && ts.isObjectLiteralExpression(node.expression)
        && ts.isIdentifier(node.argumentExpression)
        && node.argumentExpression.text === paramName
      ) {
        for (const prop of node.expression.properties) {
          if (ts.isPropertyAssignment(prop) && (ts.isStringLiteral(prop.name) || ts.isIdentifier(prop.name))) {
            if (!validServices.has(prop.name.text)) {
              violations.push(`${fileLabel}: fake ctx get() map exposes nonexistent vendor/dsh service '${prop.name.text}'`)
            }
          }
        }
      }
      ts.forEachChild(node, scan)
    }
    scan(body)
  }

  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === 'provide') {
      const arg0 = node.arguments[0]
      if (arg0 && ts.isStringLiteral(arg0) && !validServices.has(arg0.text)) {
        violations.push(`${fileLabel}: fake .provide('${arg0.text}', ...) registers nonexistent vendor/dsh service`)
      }
    }
    if (
      ts.isCallExpression(node)
      && ts.isIdentifier(node.expression)
      && (node.expression.text === 'makeMinimalPluginCtx' || node.expression.text === 'makePluginCtx')
    ) {
      const arg0 = node.arguments[0]
      if (arg0 && ts.isObjectLiteralExpression(arg0)) {
        for (const prop of arg0.properties) {
          if (ts.isPropertyAssignment(prop) && ts.isIdentifier(prop.name) && prop.name.text === 'get') {
            if (ts.isArrowFunction(prop.initializer) || ts.isFunctionExpression(prop.initializer)) {
              checkGetHandlerBody(prop.initializer)
            }
          } else if (ts.isMethodDeclaration(prop) && ts.isIdentifier(prop.name) && prop.name.text === 'get') {
            checkGetHandlerBody(prop)
          }
        }
      }
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return violations
}

test('real vendor/dsh client services validate src/client ctx.get/inject and whole-client fake service handlers', () => {
  const validServices = collectDshClientServices()
  for (const required of [
    'workspaces',
    'userQuestionPanels',
    'layout',
    'sessions',
    'uiWorkspace',
    'conversation',
    'remote.agentPresets',
    'sidebarRight',
    'slots',
    'locale',
    'remote',
  ]) {
    assert.equal(validServices.has(required), true, `expected vendor/dsh discovery to include '${required}'`)
  }
  assert.equal(validServices.has('inputActions'), false, 'inputActions is a slot prop, not a Cordis ctx service')
  assert.equal(validServices.has('sessionController'), false, 'host-only sessionController must not leak into client services')
  assert.equal(validServices.has('typertGateway'), false, 'host-only typertGateway must not leak into client services')

  const clientViolations: string[] = []
  const seenLookups = new Set<string>()
  for (const file of walkClientCode(CLIENT_SRC_DIR)) {
    const rel = path.relative(ROOT, file).replaceAll('\\', '/')
    const res = findClientServiceLookupViolations(rel, fs.readFileSync(file, 'utf8'), validServices)
    clientViolations.push(...res.violations)
    for (const item of res.lookups) seenLookups.add(item)
  }
  assert.deepEqual(clientViolations, [], `client service lookup violations:\n${clientViolations.join('\n')}`)
  assert.ok(seenLookups.size >= 8, `expected >= 8 real client service lookups, got ${seenLookups.size}`)

  const contractsDir = path.join(ROOT, 'tests/contracts')
  const wholeClientFiles = fs.readdirSync(contractsDir)
    .filter(name => /^dsh-whole-client-.*\.vitest\.ts$/.test(name))
    .sort()
    .map(name => path.join(contractsDir, name))
  wholeClientFiles.push(path.join(contractsDir, 'dsh-slot-runtime.vitest.ts'))
  wholeClientFiles.push(path.join(ROOT, 'tests/helpers/whole-client-harness.ts'))
  wholeClientFiles.push(path.join(ROOT, 'tests/contracts/cockpit-client-interactions.spec.ts'))
  assert.ok(wholeClientFiles.length >= 5, 'expected whole-client + slot-runtime suites + harness to be scanned')

  const fakeViolations: string[] = []
  for (const file of wholeClientFiles) {
    const rel = path.relative(ROOT, file).replaceAll('\\', '/')
    fakeViolations.push(...findTestFakeServiceViolations(rel, fs.readFileSync(file, 'utf8'), validServices))
  }
  assert.deepEqual(fakeViolations, [], `fake test service violations:\n${fakeViolations.join('\n')}`)
})

test('negative controls: client service verifier catches ctx.get(inputActions), fake provide, and fake get handlers', () => {
  const validServices = collectDshClientServices()
  const badLookup = findClientServiceLookupViolations('synthetic/viewer-lock.ts', `
    export const inject = ['slots', 'inputActions'] as const;
    export function read(ctx) {
      ctx.inject(['sessionController'], () => {});
      return ctx.get('inputActions');
    }
  `, validServices)
  assert.equal(
    badLookup.violations.length,
    3,
    `expected 3 violations (inject const + ctx.inject + ctx.get), got ${JSON.stringify(badLookup.violations)}`,
  )
  assert.match(badLookup.violations.join('\n'), /inputActions/)
  assert.match(badLookup.violations.join('\n'), /sessionController/)

  const badFake = findTestFakeServiceViolations('synthetic/whole-client.vitest.ts', `
    ctx.provide('inputActions', {});
    ctx.reflect.provide('inputActions', {});
    const fakeCtx = makeMinimalPluginCtx({
      get: (n) => (n === 'inputActions' ? {} : undefined),
    });
  `, validServices)
  assert.equal(badFake.length, 3, `expected 3 fake-service violations, got ${JSON.stringify(badFake)}`)
  assert.match(badFake.join('\n'), /inputActions/)
})
