# Design

## Context

- Touched DSH plugin plane(s): deterministic software plane (`brief.tsx`, `dossier-sections.tsx`, `trajectory-diagnose.ts`, `probes/eval/`).
- Checked rejected: `R-001` (read-only `vendor/dsh/`), `R-037` (read-only cockpit), `R-042` (bilingual dictionaries, zero hardcoded copy/colors), `R-046` (no real Chrome inside `pnpm test`), `R-049` (change cap <= 2 capabilities), `R-054` (reuse native `probes/eval`, never gate releases on `n=1`).

## Goals / Non-Goals

- Goals:
  - Replace silent `bindAttemptsRef` exhaustion in `brief.tsx` with explicit `BindState = 'idle' | 'binding' | 'bound' | 'failed'`, automatic reset/rebind when `wsConnected` transitions `false → true`, and calm `BindFailedBanner` recovery controls (`relink` and `openCases`).
  - Suppress `<AskOptions>` in `dossier-sections.tsx` when `p.ask?.hitl?.type === 'blocked' || p.legacy`.
  - Add allowlisted, deduplicated `outside-case-read` (`T-035`) and `zh`-only Lead `tool-desc-language-drift` (`T-036`) to `trajectory-diagnose.ts` with known-bad v4 session fixtures.
  - Add 3 high-risk headless L3.5 eval cases under `probes/eval/cases/` passing `pnpm probe:eval -- --self-check` (`29/29`).
- Non-Goals:
  - No `vendor/dsh/` edits, no browser WS inside `probes/eval`, no synthetic replacement for `T-027` live model recordings or `T-023` human L4 walkthrough.

## Decisions

- **Explicit `BindState` machine (`brief.tsx`)**: Keep `idle` strictly for legitimate blank/unmatched sessions (zero error banner). Transition to `failed` only after 3 consecutive network/HTTP failures on matched-case lookup/entry (`/bizsim/cases` or `/bizsim/session/enter`). Hoist `useConnectionConnected()` above the effect and reset retry state whenever connection flips `false → true`.
- **Single-layer `AskOptions` guard (`dossier-sections.tsx`)**: Keep Issue `06`'s boundary/critical-open block intact while gating `<AskOptions>` on `!(p.ask?.hitl?.type === 'blocked' || p.legacy)`.
- **Allowlisted & deduplicated `outside-case-read` (`T-035`)**: Allow the bound case directory, `<workspace>/runs/_inbox-*`, `<workspace>/runs/_run-settings.json`, `$DSH_HOME/attachments/`, shipped pack reference docs, and shell `BSIM_CLI_INVOCATION_RE` invocations; suppress double-reporting when `source-tree-fishing` or `host-home-fishing` already flags the call.
- **Scoped `tool-desc-language-drift` (`T-036`)**: Evaluate only when `state.language === 'zh'` on Lead sessions so English-locale runs and worker logs never trigger false drift alerts.
- **Headless L3.5 slices (`probes/eval/cases/`)**: Reuse existing `probes/eval` schema and `gold.actions` harness (`initialIteration`, `restrictedSource`, `coverageRows`) rather than introducing any parallel eval framework.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| `blank_intake` | unchanged | `idle` (no error banner) | unchanged | unchanged | unchanged |
| `ready` | unchanged | `bound` (normal dossier) | unchanged | unchanged | unchanged |
| `not_ready+HITL` (`blocked`) | unchanged | `bound` (`<AskOptions>` hidden when `blocked`) | unchanged | unchanged | unchanged |
| `legacy` | unchanged | `bound` (`<AskOptions>` hidden when `legacy`) | unchanged | unchanged | unchanged |
| `error` (3× bind fail) | unchanged | `failed` (`BindFailedBanner`: relink + Cases) | unchanged | unchanged | unchanged |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `connection` service via `useConnectionConnected()` | `packages/bizsim-pack/src/client/contract/store.ts` | Optional service observed safely via `ctx.get('connection')`; transitions `false -> true` trigger reset/rebind |
| `conversation.blocks` / whole-client harness | `tests/contracts/dsh-whole-client-reconnect.vitest.ts` | Exercises real client plugin mount, disconnect/reconnect transition, and `blocked`/`restricted` recovery |

- [x] Failure & degraded error paths (3× HTTP/network failure, missing `onOpenCases`) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (generation ref / retry reset on `relink` and `false -> true` reconnect)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap (uses existing compact banner/button primitives)
- [x] Keyboard Enter / Escape focus retention verified (`<button>` controls with native focus handling)

## Alternatives

- Keep silent `bindAttemptsRef` exit — lost because transient disconnects leave matched sessions stranded on a blank panel until manual reload.
- Put browser WS reconnect checks into `probes/eval` — rejected because `probes/eval` is strictly headless (`R-046`, `R-054`).
- Promote to openspec/rejected/: no (reuses existing R-001, R-046, R-049, R-054)

## Risks / Trade-offs

- Low: `outside-case-read` could false-positive on legitimate pack/CLI reads; mitigated by explicit allowlist, `BSIM_CLI_INVOCATION_RE` exemption, and dedupe against existing fishing smells.
- Honest open boundaries: `T-027` still waits for a signed-in model recording projected via `tools/evidence/project-session.ts`; `T-023` stays strictly human-executed L4 walkthrough.

## Migration Plan

none
