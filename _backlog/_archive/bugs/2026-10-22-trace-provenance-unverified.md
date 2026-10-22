# BUG-004: the trace gate cannot tell whose session it is

> 严重级别: P1 | 发现: 2026-10-22 | 状态: 已修
> 修复: 2026-10-22-acceptance-satisfiable follow-up (0-change)

## 症状

Two run bundles point at one DSH session and both pass `--gate trace`:

```text
runs/sample-2        session-<redacted>  PASS trace
runs/acme-ai-cost session-<redacted>  PASS trace
```

The single log lives under
`runtime/harness-home/sessions/--...-runs-sample-2--/session-<redacted>/`, and
its first event carries `"cwd": "…/runs/sample-2"`. `acme-ai-cost` has no
session of its own.

## 根因

`src/lib/gates/trace.mjs:27-40` asserts only that *some* readable log carries a
`lead` preset, the BizSim persona, an assistant message, a `turn/end`, and the
three tool names. It never compares the log's workspace with `runDir`.
`bsim session` (`src/lib/trace.mjs:8-17`) likewise accepts any id.

The log's `session` event exposes `cwd` and `id`, so the check can be exact.

## 修好判据

- The gate fails when the log's `session.cwd` does not resolve to the run
  directory, and names both paths.
- `bsim session` refuses an id whose log is missing or bound to another
  workspace (or requires an explicit `--force` that records why).
- A fixture test covers mismatch, missing log, and match.
- Existing bundles are re-linked or labelled as invalid evidence.

## 修复关联

- 0-change edit landed with `acceptance-satisfiable` follow-up (2026-10-22)
- proof: `tests/lib/trace.test.mjs` rejects a session bound to another directory
  and accepts one bound to this run; `bsim session` refuses a foreign log; the
  real `runs/acme-ai-cost` link is now refused.
