import fs from 'node:fs'
import path from 'node:path'
import ts from 'typescript'
import { collectVendorExperimentalPackages, toRootPackageName, walk } from './lib.ts'
import { parseTsSourceFile } from './ts-ast.ts'
import { checkZeroApproval } from './zero-approval.ts'

const CODE_FILE_RE = /\.(mjs|cjs|js|jsx|mts|cts|ts|tsx)$/

function stringArgText(expr: ts.Expression | undefined): string | null {
  if (!expr) return null
  if (ts.isStringLiteral(expr) || ts.isNoSubstitutionTemplateLiteral(expr)) return expr.text
  return null
}

function isModuleResolutionCall(callee: ts.LeftHandSideExpression): boolean {
  if (callee.kind === ts.SyntaxKind.ImportKeyword) return true
  if (ts.isIdentifier(callee) && callee.text === 'require') return true
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'resolve') return false
  if (ts.isIdentifier(callee.expression) && callee.expression.text === 'require') return true
  return ts.isMetaProperty(callee.expression)
    && callee.expression.keywordToken === ts.SyntaxKind.ImportKeyword
    && callee.expression.name.text === 'meta'
}

function collectModuleSpecifiers(rel: string, sourceText: string): string[] {
  const sf = parseTsSourceFile(rel, sourceText)
  const specs: string[] = []
  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      specs.push(node.moduleSpecifier.text)
    } else if (ts.isExportDeclaration(node) && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) {
      specs.push(node.moduleSpecifier.text)
    } else if (ts.isImportEqualsDeclaration(node) && ts.isExternalModuleReference(node.moduleReference)) {
      const arg = stringArgText(node.moduleReference.expression)
      if (arg) specs.push(arg)
    } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument) && ts.isStringLiteral(node.argument.literal)) {
      specs.push(node.argument.literal.text)
    } else if (ts.isCallExpression(node) && isModuleResolutionCall(node.expression)) {
      const arg = stringArgText(node.arguments[0])
      if (arg) specs.push(arg)
    }
    ts.forEachChild(node, visit)
  }
  visit(sf)
  return specs
}

export function checkHostBoundary(root: string): { ok: boolean; errors: string[] } {
  const { packages, errors: corpusErrors } = collectVendorExperimentalPackages(root)
  const errors = [...corpusErrors]
  const experimentalSet = new Set(packages)
  const pack = path.join(root, 'packages', 'bizsim-pack')
  const codeFiles = walk(pack).filter(file => CODE_FILE_RE.test(file))
  if (codeFiles.length === 0) {
    errors.push('packages/bizsim-pack: no code files found (an empty scan proves nothing)')
  }
  for (const file of codeFiles) {
    const rel = path.relative(root, file)
    const packRel = path.relative(pack, file)
    const text = fs.readFileSync(file, 'utf8')
    const specs = collectModuleSpecifiers(rel, text)
    if (specs.some(spec => /(?:^|[\\/])vendor[\\/]dsh(?:[\\/]|$)/.test(spec))) {
      errors.push(
        `${rel} imports vendor/dsh internals `
        + '(remove the vendor/dsh import; record host gaps in _backlog/issues/ and consume public DSH slots instead)',
      )
    }
    if (packRel.startsWith('src/') && specs.some(spec => /(?:^|[\\/])scripts[\\/]bsim(?:[\\/]|$)/.test(spec))) {
      errors.push(
        `${rel} imports the CLI tree from the host half `
        + '(extract shared helpers into packages/bizsim-pack/src/lib/ instead)',
      )
    }
    for (const spec of specs) {
      const rootPkg = toRootPackageName(spec)
      if (experimentalSet.has(rootPkg)) {
        errors.push(
          `${rel} imports experimental package ${spec} `
          + '(experimental packages are dev-only and forbidden in packages/bizsim-pack)',
        )
      }
    }
  }
  errors.push(...checkZeroApproval(root).errors)
  return { ok: errors.length === 0, errors }
}
