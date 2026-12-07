# src — code map (read one group, not the tree)

> Read when: you need to place a change in the pack's host half or libraries.

Runtime distribution compiles into gitignored `lib/` (`pnpm build:pack`). During
source work, start at the smallest entry that owns the behavior, then follow its imports;
do not read all of `src/`.

| Start here | When |
|---|---|
| `index.ts` | host half: present receipts, HITL answerer, web egress, cockpit route mount |
| `lib/state.mjs` + `lib/check.mjs` | run state, transitions, gate registry |
| `lib/posture.mjs` | the `## Run posture` table: enums, parse, compass summary |
| `lib/run-settings.mjs` | workspace default settings (`runs/_run-settings.json`): defaults, validate, atomic write |
| `scripts/bsim/cli.mjs` | product CLI; commands orchestrate, `lib/` owns logic |
| [scripts/bsim/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/scripts/bsim/README.md) | which file owns a given `bsim` verb (the verb is not always the file name) |
| [`client/README`](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/src/client/README.md) (`client/**/*.{ts,tsx}`) | the client module graph (3-layer contract/domains/registration + CSS modules); `../lib/client.js` is compiled by `pnpm build:pack` (or `pnpm build:client`) via `rolldown` |
| `cockpit/projection.mjs` | read-only case projection for the two UI surfaces |
| `cockpit/new-case.mjs` | host entry that creates a case under the configured root and runs `initRun` |

## lib — pure Node modules

| Group | Modules | Owns |
|---|---|---|
| `run` | `state.mjs`, `check.mjs`, `init.mjs`, `ingest.mjs`, `ingest-zip.mjs`, `ingest-ooxml.mjs`, `ingest-pdf.mjs`, `ledger.mjs`, `decisions.mjs`, `digest.mjs`, `posture.mjs`, `run-settings.mjs`, `paths.mjs`, `workspace.mjs`, `setup-record.mjs`, `navigation.mjs`, `run-question.mjs` | phases, one writer, decisions, init, intake ingest & OOXML/PDF extraction, the posture table, workspace default settings, canonical paths, workspace/run-set resolution, deployment record read, `CURRENT.md` and the route-aware entry skill |
| `gates` | `gates/*.mjs` (one file per gate) | the run-gate checks; registry is `check.mjs` |
| `case` | `pack-id.mjs`, `compat.mjs`, `case-create.mjs`, `case-ops.mjs`, `case-adopt.mjs`, `case-export.mjs`, `case-tar.mjs`, `case-archive.mjs` | pack identity, accept/migrate, shared case-input rules, shared case operation skeletons, staged adopt, export/import, archive |
| `delivery` | `publish.mjs`, `brief.mjs` (public facade), `brief-core.mjs`, `brief-readiness.mjs`, `brief-render.mjs`, `pack.mjs`, `manual.mjs` | FINAL/publish readiness, brief schema/validation, derived readiness, rendering, one-page pack, run-manual drift |
| `evidence` | `session-log.mjs`, `trace.mjs`, `present-receipt.mjs`, `trajectory-diagnose.mjs` | log adapter, derived TRACE, portable receipt, read-only multi-role trajectory & `/export` ZIP diagnosis |
| `method` | `research.mjs`, `calc.mjs`, `document.mjs`, `md.mjs`, `read.mjs`, `write.mjs`, `value.mjs` | approved research, formula registry, the artifact grammar parser, structural queries over it, the `exists`/`read` pair, the shared `G17`–`G20` atomic/transactional write channel, the shared `isRecord`/`stableStringify` |

`gates/` is the only subdirectory: a gate is one file because each is an
independently testable red/green contract. Do not add a module for a helper that
one file uses twice.

## Other halves

| Dir | Role |
|---|---|
| `shared/` | `contracts.ts` (enums, error codes, DTOs), `what-if.ts` (isomorphic calculator formulas & unit validators); zero `node:*` imports |
| `cockpit/` | `projection.mjs` (read model), `routes.mjs` (nine routes: four read-only + four write + settings), `cases.mjs`, `process.mjs`, `studio.mjs`, `basis-counts.mjs` |
| `hitl/` | `answers.mjs` (run-scoped H0 answers), `egress.mjs` (restricted/secret source guard) |
| `host/` | `receipts.mjs` (host half writes `logs/present.jsonl`), `session-link.mjs` (auto-links a `session/created` event through the bsim writer), `workspace.mjs` (resolves and binds the session's run bundle), `default-workspace.mjs` (fresh-home `default-bsim-workspace` bootstrap and idempotent registration via `workspaceRegistry`), `credentials.mjs` (boot-time credential inheritance from the user's default home; missing-only, never boot-blocking), `trace-log.mjs` (DSH-native `ctx.logger('bizsim:...')` trace emitter, redacted rotating `ctx.logger.exporter()` sink to `$DSH_HOME/logs/bizsim-host.jsonl`, and read-only finalized tool-result runtime smell observer) |

`../lib/client.js` is the single prebuilt loader wrapper; its source map and UI
rules live in [client/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/src/client/README.md) and
[cockpit](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/architecture/cockpit.md). The module exports are pinned by
[tests/contracts/module-surface.spec.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/module-surface.spec.mjs); the map is checked for completeness by
[tests/contracts/doc-structure.spec.mjs](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/doc-structure.spec.mjs).

## See also

- The layering: [overview](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/architecture/overview.md)
- The dev loop: [dev-loop](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/engineering/dev-loop.md)
- The CLI verb map: [scripts/bsim/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/scripts/bsim/README.md)
- Tests by face: [tests/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/README.md)
