/**
 * Repository domain invariant linter (CHARTER.md §12, docs/architecture/artifact-grammar.md).
 *
 * Parses shipped `.mjs`/`.js` modules and test files with TypeScript's AST and enforces:
 *   1. `no-md-structure-rederive` — structural Markdown parsing stays in document.mjs / md.mjs
 *   2. `no-raw-case-fs` — case & run-set domain modules default-deny raw `node:fs`
 *   3. `no-exists-before-write-toctou` — no `existsSync(p)` followed by direct write/remove on `p`
 *   4. `no-duplicate-exported-predicate` — no duplicate exported `is*`/`has*` predicates across modules
 *   5. `no-ambient-default-in-destructive-cli` — `destructive: true` CLI commands forbid ambient defaults
 *   6. `no-hardcoded-dev-port-in-tests` — tests never bind dev GUI ports 3132/3080 without exemption
 *
 * Exemptions require a line-level reason (`// bizsim-lint-allow <rule>: <reason>`);
 * unreasoned or unused exemptions fail the gate.
 */
import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';

const PROD_SCAN_DIRS = ['packages/bizsim-pack/src', 'packages/bizsim-pack/scripts'];
const TEST_SCAN_DIR = 'tests';

/** Only the grammar parser and its query wrapper implement Markdown lexing. */
export const CHANNEL_FILES = new Set([
  'packages/bizsim-pack/src/lib/document.mjs',
  'packages/bizsim-pack/src/lib/md.mjs',
]);

/** Low-level case I/O & boundary kernels that implement contained FS primitives. */
export const CASE_IO_KERNEL_FILES = new Set([
  'packages/bizsim-pack/src/lib/paths.mjs',
  'packages/bizsim-pack/src/lib/read.mjs',
  'packages/bizsim-pack/src/lib/write.mjs',
  'packages/bizsim-pack/src/lib/state.mjs',
  'packages/bizsim-pack/src/lib/case-tar.mjs',
  'packages/bizsim-pack/src/lib/case-ops.mjs',
  'packages/bizsim-pack/src/lib/workspace.mjs',
]);

/** Domain 2: DSH home, deployment, host credentials, and session-log access. */
export const DSH_HOME_DEPLOY_FILES = new Set([
  'packages/bizsim-pack/src/host/credentials.mjs',
  'packages/bizsim-pack/src/lib/session-log.mjs',
  'packages/bizsim-pack/src/lib/setup-record.mjs',
  'packages/bizsim-pack/scripts/bsim/cli.mjs',
  'packages/bizsim-pack/scripts/bsim/env.mjs',
  'packages/bizsim-pack/scripts/bsim/commands/setup.mjs',
  'packages/bizsim-pack/scripts/bsim/commands/doctor.mjs',
  'packages/bizsim-pack/scripts/bsim/commands/clean.mjs',
  'packages/bizsim-pack/scripts/bsim/commands/uninstall.mjs',
  'packages/bizsim-pack/scripts/bsim/commands/start.mjs',
]);

/** Domain 3: Pack self-identity and shipped manifest enumeration. */
export const PACK_META_FILES = new Set([
  'packages/bizsim-pack/src/lib/pack-id.mjs',
]);

/** Reviewed structural exceptions. Empty by contract (R-024). */
export const ALLOW = {};

/** Non-increasing ceiling on inline `bizsim-lint-allow` exemptions in shipped pack code. */
export const MAX_PACK_LINT_ALLOW = 42;

const FS_METHODS = new Set([
  'access', 'accessSync', 'appendFile', 'appendFileSync', 'chmod', 'chmodSync',
  'copyFile', 'copyFileSync', 'cp', 'cpSync', 'createReadStream', 'createWriteStream',
  'existsSync', 'link', 'linkSync', 'lstat', 'lstatSync', 'mkdir', 'mkdirSync',
  'mkdtemp', 'mkdtempSync', 'open', 'openSync', 'readdir', 'readdirSync',
  'readFile', 'readFileSync', 'readlink', 'readlinkSync', 'readSync',
  'realpath', 'realpathSync', 'rename', 'renameSync', 'rm', 'rmdir', 'rmdirSync',
  'rmSync', 'stat', 'statSync', 'symlink', 'symlinkSync', 'unlink', 'unlinkSync',
  'writeFile', 'writeFileSync', 'writeSync',
]);

const FS_WRITE_METHODS = new Set([
  'appendFile', 'appendFileSync', 'chmod', 'chmodSync', 'copyFile', 'copyFileSync',
  'cp', 'cpSync', 'createWriteStream', 'link', 'linkSync', 'mkdir', 'mkdirSync',
  'open', 'openSync', 'rename', 'renameSync', 'rm', 'rmdir', 'rmdirSync', 'rmSync',
  'symlink', 'symlinkSync', 'unlink', 'unlinkSync', 'writeFile', 'writeFileSync',
  'writeSync',
]);

