# Design

## Context

- Owner: `packages/bizsim-pack/src/cockpit/routes.mjs` (`isRenderableRun` in `src/lib/read.mjs`, documented in `docs/architecture/cockpit.md`).
- Write-route boundary already enforced: `callerRefusal` auth (`BUG-339`/`368`), `assertWorkspace` (`BUG-383`/`406`), `lstatOrNull` (`BUG-380`), and `enterSession` containment (`BUG-379`).
- Remaining gap: read routes accept any local absolute `isRunDir` directory without a written root-set contract or threat model.

## Goals / Non-Goals

- Goal: Codify the actual localhost single-user read root-set contract in `docs/architecture/cockpit.md` and `openspec/specs/cockpit/projection/spec.md`, backed by explicit boundary tests.
- Non-Goal: Restrict read routes to the DSH workspace registry, which would break standalone CLI runs and single-run sessions outside registered workspaces.

## Decisions

- Keep `isRunDir` (absolute directory + contained `state.json` and `RUN_RECORD.md`) as the read-route acceptance predicate under a documented localhost single-user threat model (loopback host, no multi-tenant isolation, `G17`/`G18` containment on every artifact read, and strict auth + workspace/session containment on all write routes).

## Alternatives

- Restrict read routes to registered DSH workspaces + active session run: rejected because standalone CLI single-run sessions and local bookmarks outside the registry rely on direct `?run=<abs>` reads, and DSH's localhost model is single-user rather than multi-tenant.

## Risks / Trade-offs

- Assumes the DSH HTTP server remains bound to the single local user's loopback interface (enforced by DSH host).

## Migration Plan

- none
