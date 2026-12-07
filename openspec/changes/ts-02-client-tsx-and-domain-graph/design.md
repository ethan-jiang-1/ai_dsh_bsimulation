# Design

## Context

- Checked rejected: `R-037`, `R-038`, `R-039`, `R-040`, `R-041`, `R-042`, `R-043`, `R-044`, `R-045`, `R-046` (`cockpit`), `R-001`, `R-003` (`platform`), `R-030`, `R-049`, `R-052`, `R-053` (`repo`).

## Goals / Non-Goals

- Goals:
  - Establish a zero-`node:*` shared projection/enum/error-code layer compiled by both `tsconfig.host.json` and `tsconfig.client.json`.
  - Upgrade `tools/build/client.mjs` to bundle `packages/bizsim-pack/src/client/` TSX + CSS Modules with `lightningcss`, injecting `<style data-plugin="dsh-bizsim-pack">` tags cleanly cleaned on HMR `dispose()`.
  - Eliminate all `20` cross-layer/sibling edges and `4` cycles recorded in `checks/quality/client-domain-graph.baseline.json` via strict 3-layer topology (`contract/` <- `<domain>/` <- assembly).
  - Delete former `react.mjs`, eliminate manual `createElement` and `var`, extract `45.2 KiB` inline CSS to external stylesheets/modules, retire former `dsh-client-bridge.d.ts` (see `docs/reference/surface-redirects.md`), and retire the 400-line cliff in `tests/contracts/client-modules.spec.mjs`.
  - Split former `dsh-whole-client.vitest.ts` into modular suites + `tests/helpers/whole-client-harness.ts`, wire Vitest 4 `@vitest/coverage-v8` client coverage into `checks/test/run.mjs`, and rewire the `10` client mutants to Vitest.
- Non-Goals:
  - No behavioral changes to cockpit views, endpoints, or bilingual copy (`--conforms-to` `cockpit/ui` + `cockpit/projection`).
  - No edits to `vendor/dsh/` (`R-001`), no runtime dependencies in `packages/bizsim-pack/package.json` (`R-003`), and no `behaviorDigest` or `packages/bizsim-pack/package.json` `files`/`exports` cutover (Issue 3B).

## Decisions

1. **Shared core placement & compilation**: Put isomorphic constants/DTO types (`Projection`, case readiness, decision options, error codes, formatting/what-if calculations as applicable) under `packages/bizsim-pack/src/` shared module imported cleanly by both host (`packages/bizsim-pack/tsconfig.host.json`) and client (`packages/bizsim-pack/tsconfig.client.json`). No `node:*` imports allowed.
2. **Client CSS extraction preserving stable host & DSH selectors**:
   - Component-scoped studio/card styles compile via `lightningcss` CSS Modules (`*.module.css`), returning typed class maps while injecting tagged `<style data-plugin="dsh-bizsim-pack" data-plugin-css="...">`.
   - Host DOM overrides (`.dsh-*` / `[data-composer-dock]`, plus selector hooks asserted by `probes/e2e/dom-replay.mjs` and `dsh-whole-client` such as `.bsim-sens-val`, `.bsim-v7-card`, etc.) reside in `surface.css?inline` / dedicated `*.css` loaded into the same `<style data-plugin="dsh-bizsim-pack">` lifecycle so CSS rule fidelity, HMR cleanup (`document.querySelectorAll('style[data-plugin="dsh-bizsim-pack"]').forEach(...)`), and `M44`/`M45` invariants remain exact.
3. **3-layer client DAG**:
   - **Layer 0 (`contract/`)**: `constants`, bilingual dictionaries, shared styles/primitives/DSH primitives adapter, pure domain helpers (`async-guard`, `cases`, `view-model`, `viewer-tabs`, `what-if-calc`, `style`), state stores (`store`, `studio-store`, `settings`, `settings-sync`), and shared cross-surface coordinators (`helpers`, `viewer-lock`, `intake-actions`, `actions`, plus shared pure labels extracted from settings/brief/process). Note `contract/` modules may import from earlier `contract/` modules strictly acyclically (resolving `helpers <-> primitives` and `helpers <-> intake-actions <-> view-model` cycles!).
   - **Layer 1 (`<domain>/`)**: Orthogonal feature folders (`decision`, `cases`, `process`, `settings`, `ambient`, `expert`, `intake`, `doc-actions`) importing ONLY from `contract/` and shared libraries, never from sibling `<domain>/` folders (`verify-client-domain-graph` zero edges, zero cycles).
   - **Layer 2 (Assembly root)**: `cockpit-hub`, `enhancements`, `registration` (`apply`), and slim `index.ts` exporting ONLY `{ apply, inject }`. Cross-domain slots (`Cases` rendering read-only `DecisionView` preview) are injected as React render props or components at the Layer 2 assembly boundary!
4. **Vitest 4 migration for Client contracts + coverage**:
   - Route client unit/contract `.spec.tsx`/`.spec.ts` suites importing `'vitest'` through root `vitest.config.ts` inside `checks/test/run.mjs` (`--coverage` uses `@vitest/coverage-v8` writing client LCOV so `posttest:coverage:client` checks every migrated `.ts`/`.tsx` client module continuously via `baseline-guard`!).
   - Isolate `TestClient` / `RemoteMock` / in-memory host fetch harness into `tests/helpers/whole-client-harness.ts` and split former `dsh-whole-client.vitest.ts` into orthogonal domain suites `tests/contracts/dsh-whole-client-*.vitest.ts` (`retiring` former `whole-client.vitest.config.ts`).

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | Unchanged `--conforms-to` behavior: groups workspaces, corrupt/stale disabling, read-only open | Same `Brief` + `AskOptions` (`!readonly` gating, `not_ready` cue, `DecisionView` embed) | Identical multi-column layout, SVG Tornado/Spectrum, HoverCard provenance, draft What-If reset | Same `ProcessTab` phase/gate/child subagent stream & loading/error truthfulness | Identical native composer preservation, `conversation.blocks` lock on blank viewers, Quickstart 4-guard strip & intake import |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `@deepseek-ai/dsh-client-ui-primitives` / `react/jsx-runtime` | Bundler leaves `PLATFORM_MODULES` external to loader `require` | `TestClient.start` + live loader provide `react`, `react/jsx-runtime`, and host primitives; styles cleanup cleanly on Cordis dispose |

- [ ] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [ ] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [ ] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [ ] Keyboard Enter / Escape focus retention verified

## Alternatives

- Keep manual `createElement` + `shell.mjs` inline CSS + 400L line cap: rejected because inline CSS bypasses lint/formatting and the 400L cliff forced shallow splits while allowing 20 cross-layer edges and 4 cycles.
- Promote to openspec/rejected/: no (all rules fit existing R-037..R-046 and docs/engineering/code-discipline.md)

## Risks / Trade-offs

- Switching from hand-rolled React stubs (`elementReact` / `hookedReact`) to real `react/jsx-runtime` + React rendering in Vitest jsdom can reveal subtle render/hook assumptions in legacy spec tests; mitigated by validating both in Vitest jsdom whole-client runtime AND real Chrome `pnpm test:page`.
- Reorganizing `src/client/surfaces/<name>.mjs` -> `src/client/<domain>/<name>.tsx` alters file paths in `checks/quality/coverage-baseline.json` and `checks/quality/complexity-budget.json`; handled via `checks/quality/baseline-guard.mjs` stem continuity + strictly non-increasing budgets.

## Migration Plan

none
