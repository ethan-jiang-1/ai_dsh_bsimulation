# Design

## Context

`packages/bizsim-pack/src/lib/read.mjs` currently exports `caseFiles(runDir)` whose `stat(target)` wraps `assertContainedPath(root, target)` inside `try { ... } catch { return null; }`, silently discarding `GrammarError` (`G17`/`G18` containment and symlink escapes) alongside genuine `ENOENT` missing paths. Across the 110 product files on `HEAD 8ea6188c`, 45 `catch` blocks return `null`/`false`/`[]`/`{}` without checking `error.code` or `GrammarError`, and 8 call sites immediately dereference `.items`/`.sources`/`.verdict`/`.version` on `JSON.parse(...)` without confirming the parsed value is a non-null plain object.

## Goals / Non-Goals

- **Goals**:
  - Export `ReadResult` helpers (`readTextResult`, `readJsonObject`) from `packages/bizsim-pack/src/lib/read.mjs` distinguishing `{ ok: true, status: 'ok', value }` from `{ ok: false, status: 'absent' | 'escaped' | 'corrupt' | 'unreadable', error }`.
  - Fix `caseFiles.stat` so only `ENOENT` / `ENOTDIR` return `null` while `GrammarError` and unexpected errors propagate.
  - Inspect all 45 unguarded `catch -> null/false/[]/{}` blocks and 8 raw `JSON.parse(...).prop` sites, replacing silent collapse with explicit error discrimination, `ReadResult`/`readJsonObject`, or (strictly where teardown is genuinely best-effort) reasoned `// bizsim-lint-allow no-silent-error-collapse: <reason>`.
  - Add `no-silent-error-collapse` and `no-unchecked-json-deref` to `checks/gates/document-only.mjs` (TS-AST based, zero third-party deps).
- **Non-Goals**:
  - Enabling `strictNullChecks` in `static-shapes.mjs` or adding `@typedef` branded types (Change 2/3).
  - Adding cross-consumer / reachability / `legacy-homes` suites (Change 3/3).

## Decisions

1. **Discriminated `ReadResult` shape in `read.mjs`**:
   - `readTextResult(file)` -> `{ ok: true, status: 'ok', value: string }` or `{ ok: false, status: 'absent' | 'escaped' | 'unreadable', error: Error, code?: string }`.
   - `readJsonObject(fileOrText, { sourceLabel } = {})` (or `parseJsonObject(text)` + `readJsonResult(runDir, rel)`) -> validates `typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)` cleanly, returning `{ ok: true, status: 'ok', value }` or `{ ok: false, status: 'absent' | 'escaped' | 'corrupt' | 'unreadable', error }`.
2. **Precise AST rules in `document-only.mjs`**:
   - `no-silent-error-collapse`: flags a `catch (e)` block whose body returns literal `null`/`false`/`undefined`/`[]`/`{}` without inspecting `error.code`/`error?.code`/`instanceof GrammarError`/`name` or recording `error` into an errors collector/log, unless justified on-line via `// bizsim-lint-allow no-silent-error-collapse: <reason>`.
   - `no-unchecked-json-deref`: flags `JSON.parse(...).<prop>` (or `JSON.parse(...)[...]`) direct member access on an unchecked `JSON.parse()` call expression across product files outside `read.mjs`.

## Alternatives

- Rewriting every file to throw exceptions for missing optional artifacts: rejected because many read paths (`panel/verdicts`, `sources.json`, `setup-record.mjs`) legitimately handle absent optional files while still needing to surface corrupt JSON or escaping symlinks.

## Risks / Trade-offs

- **Over-broad `no-silent-error-collapse` heuristics**: keep the rule narrowly tied to empty/uninspecting `catch` blocks returning sentinel empty/null/false values without checking error codes/types or rethrowing/collecting errors, and permit genuine cleanup-only or best-effort cases only with explicit reasoned `bizsim-lint-allow` comments.

## Migration Plan

- Write red-before-fix unit tests for `read.mjs` and `document-only.mjs`, implement `ReadResult` + caller cleanups + AST rules, add wiring mutants, re-cut pack artifacts with `pnpm export-dist`, verify `pnpm verify` + `pnpm test` + `pnpm test:mutants`, blind-review via subagent, then archive.
