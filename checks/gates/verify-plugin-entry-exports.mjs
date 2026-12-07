import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { repoRoot } from './lib.mjs';

export const PLUGIN_ENTRY_EXISTING_BASELINE = 'checks/quality/plugin-entry-exports.baseline.json';

const LOADER_FIELDS = new Set(['name', 'inject', 'Config', 'apply']);

function hasModifier(node, kind) {
  return ts.canHaveModifiers(node) && (ts.getModifiers(node)?.some((m) => m.kind === kind) ?? false);
}

function bindingNames(name) {
  if (ts.isIdentifier(name)) return [name.text];
  return name.elements.flatMap((el) => (ts.isOmittedExpression(el) ? [] : bindingNames(el.name)));
}

function lineOf(node, sourceFile) {
  return sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile)).line + 1;
}

/** Collect runtime value exports of an entry file via TS AST (type-only exports emit nothing). */
export function collectRuntimeValueExports(rel, sourceText) {
  const lower = String(rel).toLowerCase();
  const kind = lower.endsWith('.tsx')
    ? ts.ScriptKind.TSX
    : lower.endsWith('.ts')
      ? ts.ScriptKind.TS
      : ts.ScriptKind.JS;
  const sourceFile = ts.createSourceFile(rel, sourceText, ts.ScriptTarget.ES2024, true, kind);
  const exports = new Map();
  const add = (name, node, isClass = false) => {
    if (!exports.has(name)) exports.set(name, { name, line: lineOf(node, sourceFile), isClass });
  };

  for (const stmt of sourceFile.statements) {
    if (ts.isExportDeclaration(stmt)) {
      if (stmt.isTypeOnly) continue;
      const clause = stmt.exportClause;
      if (!clause) {
        add('*', stmt);
      } else if (ts.isNamespaceExport(clause)) {
        add(clause.name.text, clause);
      } else {
        for (const el of clause.elements) {
          if (!el.isTypeOnly) add(el.name.text, el);
        }
      }
      continue;
    }
    if (ts.isExportAssignment(stmt)) {
      if (stmt.isExportEquals !== true) add('default', stmt);
      continue;
    }
    if (!hasModifier(stmt, ts.SyntaxKind.ExportKeyword) || hasModifier(stmt, ts.SyntaxKind.DeclareKeyword)) continue;
    const isDefault = hasModifier(stmt, ts.SyntaxKind.DefaultKeyword);
    if (ts.isFunctionDeclaration(stmt)) {
      add(isDefault ? 'default' : (stmt.name?.text ?? 'default'), stmt);
    } else if (ts.isClassDeclaration(stmt)) {
      const name = isDefault ? 'default' : (stmt.name?.text ?? 'default');
      let extendsAllowed = false;
      for (const clause of stmt.heritageClauses ?? []) {
        if (clause.token !== ts.SyntaxKind.ExtendsKeyword) continue;
        for (const typeNode of clause.types) {
          const baseName = typeNode.expression.getText(sourceFile);
          if (baseName === 'Service' || baseName.endsWith('.Service') || baseName === 'Error' || baseName.endsWith('Error')) {
            extendsAllowed = true;
          }
        }
      }
      add(name, stmt, extendsAllowed);
    } else if (ts.isVariableStatement(stmt)) {
      for (const decl of stmt.declarationList.declarations) {
        for (const name of bindingNames(decl.name)) add(name, decl);
      }
    } else if (ts.isEnumDeclaration(stmt)) {
      if (!hasModifier(stmt, ts.SyntaxKind.ConstKeyword)) add(stmt.name.text, stmt);
    } else if (ts.isModuleDeclaration(stmt) && ts.isIdentifier(stmt.name)) {
      add(stmt.name.text, stmt);
    }
  }
  return exports;
}

export function resolvePackEntryFile(root) {
  const candidates = [
    'packages/bizsim-pack/src/index.ts',
    'packages/bizsim-pack/src/index.tsx',
    'packages/bizsim-pack/src/index.js',
    'packages/bizsim-pack/src/index.mjs',
  ];
  return candidates.find((rel) => fs.existsSync(path.join(root, rel))) ?? null;
}

