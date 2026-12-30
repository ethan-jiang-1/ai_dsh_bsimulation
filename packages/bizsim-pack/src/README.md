# src — code map (read one group, not the tree)

> Read when: you need to place a change in the pack's host half or libraries.

Runtime distribution compiles into gitignored `lib/` (`pnpm build:pack`). During
source work, start at the smallest entry that owns the behavior, then follow its imports;
do not read all of `src/`.

| Start here | When |
|---|---|
| `index.ts` | host half: present receipts, HITL answerer, web egress, cockpit route mount |
| `lib/state.ts` + `lib/check.ts` | run state, transitions, gate registry |
| `lib/posture.ts` | the `## Run posture` table: enums, parse, compass summary |
| `lib/run-settings.ts` | workspace default settings (`runs/_run-settings.json`): defaults, validate, atomic write |
| `scripts/bsim/cli.mjs` | product CLI; commands orchestrate, `lib/` owns logic |
| [scripts/bsim/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/scripts/bsim/README.md) | which file owns a given `bsim` verb (the verb is not always the file name) |
| [`client/README`](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/src/client/README.md) (`client/**/*.{ts,tsx}`) | the client module graph (3-layer contract/domains/registration + CSS modules); `../lib/client.js` is compiled by `pnpm build:pack` (or `pnpm build:client`) via `rolldown` |
| `cockpit/projection.ts` | read-only case projection for the two UI surfaces |
| `cockpit/new-case.ts` | host entry that creates a case under the configured root and runs `initRun` |

## lib — pure Node modules

| Group | Modules | Owns |
|---|---|---|
| `run` | `state.ts`, `state-core.ts`, `check.ts`, `init.ts`, `ingest.ts`, `ingest-zip.ts`, `ingest-ooxml.ts`, `ingest-pdf.ts`, `ledger.ts`, `decisions.ts`, `digest.ts`, `posture.ts`, `run-settings.ts`, `paths.ts`, `workspace.ts`, `setup-record.ts`, `navigation.ts`, `run-question.ts`, `iteration-diff.ts`, `method-set.ts` | phases, one writer, pure state core (`state-core.ts` without `navigation.ts`), decisions, init, intake ingest & OOXML/PDF extraction, the posture table, workspace default settings, canonical paths, workspace/run-set resolution, deployment record read, `CURRENT.md`, route-aware entry skill, read-only cross-iteration diff, and pre-authorization `bsim method set` |
| `gates` | `gates/*.ts` (one file per gate), `gate-hints.ts` | the run-gate checks (registry is `check.ts`) and constant-derived `bizsim_check` repair hints (`T-034`) |
| `case` | `pack-id.ts`, `pack-accept.ts`, `compat.ts`, `case-create.ts`, `case-ops.ts`, `case-adopt.ts`, `case-export.ts`, `case-tar.ts`, `case-archive.ts` | pack identity, accept/migrate/shim recovery, shared case-input rules, shared case operation skeletons, staged adopt, export/import, archive |
| `delivery` | `publish.ts`, `brief.ts` (public facade), `brief-core.ts`, `brief-crosscheck.ts`, `brief-readiness.ts`, `brief-render.ts`, `pack.ts`, `manual.ts` | FINAL/publish readiness, brief schema/validation, v13 four-way brief cross-check & `--sync-facts`, derived readiness, rendering, one-page pack, run-manual drift |
| `evidence` | `session-log.ts`, `trace.ts`, `trace-read.ts`, `present-receipt.ts`, `ask-receipt.ts`, `subagent-receipt.ts`, `tamper-audit.ts`, `tool-trace-rules.ts`, `trajectory-diagnose.ts` | log adapter, derived TRACE, pure read-only trace/child-session readers (`trace-read.ts`), portable present receipt, v14+ dual-source human ask receipt, strict zero-dependency subagent receipt schema/validator, shared write/shell tamper audit (`VALIDATE.md` & `panel/verdicts/*.json`), pure tool-trace fishing/target rules (`tool-trace-rules.ts`), read-only multi-role trajectory & `/export` ZIP diagnosis |
| `method` | `research.ts`, `calc.ts`, `basis-render.ts`, `scenario-render.ts`, `scaffold.ts`, `panel-render.ts`, `document.ts`, `md.ts`, `read.ts`, `write.ts`, `value.ts`, `decode.ts`, `shell.ts`, `parse-budget.ts` | approved research, formula registry and calc admission, Basis/scenario/scaffold/panel Markdown projections, the artifact grammar parser, structural queries over it, the `exists`/`read` pair, the shared `G17`–`G20` atomic/transactional write channel, the shared `isRecord`/`stableStringify`, zero-dependency boundary field decoders (`decode.ts`), the one shell statement/target reader the host fence and the PEV gate share, and the shared byte/step parser budget primitive |

`gates/` and `methods/` are the only subdirectories: a gate is one file because each is an
independently testable red/green contract, and `methods/` holds one file per registered simulation method.
Do not add a module for a helper that one file uses twice.