const DESTRUCTIVE_COMMANDS = new Set(['clean', 'uninstall', 'archive', 'restore', 'purge']);

const RE_TABLE = /\/\^(?:\\s\*)?\\\||^\|/;
const RE_HEADING = /\/\^\(?(?: \{0,3\}|\\s\*)?#|^\s*\/\^#/;
const RE_FENCE = /\/\^(?:\\s\*)?\(?[`~]/;
const RE_KEY_LINE = /\/\^(?:\\s\*)?(?:-|\[-\*\])\??(?:\\s\*|\\s\+|\s+)(?:\([^)]+\)|[A-Za-z0-9_-]+):/;
const RE_VERDICT = /validation_verdict:\\s\*/i;

const escape = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const STEM_CASE_IO_KERNEL_FILES = new Set([...CASE_IO_KERNEL_FILES].map((rel) => rel.replace(/\.mjs$/, '')));
const STEM_DSH_HOME_DEPLOY_FILES = new Set([...DSH_HOME_DEPLOY_FILES].map((rel) => rel.replace(/\.mjs$/, '')));
const STEM_PACK_META_FILES = new Set([...PACK_META_FILES].map((rel) => rel.replace(/\.mjs$/, '')));
const STEM_CHANNEL_FILES = new Set([...CHANNEL_FILES].map((rel) => rel.replace(/\.mjs$/, '')));

function stripScriptExt(rel) {
  return String(rel).replace(/\.(?:mjs|js|ts|tsx)$/, '');
}

function isProductFile(rel) {
  return (rel.startsWith('packages/bizsim-pack/src/') || rel.startsWith('packages/bizsim-pack/scripts/'))
    && rel !== 'packages/bizsim-pack/client/client.js'
    && !rel.endsWith('.d.ts');
}

function isCaseDomainFile(rel) {
  const stem = stripScriptExt(rel);
  return isProductFile(rel)
    && !STEM_CASE_IO_KERNEL_FILES.has(stem)
    && !STEM_DSH_HOME_DEPLOY_FILES.has(stem)
    && !STEM_PACK_META_FILES.has(stem);
}

function isTestPortTarget(rel) {
  return rel.startsWith('tests/')
    && !rel.startsWith('tests/contracts/')
    && !rel.startsWith('tests/checks/release/');
}

function collectJsFiles(dir, root) {
  if (!fs.existsSync(dir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules') continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...collectJsFiles(full, root));
    else if (entry.isFile() && /\.(mjs|js|ts|tsx)$/.test(entry.name) && !entry.name.endsWith('.d.ts')) {
      out.push(path.relative(root, full).split(path.sep).join('/'));
    }
  }
  return out.sort();
}

export function scannedFiles(root) {
  const out = [];
  for (const dir of PROD_SCAN_DIRS) {
    out.push(...collectJsFiles(path.join(root, dir), root));
  }
  return out
    .filter((rel) => rel !== 'packages/bizsim-pack/client/client.js' && !STEM_CHANNEL_FILES.has(stripScriptExt(rel)))
    .sort();
}

function scannedTestFiles(root) {
  return collectJsFiles(path.join(root, TEST_SCAN_DIR), root);
}

function parseSource(source, rel) {
  const lower = String(rel).toLowerCase();
  const kind = lower.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : lower.endsWith('.ts')
      ? ts.ScriptKind.TS
      : ts.ScriptKind.JS;
  return ts.createSourceFile(rel, source, ts.ScriptTarget.ES2024, true, kind);
}

function lineOf(sourceFile, node) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

function stringValue(node) {
  if (!node) return null;
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) return node.text;
  if (ts.isTemplateExpression(node)) return node.head.text;
  return null;
}

function collectSingleLineComments(sourceFile, sourceText) {
  const seen = new Set();
  const comments = [];
  const addRanges = (ranges) => {
    if (!ranges) return;
    for (const r of ranges) {
      if (r.kind !== ts.SyntaxKind.SingleLineCommentTrivia || seen.has(r.pos)) continue;
      seen.add(r.pos);
      comments.push({ pos: r.pos, text: sourceText.slice(r.pos, r.end) });
    }
  };
  const visit = (node) => {
    addRanges(ts.getLeadingCommentRanges(sourceText, node.pos));
    addRanges(ts.getTrailingCommentRanges(sourceText, node.end));
    ts.forEachChild(node, visit);
  };
  addRanges(ts.getLeadingCommentRanges(sourceText, 0));
  visit(sourceFile);
  addRanges(ts.getTrailingCommentRanges(sourceText, sourceFile.endOfFileToken.pos));
  return comments;
}

function parseLineAllows(sourceFile, sourceText, rel) {
  const allows = [];
  const errors = [];
  const lines = String(sourceText ?? '').split('\n');
  for (const { pos, text: comment } of collectSingleLineComments(sourceFile, sourceText)) {
    const idx = comment.indexOf('bizsim-lint-allow');
    if (idx < 0) continue;
    const lineNum = sourceText.slice(0, pos).split('\n').length;
    const directive = comment.slice(idx);
    const match = directive.match(/^bizsim-lint-allow\s+([a-z0-9-]+)\s*:\s*(.+)$/);
    const reason = match ? match[2].trim() : '';
    if (!match || reason.length === 0) {
      errors.push(`${rel}:${lineNum}: malformed bizsim-lint-allow — require \`// bizsim-lint-allow <rule>: <reason>\``);
      continue;
    }
    const lineText = lines[lineNum - 1] ?? '';
    const commentStart = lineText.indexOf(comment);
    const codeBefore = commentStart >= 0 ? lineText.slice(0, commentStart).trim() : '';
    let targetLine = lineNum;
    if (codeBefore.length === 0) {
      targetLine = lineNum + 1;
      while (targetLine <= lines.length && lines[targetLine - 1].trim().startsWith('//')) {
        targetLine += 1;
      }
    }
    allows.push({
      ruleId: match[1],
      reason,
      line: lineNum,
      targetLine,
      used: false,
    });
  }
  return { allows, errors };
}