export function analyzePluginEntryExports(rel, sourceText, packageName, existing = {}) {
  const runtimeExports = collectRuntimeValueExports(rel, sourceText);
  const errors = [];
  if (!runtimeExports.has('apply')) {
    errors.push(`${rel}: function plugin entry must export \`apply\``);
    return { errors, reportedNames: [] };
  }
  const reported = [];
  for (const [exportName, info] of runtimeExports) {
    if (LOADER_FIELDS.has(exportName)) continue;
    if (exportName !== 'default' && info.isClass) continue;
    reported.push({ exportName, line: info.line });
  }
  const allowed = existing[packageName] ?? [];
  if (!Array.isArray(allowed)) {
    errors.push(`${PLUGIN_ENTRY_EXISTING_BASELINE}: ${packageName} must be an array`);
    return { errors, reportedNames: reported.map((r) => r.exportName) };
  }
  const allowedSet = new Set(allowed);
  if (allowedSet.size !== allowed.length) {
    errors.push(`${PLUGIN_ENTRY_EXISTING_BASELINE}: ${packageName} contains duplicate export names`);
  }
  if (allowedSet.has('default')) {
    errors.push(`${PLUGIN_ENTRY_EXISTING_BASELINE}: default export cannot be exempted (R-008)`);
  }
  for (const { exportName, line } of reported) {
    if (exportName === 'default' || !allowedSet.has(exportName)) {
      errors.push(`${rel}:${line} ${packageName} exports \`${exportName}\` beyond Loader fields {name, inject, Config, apply}`);
    }
  }
  const reportedSet = new Set(reported.map((r) => r.exportName));
  for (const listed of allowedSet) {
    if (!reportedSet.has(listed)) {
      errors.push(`${PLUGIN_ENTRY_EXISTING_BASELINE}: ${packageName} lists \`${listed}\`, which ${rel} no longer exports; remove it`);
    }
  }
  return { errors, reportedNames: reported.map((r) => r.exportName) };
}

export function checkPluginEntryExports(root = repoRoot()) {
  const entryRel = resolvePackEntryFile(root);
  if (!entryRel) {
    return { ok: false, errors: ['verify-plugin-entry-exports: missing packages/bizsim-pack/src/index.{ts,js,mjs}'] };
  }
  const manifestPath = path.join(root, 'packages/bizsim-pack/package.json');
  if (!fs.existsSync(manifestPath)) {
    return { ok: false, errors: ['verify-plugin-entry-exports: missing packages/bizsim-pack/package.json'] };
  }
  let packageName;
  try {
    packageName = JSON.parse(fs.readFileSync(manifestPath, 'utf8')).name;
  } catch (error) {
    return { ok: false, errors: [`verify-plugin-entry-exports: invalid manifest: ${error.message}`] };
  }
  if (typeof packageName !== 'string' || !packageName) {
    return { ok: false, errors: ['verify-plugin-entry-exports: package.json missing string name'] };
  }
  const baselinePath = path.join(root, PLUGIN_ENTRY_EXISTING_BASELINE);
  if (!fs.existsSync(baselinePath)) {
    return { ok: false, errors: [`verify-plugin-entry-exports: missing ${PLUGIN_ENTRY_EXISTING_BASELINE}`] };
  }
  let existing;
  try {
    existing = JSON.parse(fs.readFileSync(baselinePath, 'utf8'));
  } catch (error) {
    return { ok: false, errors: [`verify-plugin-entry-exports: invalid ${PLUGIN_ENTRY_EXISTING_BASELINE}: ${error.message}`] };
  }
  if (!existing || typeof existing !== 'object' || Array.isArray(existing)) {
    return { ok: false, errors: [`${PLUGIN_ENTRY_EXISTING_BASELINE}: must be an object`] };
  }
  const extraPkgs = Object.keys(existing).filter((name) => name !== packageName);
  const errors = extraPkgs.map((name) => `${PLUGIN_ENTRY_EXISTING_BASELINE}: unknown package ${name}`);
  const sourceText = fs.readFileSync(path.join(root, entryRel), 'utf8');
  const analyzed = analyzePluginEntryExports(entryRel, sourceText, packageName, existing);
  errors.push(...analyzed.errors);
  return { ok: errors.length === 0, errors };
}
