import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { test } from 'vitest'
import { fileURLToPath } from 'node:url'
import ts from 'typescript'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

const HOST_CONTRACT_OPTIONS: ts.CompilerOptions = {
  target: ts.ScriptTarget.ES2024,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  noEmit: true,
  strict: true,
  skipLibCheck: true,
  allowImportingTsExtensions: true,
  rewriteRelativeImportExtensions: false,
  typeRoots: [path.join(ROOT, 'node_modules/@types')],
  types: ['node'],
}

let cachedHostProgram: ts.Program | null = null
let cachedBaseHost: ts.CompilerHost | null = null
const cachedHostSourceFiles = new Map<string, ts.SourceFile>()

interface HostDiagnostic {
  code: number
  file: string
  message: string
}

function compileVirtualHostProbe(
  probeName: string,
  probeSource: string,
  { onlyVirtual = false }: { onlyVirtual?: boolean } = {},
): HostDiagnostic[] {
  const virtualPath = path.join(ROOT, 'tests/contracts', probeName).replaceAll('\\', '/')
  if (!cachedBaseHost) cachedBaseHost = ts.createCompilerHost(HOST_CONTRACT_OPTIONS, true)
  const baseHost = cachedBaseHost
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
      const cached = cachedHostSourceFiles.get(normalized)
      if (cached) return cached
      const sf = baseHost.getSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile)
      if (sf) cachedHostSourceFiles.set(normalized, sf)
      return sf
    },
  }
  const program = ts.createProgram([virtualPath], HOST_CONTRACT_OPTIONS, host, cachedHostProgram ?? undefined)
  cachedHostProgram = program
  const targetSf = onlyVirtual ? program.getSourceFile(virtualPath) : undefined
  return ts.getPreEmitDiagnostics(program, targetSf).map(d => ({
    code: d.code,
    file: d.file?.fileName.replaceAll('\\', '/') ?? '',
    message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  }))
}

