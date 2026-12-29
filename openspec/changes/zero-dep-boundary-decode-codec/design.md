# Design

## Context

- Touched plane: deterministic software plane (`packages/bizsim-pack/src/lib/decode.ts`, `src/host/workspace.ts`, `src/cockpit/routes.ts`, `src/cockpit/projection.ts`).
- Checked rejected: `R-003` (zero runtime npm deps), `R-024`, `R-025`, `R-030` (runtime validation at untrusted boundaries), `R-063` (retire `roundN-*` suites).
- Existing owners (do NOT duplicate):
  - `packages/bizsim-pack/src/lib/read.ts`: owns `ReadTextResult` / `ReadJsonResult` (`ok | absent | escaped | corrupt | unreadable`), `parseJsonObject`, `readJsonObject`.
  - `packages/bizsim-pack/src/lib/value.ts`: owns `isRecord`, `errorCodeOf`, `codedError`, `errorMessageOf`, `fsFailureClauseOf`, `fsFailureCategoryOf`, `asText`.
- `vendor/dsh/tsconfig.base.json` sets `exactOptionalPropertyTypes: true` and `noUncheckedIndexedAccess: true`.

## Goals / Non-Goals

- Goals:
  - Create zero-dep `src/lib/decode.ts` (`DecodeResult<T>`, `plainObject`, `ownProp`, `strictString`, `nonEmptyString`, `finiteNumber`, `integerInRange`, `enumOf`, `booleanField`, `stringArray`).
  - Migrate ad-hoc boundary checks, prototype-key `in`/bracket lookups, raw `JSON.parse`, and unguarded numeric checks across `workspace.ts`, `routes.ts`, and `projection.ts`.
  - Keep `isRecord` + `ownProp` for host/Cordis class instances and proxies (`agent`, `session`, `observed`, `wdService`, `admission`, `error`); reserve `plainObject` for JSON/wire data.
  - Preserve every HTTP status code, error code, error redaction, lint directive (`no-silent-error-collapse`), and mutant anchor (`M18`, `M29`, `M30`, `M46`, `M47`, `M55`).
  - Migrate all 9 unique tests out of the retiring round8-cockpit-truth suite into their domain suites and remove it from `ROUND_TEST_ALLOWLIST`.
- Non-Goals:
  - Splitting large files, changing `read.ts` or `value.ts`, changing `packages/bizsim-pack/package.json` `exports` or deps, or altering client rendering.

## Decisions

1. **Prototype-safe `plainObject` and `ownProp`**: `plainObject` accepts only `typeof value === 'object' && value !== null && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null)`; `ownProp` uses `Object.hasOwn(obj, key)` so `toString`, `constructor`, `valueOf`, and `__proto__` never leak through.
2. **Closed discriminated result `DecodeResult<T>`**: `{ ok: true; value: T } | { ok: false; path: string; code: string; message: string }` — zero throws, zero `ReadResult` duplication, and caller-side redaction stays preserved because callers keep their coded HTTP/domain refusal messages.
3. **Zero `node:*` imports and zero cycles**: `decode.ts` imports nothing from `src/lib/` (or only pure helpers if needed — zero imports keeps it a pure leaf module), guaranteeing `tests/contracts/module-surface.spec.ts` Tarjan SCC passes cleanly.
4. **Domain-faithful test retirement**: all 9 tests from round8-cockpit-truth move into `cockpit.e2e.ts` (3), `cockpit-process.spec.ts` (2), `cockpit-cases.e2e.ts` (2), `cockpit-charts-whatif.spec.ts` (1), and `cockpit-surface.spec.ts` (1).

## UI/UX Contract

No UI/UX layout, styling, copy, or client slot changes; `routes.ts` and `projection.ts` preserve identical HTTP/JSON shapes and coded error contracts for existing clients (only tightening malformed/prototype-key/non-finite rejection).

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `decode.ts` (`plainObject`/`ownProp`/`strictString`/`nonEmptyString`/`finiteNumber`/`integerInRange`/`enumOf`/`booleanField`/`stringArray`) | `undefined`/`null` → `{ ok: false, path, code, message }`; `ownProp` missing/inherited → `undefined` | `Date`/`Map`/array/class instance → `plainObject` fail; `NaN`/`±Infinity` → `finiteNumber` fail; float/out-of-range → `integerInRange` fail; whitespace → `nonEmptyString` fail; bad element → `stringArray` fail at `${path}[i]` | legacy run without `run_schema_version`/`simulation` stays compatible in `projection.ts`; `isRecord` retained for host/Cordis instances | `Object.create(null)` & own falsy values (`0`, `''`, `false`) pass; `Object.prototype` keys (`toString`, `constructor`, `__proto__`) refused by `ownProp` and `enumOf` | stateless pure functions; identical across sessions | deterministic; valid payload passes immediately on retry |

## Alternatives

- Re-creating a second `ReadResult` in `decode.ts`: rejected because `src/lib/read.ts` already owns disk/JSON-read failure classes (`ok | absent | escaped | corrupt | unreadable`).
- Using `plainObject` for Cordis/host objects (`agent`, `session`, `admission`, `Error`): rejected because real class instances and proxies do not have `Object.prototype`.
- Adding `zod`/`valibot`: rejected by `R-003` (zero runtime npm deps in `packages/bizsim-pack`).
- Promote to openspec/rejected/: no (local implementation aligned with existing `R-003` and `R-030`)

## Risks / Trade-offs

- Accidentally rejecting mixed-type `casesRoute` `paths` rows or leaking raw `decode.ts` messages into redacted HTTP errors: mitigated by keeping `casesRoute` per-item error mapping and keeping all existing HTTP error codes/redaction clauses unchanged.
- Shifting `checks/mutants/run.ts` anchors (`M18`, `M29`, `M46`, `M47`, `M55`): mitigated by preserving those blocks verbatim and running `pnpm test:mutants -- --changed-since HEAD`.

## Migration Plan

none
