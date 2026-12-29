# Design

## Context

- Touched plane: deterministic repo-maintenance plane (`checks/gates/`, root `devDependencies`, `tests/checks/`). Zero changes to `packages/bizsim-pack/` or `vendor/dsh/`.
- Checked rejected: `R-003` (`openspec/rejected/platform.md`, applies only to `packages/bizsim-pack` runtime deps — root `devDependencies` `yaml` is permitted), `R-050` (`openspec/rejected/repo.md`, frozen archives untouched), `R-063` (`openspec/rejected/repo.md`, actively retiring the round8-pack-gate-truth suite).
- `tools/backlog/frontmatter.ts` is explicitly **excluded**: it implements a flat single-line `key: value` card-header dialect preserving key order and supporting unquoted colons in values (`review_note: AC1: ... | AC2: ...`). Feeding backlog cards to YAML 1.2 would break existing live and archived cards.

## Goals / Non-Goals

- Goals:
  - One shared dev-side YAML parser helper (`checks/gates/yaml.ts`) matching the host dialect (`vendor/dsh/vendor/include/src/index.ts:34-53`: `schema: 'core'` + `!!js` scalar tag + unresolved-alias error check).
  - Delete 317 lines of hand-written YAML scanning from `checks/gates/pack.ts` and 166 lines from `checks/gates/openspec.ts`.
  - Retire the former round8-pack-gate-truth suite (`Replace, Don't Layer`) while preserving every behavioral test and the exact `docs/reference/spec-trace.md` title.
- Non-Goals:
  - Do not touch `packages/bizsim-pack/package.json` (`R-003`), `vendor/dsh/`, `tools/backlog/frontmatter.ts`, or `tools/backlog/defect-class.ts` (Change 2/2).
  - Do not add a new gate to `GATE_LIST`.

## Decisions

1. **Host-aligned YAML helper (`checks/gates/yaml.ts`)**:
   - Imports `isAlias` (or `visit`), `parseDocument`, `type Document`, `type ScalarTag`, `type SchemaOptions` from `'yaml'`.
   - Defines `JS_EXPR_TAG` (`tag: 'tag:yaml.org,2002:js'`, `resolve: (source: string) => ({ __jsExpr: source })`) matching `vendor/dsh/vendor/include/src/index.ts:24-31`.
   - Checks `document.errors`, `document.warnings`, and unresolved aliases via `visit(document, { Alias(_key, node) { ... } })` so malformed syntax, unknown tags, and dangling aliases fail closed as data (`{ ok: false, errors }`).
   - Exports three narrow functions: `parseHostYaml(content)`, `parseHostYamlArray(content, label)`, and `parseYamlObject(content)`.
2. **Structural row semantics in `checks/gates/pack.ts`**:
   - A patch row is a plain-object item with a non-empty string `id` inside either the root array (`topLevel: true`) or any `insert` array (`topLevel: false`).
   - Entries with `id` under `config` (such as `config.plugins`) are configuration data, never loader rows — eliminating indentation guessing (`isRowLevelEntry`).
   - `configKeys`: `null` when `!Object.hasOwn(item, 'config')` (leaves previous row's keys intact); `Object.keys(item.config)` when plain object; `[]` when `config` is present with a non-object value (e.g., list/null/scalar — still a wholesale clobber).
   - Last row carrying `config` wins in `collectRowConfigKeys`.
   - Host package walk (`collectPatchHostPackages`) recursively walks the parsed value (arrays and plain objects) and records string `name` values matching `/^@deepseek-ai\/[a-z0-9._-]+(?:\/[a-z0-9._-]+)*$/` via `toRootPackageName`.
   - Malformed pack bundle YAML pushes a gate error (`bundle patch ${rel}: invalid YAML (...)`) instead of throwing or silently skipping; vendor bundle patches that fail to parse push a gate error when no valid vendor bundle patches remain (preserving fail-closed semantics).
3. **`parseConformsTo` in `checks/gates/openspec.ts`**:
   - Replaces `stripYamlComment`, `splitYamlFlowArray`, `decodeYamlScalar` with `parseYamlObject`.
   - If YAML parsing fails: return `{ declared: false, ... }` when `/^x-conforms-to\s*:/m` is absent, otherwise `{ declared: true, targets: [], parseErrors: ['invalid YAML in x-conforms-to: ...'] }`.
   - Preserves existing validation rules: empty scalar/null/empty array error, non-string array entry error, optional surrounding backtick stripping, placeholder check, and duplicate check.
4. **Test migration & retirement**:
   - All 8 `checkPack` tests move to `tests/checks/gates/pack-gate.test.ts` (preserving the exact `spec-trace.md` title) plus 5 new YAML 1.2 structural tests (multi-line flow, unicode-escaped `"conf\u0069g"`, anchor/alias, `config.plugins` non-row boundary, invalid YAML / non-array root).
   - The 1 `checkZeroApproval` test moves to `tests/checks/gates/zero-approval.test.ts`.
   - `round8-pack-gate-truth.test.ts` is deleted and removed from `ROUND_TEST_ALLOWLIST`, `tests/checks/README.md`, and `docs/reference/spec-trace.md`.

## Alternatives

- Keep extending `pack.ts` regex scanner with more matrix cases: rejected because YAML 1.2 is a full specification with unlimited equivalent spellings (multi-line flow, unicode escapes, anchors/aliases); 6 bugs recurred in a single day after Round 3 `input-space-matrix`.
- Import `parseEntryYaml` directly from `vendor/dsh/vendor/include/lib/index.js`: rejected because `vendor/dsh` internal `lib/` paths shift across bumps and require `vendor/dsh` build artifacts; depending directly on `yaml@^2.9.0` (already in `pnpm-lock.yaml`) with the 6-line `JS_EXPR_TAG` is simpler and self-contained.
- Migrate `tools/backlog/frontmatter.ts` too: rejected because card frontmatter intentionally permits unquoted colons in single-line values (`review_note`).
- Promote to openspec/rejected/: no (consolidating dev-side YAML parsing onto the yaml package is an implementation choice aligned with R-003 and simple-reliable-control, not a new rejected product route)

## Risks / Trade-offs

- `yaml` parser error messages differ in exact wording from the deleted hand-written `parseConformsTo` regex messages (`malformed double-quoted` / `unclosed quote`). Two assertions in `tests/checks/gates/openspec-flow.test.ts` are updated to assert the real `yaml` parser error signals while keeping fail-closed coverage strict.
- `pnpm-lock.yaml` adds the direct root devDependency edge to `yaml@^2.9.0`, reusing the already-locked `yaml@2.9.x` package family.

## Migration Plan

none (dev-side gates only; no existing runs, profiles, or main spec identities change).
