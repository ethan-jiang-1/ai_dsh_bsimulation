# Design

## Context

- Touched plane: host HTTP write-route JSON parser in `packages/bizsim-pack/src/cockpit/routes.ts` (`seam: protocol`).
- Checked rejected: none: checked cockpit domain R-037 through R-046 (read-only UI, single entry, no portal/transpile/global-home)

## Goals / Non-Goals

- Goals: Enforce strict JSON-object validation with `isRecord(payload)` in `readPostJsonObject()`, eliminating silent coercion of arrays to `{}`.
- Non-Goals: Changing route auth, workspace containment, or client copy.

## Decisions

1. **Single `isRecord` predicate**: Replace `if (!payload || typeof payload !== 'object') { ... } return isRecord(payload) ? payload : {}` with `if (!isRecord(payload)) { send(res, 400, { error: 'expected a JSON object' }); return null } return payload`.
2. **Input-space matrix test**: Cover `[]`, `[1, 2]`, `null`, `"str"`, `42`, `true` (all returning 400 `{ error: 'expected a JSON object' }`) and `{}` (passing JSON-object validation and hitting route-specific validation) across all three callers of `readPostJsonObject`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `readPostJsonObject` | empty body -> existing `readJsonBody` behavior | invalid JSON / `[]` / `[1, 2]` / `null` / `"str"` / `42` / `true` -> `400 { error: 'expected a JSON object' }` | n/a | valid plain JSON object `{...}` -> returned as `Record<string, unknown>` | stateless per HTTP request | deterministic |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `readPostJsonObject` | n/a (parses request body) | unreadable/oversized body caught by `readJsonBody` try/catch -> `400` |

## Alternatives

- Checking `Array.isArray(payload)` separately while keeping the ternary: rejected because it leaves two predicates and a dead fallback branch.
- Promote to openspec/rejected/: no (local bug fix removing a coercive `typeof` fallback)

## Risks / Trade-offs

- None for valid clients; non-object JSON arrays now fail fast with HTTP 400 instead of misleading missing-field errors.

## Migration Plan

none (zero schema or profile impact).
