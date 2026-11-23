# Design

## Context

Sibling client modules (`settings.mjs` and `store.mjs`) guard `response.json().catch(...)` on error responses so HTML/plain-text proxy errors report `HTTP <status>`. `actions.mjs` lacked that guard in three places across `openCase` and `createNewCase`.

## Goals / Non-Goals

- Goals: share one `readHttpError(response)` helper in `actions.mjs` that safely parses optional JSON `{ error }` payloads with `HTTP <status>` fallback, and rebuild `client.js`.
- Non-Goals: no change to 2xx JSON handling or request payloads.

## Decisions

- Extract `readHttpError(response)` returning `response.json().catch(() => null).then((body) => { throw new Error(body && body.error ? body.error : 'HTTP ' + response.status); })` and call it on `!response.ok` in all 3 `fetch` branches.

## Alternatives

- `none: shared helper removes three copies of the error parsing chain`.

## Risks / Trade-offs

- Zero risk for 2xx responses or `{ error }` JSON error responses; bundle updated via `pnpm build:client`.

## Migration Plan

- Rebuild `packages/bizsim-pack/src/client/client.js` with `pnpm build:client`.