test('live host .ts modules compile cleanly against real vendor/dsh .d.ts contracts (PreToolDecision, WebServer, WebRoute, WorkingDirectoryService, WorkspaceController, InspectorService)', () => {
  const okDiags = compileVirtualHostProbe('__host-probe-ok.ts', `
    import type { Context as CordisContext } from '@deepseek-ai/cordis';
    import type { Session, SessionStore } from '../../vendor/dsh/packages/core/session/lib/types/index.d.ts';
    import type { Agent, AgentRegistry } from '../../vendor/dsh/packages/core/agent/lib/types/index.d.ts';
    import type {
      PreToolDecision,
      ToolErrorInfo,
      ToolExecution,
      ToolExecutionResult,
      ToolFailure,
    } from '../../vendor/dsh/packages/core/tools/lib/types/contracts.d.ts';
    import type { ToolsService } from '../../vendor/dsh/packages/core/tools/lib/types/index.d.ts';
    import type {} from '../../vendor/dsh/packages/core/tools/lib/types/events.d.ts';
    import type { AskUserQuestionAnswer } from '../../vendor/dsh/packages/interaction/user-questions/lib/types/types.d.ts';
    import type { WebRoute, WebServer } from '../../vendor/dsh/packages/host/webserver/lib/types/index.d.ts';
    import type { WorkingDirectoryService } from '../../vendor/dsh/packages/session/working-directory/lib/types/index.d.ts';
    import type { WorkspaceController, WorkspaceValue } from '../../vendor/dsh/packages/api/workspace-controller/lib/types/index.d.ts';
    import type { InspectorService } from '../../vendor/dsh/packages/experimental/inspector/lib/types/shared/service.d.ts';
    import type { InspectorJsonValue } from '../../vendor/dsh/packages/experimental/inspector/lib/types/shared/json.d.ts';
    import { Config, apply, name, type HostContext } from '../../packages/bizsim-pack/src/index.ts';
    import { readHeadlessAnswerBatch } from '../../packages/bizsim-pack/src/hitl/answers.ts';
    import {
      answersWriteDecision,
      askTimeoutDecision,
      shellEgressDecision,
      webEgressDecision,
      type PolicyDenyDecision,
    } from '../../packages/bizsim-pack/src/hitl/egress.ts';
    import { registerCockpitRoutes, type CockpitWebServerLike } from '../../packages/bizsim-pack/src/cockpit/routes.ts';

    type EgressReturn = NonNullable<
      | ReturnType<typeof askTimeoutDecision>
      | ReturnType<typeof answersWriteDecision>
      | ReturnType<typeof shellEgressDecision>
      | ReturnType<typeof webEgressDecision>
    >;

    export type AssertCordisContextAssignable<T extends HostContext = CordisContext> = T;
    export type AssertAnswerBatchAssignable<T extends AskUserQuestionAnswer = NonNullable<ReturnType<typeof readHeadlessAnswerBatch>>> = T;
    export type AssertPolicyDenyAssignable<T extends PreToolDecision = PolicyDenyDecision> = T;
    export type AssertEgressReturnAssignable<T extends PreToolDecision = EgressReturn> = T;
    export type AssertWebServerAssignable<T extends CockpitWebServerLike = WebServer> = T;

    export function verifyHostContracts(
      session: Session,
      sessionStore: SessionStore,
      agent: Agent,
      agentRegistry: AgentRegistry,
      inspector: InspectorService,
      workingDirectory: WorkingDirectoryService,
      workspaceController: WorkspaceController,
      webServer: WebServer,
      cordisCtx: CordisContext,
      hostCtx: HostContext,
      toolsService: ToolsService,
      execution: ToolExecution,
      result: ToolExecutionResult,
      failure: ToolFailure,
      errorInfo: ToolErrorInfo,
      workspaceValue: WorkspaceValue,
      jsonValue: InspectorJsonValue,
    ) {
      const deny: PolicyDenyDecision | null =
        askTimeoutDecision('ask_user_question', { timeout: -1 })
        ?? answersWriteDecision('/run', 'write', {})
        ?? shellEgressDecision('/run', 'bash', {})
        ?? webEgressDecision('/run', 'web_fetch', {});
      const batch = readHeadlessAnswerBatch('/run', []);
      const answerPin: AssertAnswerBatchAssignable | null = batch;
      const decision: PreToolDecision = deny ?? { kind: 'allow' };
      const pinPolicy: AssertPolicyDenyAssignable = deny ?? {
        kind: 'deny',
        reason: 'tool execution denied',
        info: { name: 'BizSimPolicyError', code: 'BIZSIM_WEB_LOCALHOST_DENIED' },
      };
      const pinReturn: AssertEgressReturnAssignable = pinPolicy;
      const ctxAsHost: AssertCordisContextAssignable = cordisCtx;
      const serverAsLike: AssertWebServerAssignable = webServer;
      const disposeRoutes: () => void = registerCockpitRoutes({ webServer: serverAsLike }, {});
      const route: WebRoute = {
        kind: 'exact',
        path: '/bizsim/projection',
        handler: (_req, res) => { res.end('{}'); },
      };
      const cwd: string = workingDirectory.get(session);
      const createWorkspace = workspaceController.create({ path: cwd });
      inspector.publish('bizsim:egress', {
        kind: 'egress.deny',
        code: pinPolicy.info.code,
      });
      apply(ctxAsHost);
      apply(hostCtx);
      return {
        name,
        Config,
        agent,
        sessionStore,
        agentRegistry,
        answerPin,
        decision,
        pinPolicy,
        pinReturn,
        disposeRoutes,
        route,
        cwd,
        createWorkspace,
        toolsService,
        execution,
        result,
        failure,
        errorInfo,
        workspaceValue,
        jsonValue,
      };
    }
  `)
  assert.deepEqual(okDiags, [], `valid DSH host contract probe must have 0 diagnostics:\n${JSON.stringify(okDiags, null, 2)}`)

  const badDenyCode = compileVirtualHostProbe('__host-probe-bad-deny-code.ts', `
    import type { PreToolDecision } from '../../vendor/dsh/packages/core/tools/lib/types/contracts.d.ts';
    export const invalidCode: PreToolDecision = {
      kind: 'deny',
      reason: 'denied',
      info: { name: 'BizSimPolicyError', code: 123 },
    };
  `, { onlyVirtual: true })
  assert.ok(
    badDenyCode.some(d => /number.*string|Type 'number' is not assignable/i.test(d.message)),
    `expected TS diagnostic on numeric ToolErrorInfo.code, got ${JSON.stringify(badDenyCode)}`,
  )

  const badDenyMissingReason = compileVirtualHostProbe('__host-probe-bad-deny-reason.ts', `
    import type { PreToolDecision } from '../../vendor/dsh/packages/core/tools/lib/types/contracts.d.ts';
    export const missingReason: PreToolDecision = {
      kind: 'deny',
    };
  `, { onlyVirtual: true })
  assert.ok(
    badDenyMissingReason.some(d => /reason/i.test(d.message)),
    `expected TS diagnostic on missing deny reason, got ${JSON.stringify(badDenyMissingReason)}`,
  )

  const badInspector = compileVirtualHostProbe('__host-probe-bad-inspector.ts', `
    import type { InspectorService } from '../../vendor/dsh/packages/experimental/inspector/lib/types/shared/service.d.ts';
    export function badPublish(inspector: InspectorService) {
      inspector.publish(123, { ok: true });
    }
  `, { onlyVirtual: true })
  assert.ok(
    badInspector.some(d => /number|string/i.test(d.message)),
    `expected TS diagnostic on non-string InspectorService.publish topic, got ${JSON.stringify(badInspector)}`,
  )

  const badRouteKind = compileVirtualHostProbe('__host-probe-bad-route.ts', `
    import type { WebRoute } from '../../vendor/dsh/packages/host/webserver/lib/types/index.d.ts';
    export const badRoute: WebRoute = {
      kind: 'wildcard',
      path: '/bizsim/projection',
      handler: () => {},
    };
  `, { onlyVirtual: true })
  assert.ok(
    badRouteKind.some(d => /wildcard|WebRouteKind|kind/i.test(d.message)),
    `expected TS diagnostic on invalid WebRoute.kind, got ${JSON.stringify(badRouteKind)}`,
  )
}, 180_000)

