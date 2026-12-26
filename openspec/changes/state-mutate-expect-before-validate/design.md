# Design

## Context

- Touched plane: core `state.json` atomic writer in `packages/bizsim-pack/src/lib/state.ts` (`seam: state`).
- Checked rejected: R-019

## Goals / Non-Goals

- Goals: Check `options.expect(state)` strictly before `mutate(next)` and `validateState(next)`, and collapse `mutateState` into a thin delegation to `mutateStateWithAudit` so both share one single transaction owner.
- Non-Goals: Changing lock semantics, pack-compatibility refusal order, or `staleMessage` strings supplied by callers.

## Decisions

1. **Precondition before mutation**: Immediately after `readState(runDir)` and `assertAgentPackCompat(runDir, state, options)` in `mutateStateWithAudit`, check `if (typeof options.expect === 'function' && !options.expect(state))` and throw `options.staleMessage ?? \`run state changed since it was read (revision ${state.revision}); reread and retry\``.
2. **Single transaction owner**: Replace `mutateState`'s duplicated `withLock` / `readState` / `assertAgentPackCompat` / `expect` / `mutate` / `validateState` / `deriveCompass` / `writeTransaction` body with `return mutateStateWithAudit(runDir, mutate, options)`.

## Guard Decision Table

| Guard | 缺省 | malformed | 旧版本或旧身份 | 新身份 | 同 session & 新 session | 失败后重试 |
|---|---|---|---|---|---|---|
| `mutateStateWithAudit` `options.expect` | `expect` omitted -> mutates & validates normally | non-function `expect` ignored (matches prior `typeof === 'function'`) | pack mismatch caught earlier by `assertAgentPackCompat` | `expect(state) === false` -> throws stale error before `mutate` (0 calls) and before `validateState`; disk unchanged | lock-serialized across writers | caller rereads fresh revision and retries |
| `mutateState` | delegates straight to `mutateStateWithAudit` | same | same | same | same | same |

| Governance guard | symlink | 不可读输入 |
|---|---|---|
| `mutateStateWithAudit` | handled by `withLock` / `readState` / `writeTransaction` (unchanged) | `readState` throws before `expect` / `mutate` |

## Alternatives

- Reordering `options.expect` in `mutateStateWithAudit` while keeping `mutateState`'s duplicate loop: rejected because duplicate transaction loops are exactly what caused the drift.
- Promote to openspec/rejected/: no (local bug fix enforcing existing R-019 single-writer invariant)

## Risks / Trade-offs

- Default stale message when `options.staleMessage` is omitted becomes `run state changed since it was read (revision ${state.revision}); reread and retry` (matches `mutateState`'s existing message; `lifecycle.ts` and `publish.ts` supply explicit `staleMessage` and are unaffected).

## Migration Plan

none (zero schema or profile impact).
