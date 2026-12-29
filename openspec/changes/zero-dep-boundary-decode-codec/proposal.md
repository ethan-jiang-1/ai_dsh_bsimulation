# Proposal: zero-dep-boundary-decode-codec

## Why

Git fix-churn forensics falsified the hypothesis that file length drives bug rate (`600–999 LOC` had the lowest rate at `11.61 fix/KLOC`). The real non-shell fix magnets — `packages/bizsim-pack/src/cockpit/routes.ts` (40 fixes), `packages/bizsim-pack/src/host/workspace.ts` (39 fixes), and `packages/bizsim-pack/src/cockpit/projection.ts` (31 fixes) — rely on scattered ad-hoc `typeof`, `isRecord`, `in`, and bracket lookups because `packages/bizsim-pack/src/lib/value.ts` lacks `Parse, Don't Validate` boundary decoders. That gap repeatedly produced `loose-value-coercion`, `prototype-key-lookup`, and `error-detail-leak` bugs.

## 可观察断言

- 入口: `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, and `packages/bizsim-pack/src/cockpit/projection.ts` boundary decoding via `packages/bizsim-pack/src/lib/decode.ts`
- 看到: zero-dep `src/lib/decode.ts` decodes untrusted wire/JSON/in-memory fields deterministically (`plainObject`, `ownProp`, `strictString`, `nonEmptyString`, `finiteNumber`, `integerInRange`, `enumOf`, `booleanField`, `stringArray`, `DecodeResult<T>`) without duplicating `src/lib/read.ts`'s `ReadResult`; the Top 3 non-shell fix magnets use these primitives while keeping existing error codes, HTTP redactions, and host-instance checks intact; the 9 unique tests from the retiring round8-cockpit-truth suite live in their domain suites and leave `ROUND_TEST_ALLOWLIST`
- 反例: passing `Object.prototype` inherited keys (`toString`, `constructor`, `__proto__`), `NaN`/`Infinity`, non-object payloads (`[]`, `null`, `Date`), or invalid enum values fails closed deterministically; `tests/contracts/module-surface.spec.ts` remains acyclic

## What Changes

- Add zero-dependency `packages/bizsim-pack/src/lib/decode.ts` (no `node:*` imports, no third-party deps `R-003`, complementing `src/lib/read.ts` and `src/lib/value.ts` with zero duplication).
- Migrate boundary field decoding and own-property lookups in `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, and `packages/bizsim-pack/src/cockpit/projection.ts` to `src/lib/decode.ts` (and `parseJsonObject` from `read.ts` where raw `JSON.parse` remained), preserving `isRecord` for host/Cordis class instances and preserving all mutant anchors (`M18`, `M29`, `M46`, `M47`, `M55`).
- Add `tests/lib/method/decode.spec.ts` (RED→GREEN public-seam unit tests for all combinators).
- Migrate all 9 unique tests from the retiring round8-cockpit-truth suite into `tests/lib/cockpit/cockpit.e2e.ts`, `tests/lib/cockpit/cockpit-process.spec.ts`, `tests/lib/cockpit/cockpit-cases.e2e.ts`, `tests/contracts/cockpit-charts-whatif.spec.ts`, and `tests/contracts/cockpit-surface.spec.ts`; remove it from `checks/gates/hygiene.ts` (`ROUND_TEST_ALLOWLIST` -1); update `packages/bizsim-pack/src/README.md` and `tests/lib/README.md`.
- 明确不做：不新增第三方运行时依赖（`R-003`）；不复制或重写 `packages/bizsim-pack/src/lib/read.ts` 的 `ReadResult`；不顺手拆分大文件；不改写二进制解析器（`ingest-pdf.ts` / `ingest-ooxml.ts`）；不改 `vendor/dsh`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/lib/decode.ts`, `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`, `checks/gates/hygiene.ts`
- Compatibility: existing HTTP status codes, error codes, redactions, and host/Cordis instance handling remain preserved; `packages/bizsim-pack/package.json` stays untouched.
- Acceptance: Issue 2 AC1–AC5 (`tests/lib/method/decode.spec.ts`, `tests/contracts/module-surface.spec.ts`, `verify:closeout`, `test:mutants -- --changed-since HEAD`, independent dual-axis review).

## Decomposition

- source_issue: `2026-12-29-round4-boundary-decode-codec`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one shared zero-dep boundary decoder landed together with its first 3 real consumers avoids speculative unused abstraction and verifies acyclicity immediately
- not_split_because: adding `decode.ts` without migrating `workspace.ts`/`routes.ts`/`projection.ts` would leave an unexercised abstraction
- landing_order: 1/1 after Track 1 archive

## Change Focus

- primary owner: `packages/bizsim-pack/src/lib/decode.ts`
- seam: protocol
- bounded question: Do the shared zero-dep field decoders eliminate ad-hoc coercion and prototype-key leaks across `workspace.ts`, `routes.ts`, and `projection.ts` while preserving every existing contract, mutant anchor, and acyclic layering rule?
- adjacent contracts: `R-003` (zero deps), `R-024`/`R-025`, `R-030`, `R-063` (`roundN-*` subtraction), `tests/contracts/module-surface.spec.ts`
- evidence seam: `tests/lib/method/decode.spec.ts` + `pack` closeout lane (`verify --strict-warnings` + `test:spec` + `test:e2e` + UI checks as routed)
- not in scope: `vendor/dsh`, `packages/bizsim-pack/package.json`, `read.ts` (`M30`), `ingest-pdf.ts`, `ingest-ooxml.ts`, file splitting
- triggered policies: none

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/lib/decode.ts`
- discovery entry: `packages/bizsim-pack/src/host/workspace.ts`, `packages/bizsim-pack/src/cockpit/routes.ts`, `packages/bizsim-pack/src/cockpit/projection.ts`
- earliest capture layer: L0 (`tests/lib/method/decode.spec.ts`)