## Other halves

| Dir | Role |
|---|---|
| `shared/` | `artifact-schemas.ts` (single declarative registry of all 30 persisted JSON/JSONL/Host artifact schemas), `contracts.ts` (enums, error codes, DTOs), `executive-brief-export.ts` (pure bilingual `one_pager`/`board_memo`/`full_pack` executive exporter with HTML/hash/enum scrubbing and 4-item verification footer), `ingest-contract.ts` (ingest readability signals, notices, and Coverage matching), `what-if.ts` (isomorphic calculator formulas & unit validators), `shared/methods/` (`primitives.ts`, `manifests.generated.ts`, `types.ts`, `what-if.ts`, `what-if-causal.ts`, `multi-period-cashflow.ts`, `funnel-cohort.ts`, `inventory-working-capital.ts`, `pricing-channel-mix.ts`, `registry.ts`: isomorphic simulation method engines, metadata & declaration validators); zero `node:*` imports |
| `methods-specs/` | `<engine-id>/ENGINE.md` single sources of truth (YAML frontmatter + modeling SOP) compiled by `tools/build/method-manifests.ts` into `shared/methods/manifests.generated.ts` and `lib/methods/guides.generated.ts` |
| `lib/methods/` | `types.ts`, `method-kit.ts`, `guides.generated.ts`, `studio-helpers.ts`, `run-calc.ts`, `what-if.ts`, `what-if-causal-node.ts`, `multi-period-cashflow.ts`, `funnel-cohort.ts`, `inventory-working-capital.ts`, `pricing-channel-mix.ts`, `registry.ts` (open-closed `NodeSimulationMethod` v2 runtime, locked write-back calculation runner shared by `bsim calc` & `ctx.bizsim`, `scenario`/`structure` gate dispatch, Markdown/Studio/panel/brief/diff adapters, and `explain` registry) |
| `cockpit/` | `projection.ts` (read model), `projection-enrichment.ts` (v9 middle-state collectors), `routes.ts` (twelve routes: six read-only + five write + settings), `cases.ts`, `process.ts`, `studio.ts`, `specimen.ts` (fail-closed read-only bundled specimen resolver, list catalog & 5-method projection), `basis-counts.ts` |
| `hitl/` | `answers.ts` (run-scoped H0 answers), `egress.ts` (restricted/secret source & shell ParseGap guard), `role-guard.ts` (monotonic `ctx.tools.guard()` host executor enforcing ask-timeout, egress, and 5-role read/write boundaries) |
| `host/` | `bizsim-service.ts` (`ctx.provide('bizsim', service)` zero-dependency host service facade with 5-engine manifest/guide queries), `case-anchor.ts` (`installCaseAnchor`, `renderCaseAnchor`, DSH-native dynamic Lead case anchor via `ctx.systemPrompt.context()` `T-012` preserving `method=<id>` under long slugs), `retry-breaker.ts` (`installRetryCircuitBreaker`, non-mutating `tools/result` observe + `ctx.tools.guard()` retry loop circuit breaker), `typed-tools.ts` (`installBizSimTypedTools`, `resolveCallerPreset`, Lead-only `bizsim_calc`/`bizsim_state`/`bizsim_check`/`bizsim_enter_case`/`bizsim_methods` + per-Agent tool-registry visibility & `guard()` `R-014` isolation), `deep-tools.ts` (`bizsim_case` incl. `method_set`, `bizsim_project`, `bizsim_transition` delegating to `bsim` CLI with `shell: false`), `receipts.ts` (host half writes `logs/present.jsonl`), `ask-receipts.ts` (passive dual-path human ask receipts + H0 pre-case buffer), `session-link.ts` (auto-links a `session/created` event through the bsim writer), `workspace.ts` (resolves and binds the session's run bundle), `host-services.ts` (`getHostService` once-validated typed host service access and the narrow service shapes), `default-workspace.ts` (fresh-home `default-bsim-workspace` bootstrap and idempotent registration via `workspaceRegistry`), `credentials.ts` (boot-time credential inheritance from the user's default home; missing-only, never boot-blocking), `trace-log.ts` (DSH-native `ctx.logger('bizsim:...')` trace emitter, redacted rotating `ctx.logger.exporter()` sink to `$DSH_HOME/logs/bizsim-host.jsonl`, and read-only finalized tool-result runtime smell observer) |

`../lib/client.js` is the single prebuilt loader wrapper; its source map and UI
rules live in [client/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/src/client/README.md) and
[cockpit](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/architecture/cockpit.md). The module exports are pinned by
[tests/contracts/module-surface.spec.ts](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/module-surface.spec.ts); the map is checked for completeness by
[tests/contracts/doc-structure.spec.ts](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/contracts/doc-structure.spec.ts).

## See also

- The layering: [overview](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/architecture/overview.md)
- The dev loop: [dev-loop](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/engineering/dev-loop.md)
- The CLI verb map: [scripts/bsim/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/scripts/bsim/README.md)
- Tests by face: [tests/README](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/tests/README.md)
