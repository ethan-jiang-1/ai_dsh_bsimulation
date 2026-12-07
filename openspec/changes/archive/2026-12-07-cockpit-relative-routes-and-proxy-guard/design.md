# Design

## Context

- Deterministic software plane (`packages/bizsim-pack/src/client/**` -> bundled `packages/bizsim-pack/client/client.js`).
- Checked rejected: R-037, R-038, R-039, R-040, R-041, R-042, R-043, R-044, R-045, R-046 (`openspec/rejected/cockpit.md` checked via `pnpm openspec:rejected --domain cockpit`; none violated — all reads stay read-only via host routes, bundle stays Rolldown ESM, zero Chrome inside `pnpm test`).

## Goals / Non-Goals

- Goals:
  - Replace all 17 root-absolute `'/bizsim/...'` request targets and link `href` literals in `packages/bizsim-pack/src/client/**` with document-relative `'bizsim/...'` strings matching DSH 0.2.2 `vendor/dsh/scripts/verify-client-route-resolution.ts`.
  - Rebuild `packages/bizsim-pack/client/client.js` cleanly via `pnpm build:client`.
  - Lock the invariant permanently with a TypeScript AST scanner + negative control + real HTTP prefix-stripping reverse proxy test in `tests/contracts/client-route-resolution.spec.mjs`.
- Non-Goals:
  - Do not change host-side `ctx.webServer.register({ path: '/bizsim/...' })` paths (DSH host route keys stay root-absolute by design).
  - Do not read `window.location` to reconstruct URL bases (forbidden by DSH's `location-base` rule).

## Decisions

1. **Pure document-relative route literals (`bizsim/...`)**: Matches `vendor/dsh/scripts/verify-client-route-resolution.ts` (`write the route document-relative`). Under `/` it resolves to `/bizsim/...`; under `/ui/` it resolves to `/ui/bizsim/...` so any prefix-stripping reverse proxy forwards cleanly to host `/bizsim/...`.
2. **Real TypeScript AST guard + loopback prefix proxy (`tests/contracts/client-route-resolution.spec.mjs`)**: Reuses `typescript` already installed in `vendor/dsh/node_modules` (zero new dependencies) to inspect every `fetch`, `Request`, `EventSource`, `WebSocket`, `URL`, `href`/`src`, and route-builder literal across `packages/bizsim-pack/src/client/**/*.mjs` plus built `client/client.js`, paired with a real loopback HTTP upstream + `/ui/` prefix-stripping proxy test.

## UI/UX Contract

| Session / Projection State | CaseCard | Brief | Decision Studio | Process | Composer / Lock |
|---|---|---|---|---|---|
| blank_intake / ready / not_ready+HITL / legacy / error | Fetches `bizsim/cases` and `bizsim/workspace/default` via document-relative routes across all states | Fetches `bizsim/projection`, `bizsim/cases`, `bizsim/session/enter`, `bizsim/final` via document-relative routes without altering visual states | Fetches `bizsim/projection?…&detail=studio` via `projectionUrl()` document-relative route without altering charts/What-If | Fetches `bizsim/projection?…&detail=process` via `projectionUrl()` document-relative route preserving degraded banners | Fetches `bizsim/run-settings`, `bizsim/workspace`, `bizsim/intake/import`, `bizsim/session/enter` via document-relative routes preserving readonly viewer lock |

| Real vendor/dsh Seam Checked | Package / Export / Event Verified | Runtime Assumption Confirmed |
|---|---|---|
| `verify-client-route-resolution.ts` + `prefix-proxy.ts` | Document-relative request targets (`bizsim/*`) without `location` base reconstruction | Browser resolves `bizsim/*` against `document.baseURI` under both `/` and `/ui/` |
| `dsh-client-test-runtime` + `webApp` 66-plugin roster | `TestClient.start` + `RemoteMock` + `dsh-bizsim-pack` | All 27 whole-client journeys pass identically with document-relative routes |

- [x] Failure & degraded error paths (500 / missing workspace / unavailable) verified without unhandled rejection
- [x] Rapid double-click / race concurrency guarded (latest-wins / cancel token / timeout recovery)
- [x] 390x820 + 1280x800 zero horizontal overflow & pairwise zero button overlap
- [x] Keyboard Enter / Escape focus retention verified

## Alternatives

- Reconstructing `new URL('bizsim/...', window.location.href)` — rejected because DSH's own `verify-client-route-resolution.ts` explicitly forbids reading `location` (`location-base` rule); plain document-relative strings use `document.baseURI` natively.
- Promote to openspec/rejected/: no (local client route convention already enforced by `tests/contracts/client-route-resolution.spec.mjs`; no rejected-route promotion needed)

## Risks / Trade-offs

- Client test fetch stubs that matched exact leading-slash `'/bizsim/...'` needed updating to `'bizsim/...'`; host-side route tests (`tests/lib/cockpit/**`, `dsh-plugin-lifecycle.spec.mjs`) keep `/bizsim/...` untouched.

## Migration Plan

none
