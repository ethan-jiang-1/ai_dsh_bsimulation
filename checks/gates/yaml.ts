/**
 * Shared dev-side YAML parser aligned with the pinned host dialect
 * (`vendor/dsh/vendor/include/src/index.ts`: YAML 1.2 `core` schema plus `!!js`).
 *
 * Only repo gates under `checks/` import this helper; shipped `packages/bizsim-pack`
 * code stays zero-runtime-dependency (`R-003`), and `_backlog` frontmatter stays on
 * its intentional flat single-line dialect (`tools/backlog/frontmatter.ts`).
 */
import { parseDocument, visit, type Document, type ScalarTag, type SchemaOptions } from 'yaml'

/** Discriminated result returned by the shared YAML gate parsers. */
export type YamlParseResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly errors: string[] }

const JS_EXPR_TAG: ScalarTag = {
  tag: 'tag:yaml.org,2002:js',
  resolve: (source: string) => ({ __jsExpr: source }),
}

const HOST_YAML_OPTIONS: SchemaOptions = {
  schema: 'core',
  customTags: [JS_EXPR_TAG],
}

const CORE_YAML_OPTIONS: SchemaOptions = {
  schema: 'core',
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function documentProblems(document: Document): string[] {
  const errors: string[] = []
  for (const problem of [...document.errors, ...document.warnings]) {
    errors.push(problem.message)
  }
  visit(document, {
    Alias(_key, node) {
      if (node.resolve(document) === undefined) {
        errors.push(`unresolved alias: *${node.source}`)
      }
    },
  })
  return errors
}

function parseWithOptions(content: string, options: SchemaOptions): YamlParseResult<unknown> {
  const document = parseDocument(content, options)
  const errors = documentProblems(document)
  if (errors.length > 0) return { ok: false, errors }
  try {
    return { ok: true, value: document.contents === null ? undefined : document.toJS() }
  } catch (error) {
    return { ok: false, errors: [error instanceof Error ? error.message : String(error)] }
  }
}

/**
 * Parse a document in the host's loader-patch YAML dialect (YAML 1.2 `core` + `!!js`).
 * @param content - raw YAML text
 * @returns parsed JS value (`undefined` for empty documents), or structured parse errors
 */
export function parseHostYaml(content: string): YamlParseResult<unknown> {
  return parseWithOptions(content, HOST_YAML_OPTIONS)
}

/**
 * Parse a loader patch whose root must be a YAML sequence.
 * @param content - raw YAML patch text
 * @param label - human-readable patch path for error messages
 * @returns parsed root sequence items, or structured parse errors
 */
export function parseHostYamlArray(content: string, label: string): YamlParseResult<readonly unknown[]> {
  const parsed = parseHostYaml(content)
  if (!parsed.ok) return parsed
  if (!Array.isArray(parsed.value)) {
    return {
      ok: false,
      errors: [`${label} must be a top-level YAML array`],
    }
  }
  return { ok: true, value: parsed.value }
}

/**
 * Parse a YAML 1.2 `core` mapping document (empty documents decode as `{}`).
 * @param content - raw YAML text
 * @returns parsed plain-object mapping, or structured parse errors
 */
export function parseYamlObject(content: string): YamlParseResult<Record<string, unknown>> {
  const parsed = parseWithOptions(content, CORE_YAML_OPTIONS)
  if (!parsed.ok) return parsed
  if (parsed.value === undefined) return { ok: true, value: {} }
  if (!isPlainRecord(parsed.value)) {
    return { ok: false, errors: ['expected a top-level YAML mapping object'] }
  }
  return { ok: true, value: parsed.value }
}
