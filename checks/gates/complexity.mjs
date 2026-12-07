import fs from 'node:fs';
import path from 'node:path';
import ts from 'typescript';
import { productFiles } from './product-files.mjs';

const BUDGET_FILE = path.join('checks', 'quality', 'complexity-budget.json');

function isFunctionLike(node) {
  return ts.isFunctionDeclaration(node)
    || ts.isFunctionExpression(node)
    || ts.isArrowFunction(node)
    || ts.isMethodDeclaration(node)
    || ts.isConstructorDeclaration(node)
    || ts.isGetAccessorDeclaration(node)
    || ts.isSetAccessorDeclaration(node);
}

function isDecision(node) {
  if (ts.isIfStatement(node)
    || ts.isCaseClause(node)
    || ts.isCatchClause(node)
    || ts.isForStatement(node)
    || ts.isForInStatement(node)
    || ts.isForOfStatement(node)
    || ts.isWhileStatement(node)
    || ts.isDoStatement(node)
    || ts.isConditionalExpression(node)) return true;
  return ts.isBinaryExpression(node)
    && (node.operatorToken.kind === ts.SyntaxKind.AmpersandAmpersandToken
      || node.operatorToken.kind === ts.SyntaxKind.BarBarToken
      || node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken);
}

function explicitName(node) {
  if (node.name) return node.name.getText(node.getSourceFile());
  const parent = node.parent;
  if (parent && ts.isVariableDeclaration(parent) && ts.isIdentifier(parent.name)) return parent.name.text;
  if (parent && ts.isPropertyAssignment(parent)) return parent.name.getText(node.getSourceFile());
  if (parent && ts.isExportAssignment(parent)) return 'default';
  return null;
}

function functionName(node, source) {
  const name = explicitName(node);
  if (name) return name;
  const line = source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1;
  return `anonymous@${line}`;
}

function enclosingName(node) {
  let parent = node.parent;
  while (parent) {
    if (isFunctionLike(parent)) {
      const name = explicitName(parent);
      if (name) return name;
    }
    parent = parent.parent;
  }
  return null;
}

function complexityOf(node) {
  let complexity = 1;
  const visit = (current) => {
    if (current !== node && isFunctionLike(current) && current.body) return; // nested functions are counted on their own
    if (isDecision(current)) complexity += 1;
    ts.forEachChild(current, visit);
  };
  visit(node);
  return complexity;
}

function collectFunctions(node, out) {
  if (isFunctionLike(node) && node.body) out.push(node);
  ts.forEachChild(node, (child) => collectFunctions(child, out));
}

function scriptKindFor(rel) {
  const lower = String(rel).toLowerCase();
  if (lower.endsWith('.tsx')) return ts.ScriptKind.TSX;
  if (lower.endsWith('.ts') || lower.endsWith('.mts') || lower.endsWith('.cts')) return ts.ScriptKind.TS;
  if (lower.endsWith('.jsx')) return ts.ScriptKind.JSX;
  return ts.ScriptKind.JS;
}

/** Every function in the product files with its own-body cyclomatic complexity. */
export function analyzeComplexity(root, { files = productFiles(root) } = {}) {
  const rows = [];
  for (const rel of files) {
    if (String(rel).endsWith('.d.ts')) continue;
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    const source = ts.createSourceFile(rel, text, ts.ScriptTarget.ES2024, true, scriptKindFor(rel));
    const nodes = [];
    collectFunctions(source, nodes);
    const seen = new Map();
    const anonymous = new Map();
    for (const node of nodes) {
      const name = functionName(node, source);
      const explicit = explicitName(node);
      let base;
      if (explicit) {
        base = `${rel}::${name}`;
      } else {
        const owner = enclosingName(node);
        const scope = `${rel}|${owner ?? ''}`;
        const count = (anonymous.get(scope) ?? 0) + 1;
        anonymous.set(scope, count);
        base = owner
          ? `${rel}::${owner}/anonymous#${count}`
          : `${rel}::anonymous#${count}`;
      }
      const count = seen.get(base) ?? 0;
      seen.set(base, count + 1);
      rows.push({
        key: count === 0 ? base : `${base}#${count + 1}`,
        file: rel,
        name,
        line: source.getLineAndCharacterOfPosition(node.getStart(source)).line + 1,
        complexity: complexityOf(node),
      });
    }
  }
  return rows;
}

function readBudget(root) {
  try {
    return JSON.parse(fs.readFileSync(path.join(root, BUDGET_FILE), 'utf8'));
  } catch (error) {
    return { error: `complexity: cannot read ${BUDGET_FILE}: ${error.message}` };
  }
}

/** Pure comparison of one row set against a budget; used by the gate and tests. */
export function complexityProblems(rows, budget) {
  const errors = [];
  if (!budget || !Number.isInteger(budget.max) || budget.max < 1) {
    return ['complexity: budget.max must be a positive integer'];
  }
  const allow = budget.allow ?? {};
  if (typeof allow !== 'object' || Array.isArray(allow)) {
    return ['complexity: budget.allow must be an object'];
  }
  const byKey = new Map(rows.map((row) => [row.key, row]));
  for (const row of rows) {
    const allowed = allow[row.key];
    if (allowed === undefined) {
      if (row.complexity > budget.max) {
        errors.push(`${row.key}: complexity ${row.complexity} exceeds max ${budget.max}`);
      }
      continue;
    }
    if (!Number.isInteger(allowed) || allowed < 1) {
      errors.push(`${row.key}: allowlist value must be a positive integer`);
      continue;
    }
    if (row.complexity > allowed) {
      errors.push(`${row.key}: complexity ${row.complexity} exceeds allowlist ${allowed}`);
    }
    if (row.complexity <= budget.max) {
      errors.push(`${row.key}: complexity ${row.complexity} is within max ${budget.max}; remove the allowlist entry`);
    }
  }
  for (const key of Object.keys(allow)) {
    if (!byKey.has(key)) errors.push(`${key}: allowlist entry does not match a function`);
  }
  return errors.sort();
}

export function checkComplexity(root, { files = productFiles(root), budget = null } = {}) {
  const resolved = budget ?? readBudget(root);
  if (resolved?.error) return { ok: false, errors: [resolved.error] };
  const errors = complexityProblems(analyzeComplexity(root, { files }), resolved);
  return { ok: errors.length === 0, errors };
}
