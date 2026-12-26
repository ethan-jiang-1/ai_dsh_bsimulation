# Proposal: cockpit-post-json-array-rejection

## Why

`readPostJsonObject()` in `packages/bizsim-pack/src/cockpit/routes.ts` checks `if (!payload || typeof payload !== 'object')` and then falls back to `isRecord(payload) ? payload : {}`. JSON arrays (`[]`, `[1, 2]`) pass `typeof payload === 'object'` and are silently coerced to `{}` instead of returning HTTP `400` `{ error: 'expected a JSON object' }`.

## 可观察断言

- 入口: `POST /bizsim/cases/new`, `POST /bizsim/session/enter`, `POST /bizsim/case/accept-pack`
- 看到: Sending JSON `[]`, `[1, 2]`, `null`, `"str"`, `42`, or `true` returns HTTP `400` with `{ error: 'expected a JSON object' }`; sending `{}` continues past JSON-object validation into route field validation.
- 反例: With the old `typeof` guard and `isRecord(payload) ? payload : {}` coercion, `[]` and `[1, 2]` bypass the JSON-object check and hit route-level missing-field errors instead.

## What Changes

- Replace the split `typeof` guard + coercive ternary in `readPostJsonObject()` (`packages/bizsim-pack/src/cockpit/routes.ts`) with a single `if (!isRecord(payload)) { send(res, 400, { error: 'expected a JSON object' }); return null } return payload`.
- Add an input-space matrix regression test in `tests/lib/cockpit/routes-adversarial.spec.ts` covering `[]`, `[1, 2]`, `null`, `"str"`, `42`, `true`, and `{}` across `/bizsim/cases/new`, `/bizsim/session/enter`, and `/bizsim/case/accept-pack`.
- 明确不做：不修改认证/工作区边界逻辑，不改客户端 UI，不改动 `vendor/dsh/`。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- none

## Impact

- Owner files: `packages/bizsim-pack/src/cockpit/routes.ts`, `tests/lib/cockpit/routes-adversarial.spec.ts`
- Compatibility: Valid JSON objects (including `{}`) are unaffected; non-object JSON values return `400 { error: 'expected a JSON object' }`.
- Acceptance: `pnpm build:pack && pnpm test:spec && pnpm test:e2e`, `pnpm backlog:prove-red`, and independent read-only subagent review.

## Decomposition

- source_issue: `BUG-1208-cockpit-post-json-array-coerced-to-empty-object`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: Single contract bug in `readPostJsonObject()`.
- not_split_because: One 4-line production fix and one input-space matrix test cover all callers.
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/src/cockpit/routes.ts`
- seam: protocol
- bounded question: Do all `readPostJsonObject` POST routes reject non-record JSON payloads (arrays, primitives, null) with HTTP 400 `{ error: 'expected a JSON object' }`?
- adjacent contracts: `cockpit/projection::Write routes require the host's authenticated caller`
- evidence seam: `tests/lib/cockpit/routes-adversarial.spec.ts`
- not in scope: `/bizsim/run-settings` (already uses its own `isRecord` guard), client UI, auth admission seam
- triggered policies: `openspec/policies/simple-reliable-control.md`

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `packages/bizsim-pack/src/cockpit/routes.ts`
- discovery entry: `POST /bizsim/cases/new`, `/bizsim/session/enter`, `/bizsim/case/accept-pack`
- earliest capture layer: `tests/lib/cockpit/routes-adversarial.spec.ts`