test('host plugin entry and host modules remain pure TypeScript, import zero vendor/dsh internals, and never require optional inspector in inject', () => {
  const hostDir = path.join(ROOT, 'packages/bizsim-pack/src/host')
  const hostFiles = [
    path.join(ROOT, 'packages/bizsim-pack/src/index.ts'),
    ...fs.readdirSync(hostDir)
      .filter(name => /\.(?:mjs|ts)$/.test(name))
      .sort()
      .map(name => path.join(hostDir, name)),
  ]

  for (const file of hostFiles) {
    assert.equal(file.endsWith('.mjs'), false, `${path.relative(ROOT, file)} must not remain .mjs`)
    const src = fs.readFileSync(file, 'utf8')
    const kind = file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind)
    for (const stmt of sf.statements) {
      if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
        const spec = stmt.moduleSpecifier.text
        assert.equal(spec.includes('vendor/dsh'), false, `${path.relative(ROOT, file)} must never import vendor/dsh: ${spec}`)
        if (stmt.importClause?.phaseModifier !== ts.SyntaxKind.TypeKeyword) {
          assert.equal(spec.startsWith('@deepseek-ai/'), false, `${path.relative(ROOT, file)} must stay decoupled from direct @deepseek-ai runtime imports: ${spec}`)
        }
      }
      if (file.endsWith('src/index.ts') && ts.isVariableStatement(stmt)) {
        const isExported = Boolean(stmt.modifiers?.some((m: ts.ModifierLike) => m.kind === ts.SyntaxKind.ExportKeyword))
        if (!isExported) continue
        for (const decl of stmt.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.name.text === 'inject') {
            const text = decl.initializer?.getText(sf) ?? ''
            assert.equal(text.includes('inspector'), false, 'optional inspector service must never appear in top-level export const inject')
          }
        }
      }
    }
  }
})
