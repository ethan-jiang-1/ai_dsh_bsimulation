# Design

## Context

- Deterministic software plane (`packages/bizsim-pack/src/` and `scripts/bsim/commands/`).
- Checked rejected: none (checked `openspec/rejected/` — read routes keep `auth: 'anonymous'` per `docs/architecture/cockpit.md:225-244`; no rejected route applies to disposal cleanup, error `.code` properties, catch logging, or additive TS guards).

## Goals / Non-Goals

- Goals: eliminate stale `admitConnection` closures on `connection` disposal; remove `rawMessage` regex cascades in four cockpit routes via `codedError` + lookup tables; reduce `emptyCatch` from `59` to `<= 46` and ratchet `document-debt.baseline.json` downward; add additive narrowed `RunState` types and guards adopted in runtime code.
- Non-Goals: changing error `.message` prose asserted by CLI e2e tests, altering public HTTP error codes (`invalid-workspace`, `accept-pack-refused`), touching `vendor/dsh`, or modifying `coverage-baseline.json` (Wave 3b).

## Decisions

1. Wrap `admitConnection` assignment inside `connectionChild.effect(() => { ... return () => { admitConnection = undefined } }, 'bizsim: connection admission')` so Cordis unmounts the closure synchronously when `connection` or `connection.authentication` is disposed, and `callerRefusal` fails closed with `401` rather than calling a stale reference.
2. Centralize `codedError(code, message)` in `packages/bizsim-pack/src/lib/value.ts` next to `errorCodeOf`, preserving every existing `.message` verbatim while attaching stable `.code` tags across `case-create.ts`, `workspace.ts`, `pack-accept.ts`, `new-case.ts`, and `workspaceOfRequest`. Replace regex cascades in `routes.ts` with `mappedMessage(table, code)` using `Object.prototype.hasOwnProperty.call`.
3. Count corrupt JSONL lines in `projection-enrichment.ts` and report once per file through `noteContentError(errors, ...)` (content error, not `readErrors`, so `finalIsFile` and `receiptCount` remain unaffected). Log caught anomalies via `logHost` in `host/workspace.ts` and handle non-expected errors explicitly in `doctor.ts`, `migrate.ts`, and `start.ts`. Update `document-only.test.ts` to read the baseline file dynamically instead of hardcoding `59`.
4. Add additive `PostBasisPhase`, `PostBasisRunState`, `ClosedRunState`, `BlockedRunState`, `isPostBasisRunState`, `isClosedRunState`, and `isBlockedRunState` to `packages/bizsim-pack/src/lib/state.ts`, consuming them in `publish.ts` and `projection-enrichment.ts`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `admitConnection` disposal | `undefined` -> `callerRefusal` checks `ctx.get('connection')` -> `401` | non-record / missing `admit` -> throws caught as `503` | disposed `connection` clears closure -> `401`, no stale call | re-provided `connection` re-runs `effect` and admits | applies uniformly across sessions | re-mount restores admission cleanly |
| `codedError` route lookup | missing `code` -> falls back to `rawMessage` / generic refusal | unknown `code` or `__proto__` -> `hasOwnProperty` returns `undefined` | legacy `symlink-runs` / `runs-not-directory` / `dsh-default-workspace` preserved | new internal `.code` keys map to exact portable messages | stateless per HTTP request | deterministic per call |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `document-debt.baseline.json` `emptyCatch` ratchet | symlink refused by `document-only.ts` & `baseline-guard.ts` | corrupt JSON / non-int rejected strictly |

## Alternatives

- Promote to openspec/rejected/: no (local implementation cleanup enforcing existing host disposal, structured error, and observability conventions)

## Risks / Trade-offs

- Logging warnings via `logHost` on unreadable sibling bundles or missing optional services is silent when no Cordis logger is attached and emits structured warnings when attached.
- Recording corrupt `logs/present.jsonl` lines in `errors.gateErrors` surfaces previously silent corruption while preserving `publish.receiptCount` (BUG-1043).

## Migration Plan

none
