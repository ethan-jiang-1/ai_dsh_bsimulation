import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const require = createRequire(path.join(ROOT, 'package.json'));
const ts = require('typescript');

let cachedHostConfig = null;
let cachedHostProgram = null;

function compileVirtualHostProbe(probeName, probeSource) {
  if (!cachedHostConfig) {
    const cfgPath = path.join(ROOT, 'checks/types/tsconfig.host-bridge.json');
    const read = ts.readConfigFile(cfgPath, ts.sys.readFile);
    assert.equal(read.error, undefined, 'tsconfig.host-bridge.json must load cleanly');
    cachedHostConfig = ts.parseJsonConfigFileContent(read.config, ts.sys, path.dirname(cfgPath));
  }
  const parsed = cachedHostConfig;
  const virtualPath = path.join(ROOT, 'checks/types', probeName).replaceAll('\\', '/');
  const baseHost = ts.createCompilerHost(parsed.options, true);
  const host = {
    ...baseHost,
    fileExists: (fileName) => fileName.replaceAll('\\', '/') === virtualPath || baseHost.fileExists(fileName),
    readFile: (fileName) => (fileName.replaceAll('\\', '/') === virtualPath ? probeSource : baseHost.readFile(fileName)),
    getSourceFile: (fileName, languageVersion, onError, shouldCreateNewSourceFile) => {
      if (fileName.replaceAll('\\', '/') === virtualPath) {
        return ts.createSourceFile(fileName, probeSource, languageVersion, true, ts.ScriptKind.TS);
      }
      return baseHost.getSourceFile(fileName, languageVersion, onError, shouldCreateNewSourceFile);
    },
  };
  const program = ts.createProgram([...parsed.fileNames, virtualPath], parsed.options, host, cachedHostProgram ?? undefined);
  cachedHostProgram = program;
  return ts.getPreEmitDiagnostics(program).map((d) => ({
    code: d.code,
    file: d.file?.fileName?.replaceAll('\\', '/') ?? '',
    message: ts.flattenDiagnosticMessageText(d.messageText, '\n'),
  }));
}

test('real vendor/dsh host TS bridge compiles cleanly and pins PreToolDecision, WebRoute, WorkingDirectoryService, WorkspaceController, and InspectorService', () => {
  const okDiags = compileVirtualHostProbe('__host-probe-ok.ts', `
    import type {
      AssertPolicyDenyAssignable,
      BizSimDshHostBridge,
      BizSimPolicyDenyDecision,
      InspectorService,
      PreToolDecision,
      WebRoute,
    } from './dsh-host-bridge.d.ts';

    export function verifyHostContracts(
      b: BizSimDshHostBridge,
      session: BizSimDshHostBridge['session'],
      inspector: InspectorService,
    ) {
      const deny: BizSimPolicyDenyDecision = {
        kind: 'deny',
        reason: 'tool execution denied',
        info: { name: 'BizSimPolicyError', code: 'BIZSIM_WEB_LOCALHOST_DENIED' },
      };
      const decision: PreToolDecision = deny;
      const pin: AssertPolicyDenyAssignable = deny;
      const route: WebRoute = {
        kind: 'exact',
        path: '/bizsim/projection',
        handler: (_req, res) => { res.end('{}'); },
      };
      const cwd: string = b.workingDirectory.get(session);
      const createWorkspace = b.workspaceController.create({ path: cwd });
      inspector.publish('bizsim:egress', {
        kind: 'egress.deny',
        code: deny.info.code,
      });
      return { decision, pin, route, cwd, createWorkspace };
    }
  `);
  assert.deepEqual(okDiags, [], `valid DSH host TS bridge probe must have 0 diagnostics:\n${JSON.stringify(okDiags, null, 2)}`);

  const badDenyCode = compileVirtualHostProbe('__host-probe-bad-deny-code.ts', `
    import type { PreToolDecision } from './dsh-host-bridge.d.ts';
    export const invalidCode: PreToolDecision = {
      kind: 'deny',
      reason: 'denied',
      info: { name: 'BizSimPolicyError', code: 123 },
    };
  `);
  assert.ok(
    badDenyCode.some((d) => /number.*string|Type 'number' is not assignable/i.test(d.message)),
    `expected TS diagnostic on numeric ToolErrorInfo.code, got ${JSON.stringify(badDenyCode)}`,
  );

  const badDenyMissingReason = compileVirtualHostProbe('__host-probe-bad-deny-reason.ts', `
    import type { PreToolDecision } from './dsh-host-bridge.d.ts';
    export const missingReason: PreToolDecision = {
      kind: 'deny',
    };
  `);
  assert.ok(
    badDenyMissingReason.some((d) => /reason/i.test(d.message)),
    `expected TS diagnostic on missing deny reason, got ${JSON.stringify(badDenyMissingReason)}`,
  );

  const badInspector = compileVirtualHostProbe('__host-probe-bad-inspector.ts', `
    import type { InspectorService } from './dsh-host-bridge.d.ts';
    export function badPublish(inspector: InspectorService) {
      inspector.publish(123, { ok: true });
    }
  `);
  assert.ok(
    badInspector.some((d) => /number|string/i.test(d.message)),
    `expected TS diagnostic on non-string InspectorService.publish topic, got ${JSON.stringify(badInspector)}`,
  );

  const badRouteKind = compileVirtualHostProbe('__host-probe-bad-route.ts', `
    import type { WebRoute } from './dsh-host-bridge.d.ts';
    export const badRoute: WebRoute = {
      kind: 'wildcard',
      path: '/bizsim/projection',
      handler: () => {},
    };
  `);
  assert.ok(
    badRouteKind.some((d) => /wildcard|WebRouteKind|kind/i.test(d.message)),
    `expected TS diagnostic on invalid WebRoute.kind, got ${JSON.stringify(badRouteKind)}`,
  );
});

test('host plugin entry and host modules import zero vendor/dsh internals and never require optional inspector in inject', () => {
  const hostDir = path.join(ROOT, 'packages/bizsim-pack/src/host');
  const hostFiles = [
    path.join(ROOT, 'packages/bizsim-pack/src/index.ts'),
    ...fs.readdirSync(hostDir)
      .filter((name) => /\.(?:mjs|ts)$/.test(name))
      .sort()
      .map((name) => path.join(hostDir, name)),
  ];

  for (const file of hostFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const kind = file.endsWith('.ts') ? ts.ScriptKind.TS : ts.ScriptKind.JS;
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, kind);
    for (const stmt of sf.statements) {
      if (ts.isImportDeclaration(stmt) && ts.isStringLiteral(stmt.moduleSpecifier)) {
        const spec = stmt.moduleSpecifier.text;
        assert.equal(spec.includes('vendor/dsh'), false, `${path.relative(ROOT, file)} must never import vendor/dsh: ${spec}`);
        if (!stmt.importClause?.isTypeOnly) {
          assert.equal(spec.startsWith('@deepseek-ai/'), false, `${path.relative(ROOT, file)} must stay decoupled from direct @deepseek-ai runtime imports: ${spec}`);
        }
      }
      if (file.endsWith('src/index.ts') && ts.isVariableStatement(stmt)) {
        const isExported = Boolean(stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword));
        if (!isExported) continue;
        for (const decl of stmt.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.name.text === 'inject') {
            const text = decl.initializer?.getText(sf) ?? '';
            assert.equal(text.includes('inspector'), false, 'optional inspector service must never appear in top-level export const inject');
          }
        }
      }
    }
  }
});
