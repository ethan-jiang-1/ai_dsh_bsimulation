# Design

## Context

- Plane: deterministic software / tooling plane (`seam: tooling`).
- Checked rejected: none: `probes/e2e/` tooling changes and `AGENTS.md` prose tightening do not reopen any rejected route.

## Goals / Non-Goals

- Goal: Replace blind sleeps in `probes/e2e/{session,page-replay,cockpit-shot}.ts` with one shared `waitForCondition` helper in `probes/e2e/cdp-harness.ts`, fix 7 runtime-breaking TS annotations inside `cockpit-shot.ts` browser JS strings, and trim `AGENTS.md` below `7600B`.
- Non-Goal: Zero changes to `vendor/dsh/` or product runtime code under `packages/bizsim-pack/src/`.

## Decisions

1. **Single reusable helper in `cdp-harness.ts`**: `waitForCondition<T>` evaluates `check()` immediately before sleeping, enforces `pollMs >= 10` (default `50`), treats only `false | null | undefined` as pending, fails fast on thrown errors unless `retryOnThrow: true`, and wraps `diagnostics?.()` in `try/catch` so diagnostic failures never mask the timeout error.
2. **Preserve existing probe contracts**: Every probe keeps its exact CLI options, report fields, and downstream error strings while replacing blind sleeps with DOM/state readiness predicates (e.g., composer mount, picker menu items, workspace chip match, sidebar `treeitem`, right-sidebar open, BizSim tab chip & segmented tabs, Decision surface, Cases marker, token URL, CDP page target).
3. **Eliminate embedded TS syntax inside browser strings**: All 7 `const sleep = (ms: number): Promise<void> => ...` snippets in `cockpit-shot.ts` are removed entirely by moving polling to the Node-side `waitForCondition` loop.
4. **Pure compression on `AGENTS.md`**: Remove verbose filler words only, preserving all entry links, commands, `"Isolated dev home"`, `"Portable by default"`, `"Vendor is strictly read-only"`, and `pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore`.

## Alternatives

- Keep per-probe inline `while` loops: rejected because it duplicates timeout formatting and lets blind sleeps creep back.
- Promote to openspec/rejected/: no (local E2E tooling hardening with direct regression test)

## Risks / Trade-offs

- Shorter `pollMs` increases CDP evaluate traffic slightly during transitions, offset by exiting immediately on readiness instead of waiting full fixed sleeps.
- `cockpit-shot.ts` retains one documented `await sleep(80)` between Escape keystrokes to allow stacked popover close animations to settle.

## Migration Plan

none