function checkMdStructureRederive(sourceFile, rel, out) {
  const push = (node, subkind, snippet) => {
    out.push({
      line: lineOf(sourceFile, node),
      ruleId: 'no-md-structure-rederive',
      message: `${rel}:${lineOf(sourceFile, node)}: [no-md-structure-rederive: ${subkind}] — read it through document.mjs (${snippet})`,
    });
  };
  const visit = (node) => {
    if (ts.isRegularExpressionLiteral(node)) {
      const text = node.text;
      if (RE_TABLE.test(text)) push(node, 'table-row scan', text.slice(0, 40));
      else if (RE_HEADING.test(text) || /^\/\^\(\?#|^\/\^\(\?: \{0,3\}\)?#|^\/\^#/.test(text)) push(node, 'heading scan', text.slice(0, 40));
      else if (RE_FENCE.test(text)) push(node, 'fence scan', text.slice(0, 40));
      else if (RE_KEY_LINE.test(text)) push(node, 'key-line scan', text.slice(0, 40));
      else if (RE_VERDICT.test(text)) push(node, 'verdict regex', text.slice(0, 40));
    } else if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text === 'RegExp') {
      const arg = stringValue(node.arguments?.[0]);
      if (arg && /^\^\\\|/.test(arg)) push(node, 'table-row scan', arg.slice(0, 40));
      else if (arg && /^\^#+/.test(arg)) push(node, 'heading scan', arg.slice(0, 40));
    } else if (ts.isCallExpression(node)) {
      checkMdCall(node, sourceFile, push);
    } else if (ts.isBinaryExpression(node) && (node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsEqualsToken || node.operatorToken.kind === ts.SyntaxKind.EqualsEqualsToken)) {
      const right = stringValue(node.right);
      const leftText = node.left.getText(sourceFile);
      if (right === '|' && (leftText.endsWith('[0]') || leftText.endsWith('.charAt(0)'))) {
        push(node, 'table-row scan', node.getText(sourceFile).slice(0, 40));
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

function checkMdCall(node, sourceFile, push) {
  const expr = node.expression;
  if (ts.isPropertyAccessExpression(expr)) {
    const prop = expr.name.text;
    const arg0 = node.arguments[0];
    const lit0 = stringValue(arg0);
    if (prop === 'startsWith' && lit0 !== null) {
      if (lit0 === '|') push(node, 'table-row scan', `.startsWith('|')`);
      else if (/^#{1,6}\s*$/.test(lit0)) push(node, 'heading scan', `.startsWith('${lit0}')`);
      else if (lit0 === '```' || lit0 === '~~~') push(node, 'fence scan', `.startsWith('${lit0}')`);
    } else if (prop === 'split' && arg0) {
      if (lit0 === '|') push(node, 'table-row scan', `.split('|')`);
      else if (ts.isRegularExpressionLiteral(arg0) && arg0.text === '/\\|/') push(node, 'table-row scan', `.split(/\\|/)`);
    }
  } else if (ts.isIdentifier(expr) && expr.text === 'has' && node.arguments.length >= 2) {
    const lit1 = stringValue(node.arguments[1]);
    if (lit1 && /^(##\s|-\s|\|\s)/.test(lit1)) push(node, 'structural has()', `has(..., '${lit1}')`);
  }
}

function collectFsBindings(sourceFile) {
  const aliases = new Set(['fs', 'fsp', 'fs.promises']);
  const namedFns = new Map();
  for (const stmt of sourceFile.statements) {
    if (!ts.isImportDeclaration(stmt) || !ts.isStringLiteral(stmt.moduleSpecifier)) continue;
    const mod = stmt.moduleSpecifier.text;
    if (mod !== 'node:fs' && mod !== 'fs' && mod !== 'node:fs/promises' && mod !== 'fs/promises') continue;
    const clause = stmt.importClause;
    if (!clause) continue;
    if (clause.name) {
      aliases.add(clause.name.text);
      aliases.add(`${clause.name.text}.promises`);
    }
    if (clause.namedBindings) {
      if (ts.isNamespaceImport(clause.namedBindings)) {
        aliases.add(clause.namedBindings.name.text);
        aliases.add(`${clause.namedBindings.name.text}.promises`);
      } else if (ts.isNamedImports(clause.namedBindings)) {
        for (const el of clause.namedBindings.elements) {
          const imported = (el.propertyName ?? el.name).text;
          const local = el.name.text;
          if (imported === 'promises') aliases.add(local);
          else if (FS_METHODS.has(imported)) namedFns.set(local, imported);
        }
      }
    }
  }
  return { aliases, namedFns };
}

function fsCallInfo(node, sourceFile, bindings = { aliases: new Set(['fs', 'fsp', 'fs.promises']), namedFns: new Map() }) {
  if (!ts.isCallExpression(node)) return null;
  const expr = node.expression;
  if (ts.isPropertyAccessExpression(expr)) {
    const method = expr.name.text;
    if (!FS_METHODS.has(method)) return null;
    const target = expr.expression.getText(sourceFile);
    if (bindings.aliases.has(target)) {
      return { method, text: `${target}.${method}(` };
    }
    return null;
  }
  if (ts.isIdentifier(expr) && bindings.namedFns.has(expr.text)) {
    const method = bindings.namedFns.get(expr.text);
    return { method, text: `${expr.text}(` };
  }
  return null;
}

function hasWxFlag(callNode) {
  return callNode.arguments.some((arg) => {
    if (!ts.isObjectLiteralExpression(arg)) return false;
    return arg.properties.some(
      (p) => ts.isPropertyAssignment(p) && p.name.getText() === 'flag' && stringValue(p.initializer) === 'wx',
    );
  });
}

function checkRawCaseFs(sourceFile, rel, out, bindings) {
  const visit = (node) => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      const mod = node.moduleSpecifier.text;
      if (mod === 'node:fs' || mod === 'fs' || mod === 'node:fs/promises' || mod === 'fs/promises') {
        const clause = node.importClause;
        if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
          const names = clause.namedBindings.elements
            .map((e) => (e.propertyName ?? e.name).text)
            .filter((n) => FS_METHODS.has(n));
          if (names.length > 0) {
            out.push({
              line: lineOf(sourceFile, node),
              ruleId: 'no-raw-case-fs',
              message: `${rel}:${lineOf(sourceFile, node)}: [no-raw-case-fs: raw file write] — use caseFiles/writeAtomic instead of importing ${names.join(', ')}`,
            });
          }
        }
      }
    }
    const info = fsCallInfo(node, sourceFile, bindings);
    if (info) {
      const subkind = FS_WRITE_METHODS.has(info.method) ? 'raw file write' : 'raw case read';
      const hint = subkind === 'raw file write' ? 'route through writeAtomic/appendContained/assertRealPath' : 'read through caseFiles/finalFile';
      out.push({
        line: lineOf(sourceFile, node),
        ruleId: 'no-raw-case-fs',
        message: `${rel}:${lineOf(sourceFile, node)}: [no-raw-case-fs: ${subkind}] — ${hint} (${info.text})`,
      });
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

function isFunctionNode(node) {
  return ts.isFunctionDeclaration(node)
    || ts.isFunctionExpression(node)
    || ts.isArrowFunction(node)
    || ts.isMethodDeclaration(node);
}

function toctouTargetArg(method, callNode) {
  if (['writeFileSync', 'appendFileSync', 'rmSync', 'rmdirSync', 'unlinkSync', 'chmodSync', 'openSync', 'createWriteStream'].includes(method)) {
    return callNode.arguments[0] ?? null;
  }
  if (['renameSync', 'copyFileSync', 'cpSync'].includes(method)) {
    return callNode.arguments[1] ?? null;
  }
  return null;
}

function checkExistsBeforeWriteToctou(sourceFile, rel, out, bindings) {
  const scanScope = (scopeNode) => {
    const existsArgs = new Map();
    const walk = (node) => {
      if (node !== scopeNode && isFunctionNode(node)) {
        scanScope(node);
        return;
      }
      const info = fsCallInfo(node, sourceFile, bindings);
      if (info) {
        if (info.method === 'existsSync' && node.arguments[0]) {
          const key = node.arguments[0].getText(sourceFile);
          if (!existsArgs.has(key)) existsArgs.set(key, lineOf(sourceFile, node));
        } else if (!hasWxFlag(node)) {
          const targetArg = toctouTargetArg(info.method, node);
          if (targetArg) {
            const key = targetArg.getText(sourceFile);
            if (existsArgs.has(key)) {
              out.push({
                line: lineOf(sourceFile, node),
                ruleId: 'no-exists-before-write-toctou',
                message: `${rel}:${lineOf(sourceFile, node)}: [no-exists-before-write-toctou] — existsSync(${key}) at line ${existsArgs.get(key)} before ${info.method}; use lstatSync, O_NOFOLLOW, or flag:'wx'`,
              });
            }
          }
        }
      }
      ts.forEachChild(node, walk);
    };
    walk(scopeNode);
  };
  scanScope(sourceFile);
}

function checkAmbientDefaultInDestructiveCli(sourceFile, rel, out) {
  if (!rel.startsWith('packages/bizsim-pack/scripts/bsim/')) return;
  const checkCommandObject = (obj, varName = null) => {
    const hasDestructiveFlag = obj.properties.some(
      (p) => ts.isPropertyAssignment(p) && p.name.getText(sourceFile) === 'destructive' && p.initializer.kind === ts.SyntaxKind.TrueKeyword,
    );
    const isListedDestructive = varName !== null && DESTRUCTIVE_COMMANDS.has(varName);
    if (isListedDestructive && !hasDestructiveFlag) {
      out.push({
        line: lineOf(sourceFile, obj),
        ruleId: 'no-ambient-default-in-destructive-cli',
        message: `${rel}:${lineOf(sourceFile, obj)}: [no-ambient-default-in-destructive-cli] — destructive command \`${varName}\` must declare destructive: true`,
      });
    }
    if (!hasDestructiveFlag && !isListedDestructive) return;
    const visit = (node) => {
      if (ts.isPropertyAccessExpression(node)) {
        const text = node.getText(sourceFile);
        if (text === 'process.env.DSH_HOME' || text === 'process.env.BSIM_HOME' || text === 'process.env.BSIM_WORKSPACE') {
          out.push({
            line: lineOf(sourceFile, node),
            ruleId: 'no-ambient-default-in-destructive-cli',
            message: `${rel}:${lineOf(sourceFile, node)}: [no-ambient-default-in-destructive-cli] — destructive command cannot fall back to ${text}`,
          });
        }
      } else if (ts.isCallExpression(node)) {
        const callee = node.expression.getText(sourceFile);
        if (callee === 'os.homedir' || callee === 'process.cwd') {
          out.push({
            line: lineOf(sourceFile, node),
            ruleId: 'no-ambient-default-in-destructive-cli',
            message: `${rel}:${lineOf(sourceFile, node)}: [no-ambient-default-in-destructive-cli] — destructive command cannot fall back to ${callee}()`,
          });
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(obj);
  };
  const walk = (node) => {
    if (ts.isObjectLiteralExpression(node)) {
      const varName = ts.isVariableDeclaration(node.parent) && ts.isIdentifier(node.parent.name)
        ? node.parent.name.text
        : null;
      checkCommandObject(node, varName);
    }
    ts.forEachChild(node, walk);
  };
  walk(sourceFile);
}

function checkHardcodedDevPortInTests(sourceFile, rel, out) {
  if (!isTestPortTarget(rel)) return;
  const visit = (node) => {
    if (ts.isCallExpression(node)) {
      const callee = ts.isPropertyAccessExpression(node.expression)
        ? node.expression.name.text
        : node.expression.getText(sourceFile);
      const first = node.arguments[0];
      if ((callee === 'listen' || callee === 'withPortBusy' || callee === 'probe') && first && ts.isNumericLiteral(first) && (first.text === '3132' || first.text === '3080')) {
        out.push({
          line: lineOf(sourceFile, node),
          ruleId: 'no-hardcoded-dev-port-in-tests',
          message: `${rel}:${lineOf(sourceFile, node)}: [no-hardcoded-dev-port-in-tests] — bind port 0 instead of hardcoded dev port ${first.text}`,
        });
      }
    } else if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
      if (/(?:--port\s+|(?:127\.0\.0\.1|localhost):)(?:3132|3080)\b/.test(node.text)) {
        out.push({
          line: lineOf(sourceFile, node),
          ruleId: 'no-hardcoded-dev-port-in-tests',
          message: `${rel}:${lineOf(sourceFile, node)}: [no-hardcoded-dev-port-in-tests] — avoid binding dev GUI port 3132/3080 in tests`,
        });
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

function collectExportedPredicates(sourceFile, rel, map) {
  const record = (name, node) => {
    if (!/^(?:is|has)[A-Z]/.test(name)) return;
    if (!map.has(name)) map.set(name, []);
    map.get(name).push({ rel, line: lineOf(sourceFile, node) });
  };
  for (const stmt of sourceFile.statements) {
    const isExported = stmt.modifiers?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword);
    if (!isExported) continue;
    if (ts.isFunctionDeclaration(stmt) && stmt.name) {
      record(stmt.name.text, stmt);
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        if (ts.isIdentifier(decl.name)) record(decl.name.text, decl);
      }
    }
  }
}

function applyAllows(rawViolations, allows, malformErrors, rel, allowMap) {
  const stem = stripScriptExt(rel);
  const legacyEntries = allowMap[rel]
    ?? allowMap[`${stem}.mjs`]
    ?? allowMap[`${stem}.ts`]
    ?? allowMap[`${stem}.tsx`]
    ?? [];
  const LegacyAllowed = new Set(legacyEntries.map((entry) => entry.id));
  const kept = [...malformErrors];
  for (const v of rawViolations) {
    if (LegacyAllowed.has(v.ruleId)) continue;
    const hit = allows.find((a) => a.ruleId === v.ruleId && a.targetLine === v.line);
    if (hit) {
      hit.used = true;
      continue;
    }
    kept.push(v.message);
  }
  for (const a of allows) {
    if (!a.used) {
      kept.push(`${rel}:${a.line}: stale bizsim-lint-allow (${a.ruleId}) — remove unused exemption`);
    }
  }
  return kept;
}

function isSentinelReturn(expr) {
  if (!expr) return false;
  if (expr.kind === ts.SyntaxKind.NullKeyword) return true;
  if (expr.kind === ts.SyntaxKind.FalseKeyword) return true;
  if (ts.isIdentifier(expr) && expr.text === 'undefined') return true;
  if (ts.isArrayLiteralExpression(expr) && expr.elements.length === 0) return true;
  if (ts.isObjectLiteralExpression(expr) && expr.properties.length === 0) return true;
  if (
    ts.isNewExpression(expr)
    && (!expr.arguments || expr.arguments.length === 0)
    && ts.isIdentifier(expr.expression)
    && (expr.expression.text === 'Map' || expr.expression.text === 'Set')
  ) {
    return true;
  }
  return false;
}

function isFallbackValue(expr) {
  if (!expr) return false;
  return ts.isNumericLiteral(expr);
}

function isSentinelAssign(stmt) {
  if (!ts.isExpressionStatement(stmt)) return false;
  const expr = stmt.expression;
  return ts.isBinaryExpression(expr)
    && expr.operatorToken.kind === ts.SyntaxKind.EqualsToken
    && isFallbackValue(unwrapParens(expr.right));
}

function catchReportsError(block, errName) {
  let reported = false;
  const check = (node) => {
    if (reported || ts.isFunctionLike(node)) return;
    if (ts.isThrowStatement(node)) { reported = true; return; }
    if (errName && ts.isCallExpression(node)) {
      const callText = node.getText();
      if (callText.includes(errName) && (callText.includes('push') || callText.includes('warn') || callText.includes('error') || callText.includes('reject'))) {
        reported = true;
        return;
      }
    }
    ts.forEachChild(node, check);
  };
  check(block);
  return reported;
}

function catchInspectsError(block, errName) {
  let inspected = false;
  const check = (node) => {
    if (inspected || ts.isFunctionLike(node)) return;
    if (errName) {
      if (ts.isPropertyAccessExpression(node) && node.expression.getText() === errName) {
        if (['code', 'name', 'status'].includes(node.name.text)) { inspected = true; return; }
      }
      if (ts.isBinaryExpression(node) && node.operatorToken.kind === ts.SyntaxKind.InstanceOfKeyword) {
        if (node.left.getText() === errName) { inspected = true; return; }
      }
    }
    ts.forEachChild(node, check);
  };
  check(block);
  return inspected;
}

function catchThrowsUnknown(block) {
  let throws = false;
  const walk = (node) => {
    if (throws || ts.isFunctionLike(node)) return;
    if (ts.isThrowStatement(node)) { throws = true; return; }
    ts.forEachChild(node, walk);
  };
  walk(block);
  return throws;
}

function reportSilentCollapse(sourceFile, rel, node, reason, out) {
  const line = lineOf(sourceFile, node);
  out.push({
    line,
    ruleId: 'no-silent-error-collapse',
    message: `${rel}:${line}: [no-silent-error-collapse] — ${reason}`,
  });
}

function checkSilentErrorCollapse(sourceFile, rel, out) {
  const scan = (node) => {
    if (ts.isTryStatement(node) && node.catchClause) {
      const errName = node.catchClause.variableDeclaration && ts.isIdentifier(node.catchClause.variableDeclaration.name)
        ? node.catchClause.variableDeclaration.name.text
        : null;
      const block = node.catchClause.block;
      if (!catchReportsError(block, errName)) {
        if (!catchInspectsError(block, errName)) {
          const findFallbacks = (cur) => {
            if (ts.isFunctionLike(cur)) return;
            if (ts.isReturnStatement(cur) && isSentinelReturn(cur.expression)) {
              reportSilentCollapse(sourceFile, rel, cur, 'catch returns sentinel without checking error.code/GrammarError or reporting error', out);
              return;
            }
            if (isSentinelAssign(cur)) {
              reportSilentCollapse(sourceFile, rel, cur, 'catch assigns default fallback without checking error.code/GrammarError or reporting error', out);
              return;
            }
            ts.forEachChild(cur, findFallbacks);
          };
          findFallbacks(block);
        } else if (!catchThrowsUnknown(block)) {
          // Even when an earlier `if (error ...)` branch inspects a specific error subset,
          // an unconditional tail `return <sentinel>` still hides unknown errors.
          for (const stmt of block.statements) {
            if (ts.isReturnStatement(stmt) && isSentinelReturn(stmt.expression)) {
              reportSilentCollapse(sourceFile, rel, stmt, 'catch tail returns sentinel unconditionally after partial error check without rethrowing unknown errors', out);
            }
          }
        }
      }
    }
    ts.forEachChild(node, scan);
  };
  scan(sourceFile);
}

function unwrapParens(expr) {
  let cur = expr;
  while (cur && ts.isParenthesizedExpression(cur)) cur = cur.expression;
  return cur;
}

function isJsonParseCall(expr, sourceFile) {
  const base = unwrapParens(expr);
  return Boolean(base && ts.isCallExpression(base) && base.expression.getText(sourceFile) === 'JSON.parse');
}

function hasObjectGuardInNode(node, varName, sourceFile) {
  let guarded = false;
  const walk = (cur) => {
    if (guarded || ts.isFunctionLike(cur)) return;
    if (ts.isPrefixUnaryExpression(cur) && cur.operator === ts.SyntaxKind.ExclamationToken) {
      const inner = unwrapParens(cur.operand);
      if (ts.isIdentifier(inner) && inner.text === varName) { guarded = true; return; }
    }
    if (ts.isTypeOfExpression(cur)) {
      const inner = unwrapParens(cur.expression);
      if (ts.isIdentifier(inner) && inner.text === varName) { guarded = true; return; }
    }
    if (ts.isCallExpression(cur) && cur.arguments.some((arg) => {
      const a = unwrapParens(arg);
      return ts.isIdentifier(a) && a.text === varName;
    })) {
      const callee = cur.expression.getText(sourceFile);
      if (/^(?:isRecord|Array\.isArray|validate\w+)$/.test(callee)) { guarded = true; return; }
    }
    if (ts.isBinaryExpression(cur)) {
      const l = unwrapParens(cur.left);
      const r = unwrapParens(cur.right);
      const isNullishCmp = (node) => node.kind === ts.SyntaxKind.NullKeyword || (ts.isIdentifier(node) && node.text === 'undefined');
      if ((ts.isIdentifier(l) && l.text === varName && isNullishCmp(r))
        || (ts.isIdentifier(r) && r.text === varName && isNullishCmp(l))) {
        guarded = true;
        return;
      }
    }
    ts.forEachChild(cur, walk);
  };
  walk(node);
  return guarded;
}

function checkUncheckedJsonDeref(sourceFile, rel, out) {
  const seen = new Set();
  const report = (node) => {
    const line = lineOf(sourceFile, node);
    const key = `${line}`;
    if (seen.has(key)) return;
    seen.add(key);
    out.push({
      line,
      ruleId: 'no-unchecked-json-deref',
      message: `${rel}:${line}: [no-unchecked-json-deref] — check parsed JSON object via readJsonObject/parseJsonObject before dereferencing`,
    });
  };
  const scanInline = (node) => {
    if ((ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) && !node.questionDotToken) {
      if (isJsonParseCall(node.expression, sourceFile)) report(node);
    }
    ts.forEachChild(node, scanInline);
  };
  scanInline(sourceFile);

  const scanBlock = (stmts) => {
    const unchecked = new Set();
    const visitExpr = (cur) => {
      if (ts.isFunctionLike(cur)) {
        if (cur.body && ts.isBlock(cur.body)) scanBlock(cur.body.statements);
        return;
      }
      if (hasObjectGuardInNode(cur, [...unchecked].find((name) => cur.getText(sourceFile).includes(name)) ?? '', sourceFile)) {
        for (const name of [...unchecked]) {
          if (hasObjectGuardInNode(cur, name, sourceFile)) unchecked.delete(name);
        }
      }
      if ((ts.isPropertyAccessExpression(cur) || ts.isElementAccessExpression(cur)) && !cur.questionDotToken) {
        const base = unwrapParens(cur.expression);
        if (base && ts.isIdentifier(base) && unchecked.has(base.text)) {
          report(cur);
        }
      }
      ts.forEachChild(cur, visitExpr);
    };
    for (const stmt of stmts) {
      if (ts.isVariableStatement(stmt)) {
        for (const decl of stmt.declarationList.declarations) {
          if (ts.isIdentifier(decl.name) && decl.initializer && isJsonParseCall(decl.initializer, sourceFile)) {
            unchecked.add(decl.name.text);
          } else if (decl.initializer) {
            visitExpr(decl.initializer);
          }
        }
        continue;
      }
      if (ts.isIfStatement(stmt)) {
        for (const name of [...unchecked]) {
          if (hasObjectGuardInNode(stmt.expression, name, sourceFile)) unchecked.delete(name);
        }
      }
      if (ts.isBlock(stmt)) {
        scanBlock(stmt.statements);
        continue;
      }
      if (ts.isTryStatement(stmt)) {
        scanBlock(stmt.tryBlock.statements);
        if (stmt.catchClause) scanBlock(stmt.catchClause.block.statements);
        if (stmt.finallyBlock) scanBlock(stmt.finallyBlock.statements);
        continue;
      }
      visitExpr(stmt);
    }
  };
  scanBlock(sourceFile.statements);
}

/** Structural and domain invariant violations in one module source, excluding reviewed line exemptions. */
export function violationsIn(source, rel, allow = ALLOW, options = {}) {
  const sourceFile = parseSource(source, rel);
  const { allows, errors: malformErrors } = parseLineAllows(sourceFile, source, rel);
  const raw = [];

  if (isProductFile(rel)) {
    const bindings = collectFsBindings(sourceFile);
    if (!STEM_CHANNEL_FILES.has(stripScriptExt(rel))) checkMdStructureRederive(sourceFile, rel, raw);
    if (isCaseDomainFile(rel)) checkRawCaseFs(sourceFile, rel, raw, bindings);
    checkExistsBeforeWriteToctou(sourceFile, rel, raw, bindings);
    checkAmbientDefaultInDestructiveCli(sourceFile, rel, raw);
    checkSilentErrorCollapse(sourceFile, rel, raw);
    checkUncheckedJsonDeref(sourceFile, rel, raw);
  }
  if (isTestPortTarget(rel)) {
    checkHardcodedDevPortInTests(sourceFile, rel, raw);
  }

  if (Array.isArray(options.extraSources) && options.extraSources.length > 0) {
    const preds = new Map();
    if (isProductFile(rel)) collectExportedPredicates(sourceFile, rel, preds);
    for (const extra of options.extraSources) {
      collectExportedPredicates(parseSource(extra.source, extra.rel), extra.rel, preds);
    }
    for (const [name, locs] of preds) {
      const files = new Set(locs.map((l) => l.rel));
      if (files.size > 1) {
        const where = locs.map((l) => `${l.rel}:${l.line}`).join(', ');
        raw.push({
          line: locs[0].line,
          ruleId: 'no-duplicate-exported-predicate',
          message: `${locs[0].rel}:${locs[0].line}: [no-duplicate-exported-predicate] — \`${name}\` exported by multiple modules (${where})`,
        });
      }
    }
  }

  return applyAllows(raw, allows, malformErrors, rel, allow);
}

export function checkDocumentOnly(root, { maxPackLintAllow = MAX_PACK_LINT_ALLOW } = {}) {
  const errors = [];
  const predicates = new Map();
  const prodFiles = [];
  let packLintAllowCount = 0;
  for (const dir of PROD_SCAN_DIRS) {
    prodFiles.push(...collectJsFiles(path.join(root, dir), root));
  }
  for (const rel of prodFiles) {
    if (rel === 'packages/bizsim-pack/client/client.js') continue;
    const source = fs.readFileSync(path.join(root, rel), 'utf8');
    const sourceFile = parseSource(source, rel);
    packLintAllowCount += parseLineAllows(sourceFile, source, rel).allows.length;
    errors.push(...violationsIn(source, rel));
    collectExportedPredicates(sourceFile, rel, predicates);
  }
  if (Number.isInteger(maxPackLintAllow) && packLintAllowCount > maxPackLintAllow) {
    errors.push(`packages/bizsim-pack: bizsim-lint-allow count (${packLintAllowCount}) exceeds ceiling ${maxPackLintAllow}; remove dead exemptions or settle the ceiling explicitly`);
  }
  for (const [name, locs] of predicates) {
    const files = new Set(locs.map((l) => l.rel));
    if (files.size > 1) {
      const where = locs.map((l) => `${l.rel}:${l.line}`).join(', ');
      errors.push(`${locs[0].rel}:${locs[0].line}: [no-duplicate-exported-predicate] — \`${name}\` exported by multiple modules (${where})`);
    }
  }
  for (const rel of scannedTestFiles(root)) {
    if (!isTestPortTarget(rel)) continue;
    const source = fs.readFileSync(path.join(root, rel), 'utf8');
    errors.push(...violationsIn(source, rel));
  }
  return { ok: errors.length === 0, errors };
}

export { escape };
