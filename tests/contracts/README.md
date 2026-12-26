# tests/contracts — what ships, and what the docs promise

> Read when: you are changing the pack, the install surface, the cockpit
> documents, the distribution contract, or a README fact that a test repeats.

Contract `.spec.ts` suites, one subject each, all in the spec lane: in-process,
no child process, no model, no browser; the whole-client `.vitest.ts` suites are
listed at the end of the table. They assert the **written and shipped
contract** — the pack's assembled surface, the install and distribution
promises, the cockpit documents, the authority carriers, and the traceability
tables. They are not policy tests for the maintenance tools; those live in
[tests/checks](../checks/README.md).

`checks-layout.spec.ts` is the one conformance guard for the test tree itself:
it keeps [tests/checks](../checks/README.md) subject-grouped. It lives here
because it asserts a written layout contract, not a gate's behavior; the gate
policy suites stay under `tests/checks/`.

| Suite | Proves |
|---|---|
| `agent-preset-default.spec.ts` | the bundle sets a `lead` agent-preset base (`agent-preset-registry`) and disables `ui-agent-preset` while user overrides win |
| `archive-authority.spec.ts` | a live page cites a decision, not an archived card, as the reason |
| `authority.spec.ts` | authority carriers describe the pinned submodule, not a tracked copy |
| `checks-layout.spec.ts` | the `tests/checks/` tree is subject-grouped and its map is complete |
| `carrier-consistency.spec.ts` | every phase is advance-reachable from a shipped skill and every gate template heading matches its gate constant |
| `client-harness.spec.ts` | every client contract suite imports the shared harness |
| `client-modules.spec.ts` | `client.js` is the fresh build of the module graph |
| `client-route-resolution.spec.ts` | all `src/client/**/*.{ts,tsx}` and built `client.js` use document-relative `bizsim/*` routes (TS AST guard + negative control + prefix-stripping reverse proxy test) |
| `client-strict-context-matrix.spec.ts` | a strict Cordis context (un-injected service property reads throw) keeps `resumePendingCaseInChat` reading `conversation` through `ctx.get` and inserting the draft |
| `code-view-default.spec.ts` | the bundle defaults `ui-settings.enabled` to `false` and disables `ui-permission` while keeping `ui-open-in-app` and overrides |
| `cockpit-client.spec.ts` | the pack declares its client bundle, package edges, bilingual dictionaries, canonical enum completeness, AST hardcoded-English UI literal guard, ambient slots, and dispose cleanup |
| `cockpit-client-store.spec.ts` | client projection store polling, session-binding, latest-wins race guards, and FINAL links |
| `cockpit-client-interactions.spec.ts` | `openCase`/`createNewCase` error fallbacks, `ui-primitives` delegation, `CockpitHub` tabs, optional `commandUi`/`shortcuts`, and popovers |
| `cockpit-ui-failure.spec.ts` | BUG-711: a refused document click stays visible, and the brief banner separates read failures from content-gate errors |
| `cockpit-client-surfaces.spec.ts` | `Brief`/`DecisionView`/`ProcessTab`/`SettingsTab` rendering fallbacks, read-only viewer guards, narrow doc actions, and helper branches |
| `cockpit-documents.spec.ts` | the brief, decision and process documents render without a fetch or a model |
| `cockpit-expert-onboarding.spec.ts` | `tool.call.toolview`, 4-guard `QuickstartDock`, path-scoped `CaseDocActions`, and H1/H2 Brief highlight |
| `cockpit-intake-concierge.spec.ts` | `hero.subtitle`, `ImportFolderEntry` -> `/bizsim/intake/import`, reactive Executive Concierge cues, blank historical viewer handoff, and Lead 3-path intake triage |
| `cockpit-cases-client.spec.ts` | the Cases home refetches on a list revision and keeps its rows on a failed refresh |
| `cockpit-async-interleaving.spec.ts` | the four client async surfaces share one latest-wins/generation controller |
| `cockpit-charts-whatif.spec.ts` | strict scalar `parseEffect`, narrow-pane sensitivity CSS containment, and `what-if-calc` parity/zero-divisor bounds |
| `cockpit-first-screen.spec.ts` | the first screen keeps the unified intake statement ([R-039](../../openspec/rejected/cockpit.md#r-039)) in both locales |
| `cockpit-settings-client.spec.ts` | the composer entry records the active locale through the browser route |
| `cockpit-shell.spec.ts` | the cockpit shell fills the pane and owns its scroll |
| `cockpit-state-honesty.spec.ts` | a blocked case shows the block reason and offers no decision options; a legacy case is labelled; a not-ready run says it waits on a human |
| `cockpit-studio.spec.ts` | `detail=studio` projection, `what-if-calc.ts` formula isomorphism, and Decision Studio components |
| `cockpit-surface-parity.spec.ts` | cross-surface real-React parity & structural ARIA accessibility (`assertAccessibleMarkup`) oracle over canonical disk cases (`Cases`, `Brief`, `Decision Studio`, `Process`) in `zh` and `en` |
| `cockpit-wire-narrowing.spec.ts` | the zero-dependency client JSON guards accept their documented wire shapes and make malformed responses land in the existing store error path |
| `cockpit-surface.spec.ts` | `askOptions` lists every option with recommended and recorded flags |
| `cockpit-view-model.spec.ts` | closed 4-state `SessionMode` capability matrix, single `deriveCaseViewModel`, and `createLatestAction` latest-wins/timeout/fault paths |
| `data-card.spec.ts` | every card table carries the ten per-fact columns |
| `defensive-coverage.spec.ts` | host and CLI fail-closed guards reject malformed inputs and degraded filesystem states |
| `defensive-coverage-client.spec.ts` | client fail-closed branches: actions/dock/turn-card edge paths, primitives/studio fallbacks, viewer-tabs storage, subagent unavailable state, and legacy confidence formatting |
| `distribution-contract.spec.ts` | guide 68 names the six distribution axes with an owner each |
| `doc-contract.spec.ts` | every documented `--gate` list equals the gate registry |
| `doc-structure.spec.ts` | docs page shape, read-when, See also, the lib/helper maps, and inline test paths |
| `docs-truth.spec.ts` | the shipped docs name real paths, commands, counts, and the one artifact form |
| `dsh-bundle-composition.spec.ts` | `cordis.patch.yml` composes over real upstream DSH bundles via `applyEntryPatches` with zero unmatched ids |
| `dsh-client-contracts.spec.ts` | every `dshIcon`, `PRIMITIVES` access, DSH client service call/arity, recursive `SlotMap` slot signature, and host `Config` schema matches real `vendor/dsh` contracts |
| `dsh-host-contracts.spec.ts` | TS compiler host contract checks compile live host `.ts` modules directly against real `vendor/dsh` `.d.ts` shapes (`PreToolDecision`, `WebRoute`, `WebServer`, `WorkingDirectoryService`, `WorkspaceController`, `InspectorService`) and enforce optional-only `inspector` access |
| `dsh-loader-composition.spec.ts` | the `bizsim-hitl-answerer` row boots through the real Loader from a `cordis.yml`: its `Config` reaches the workspace leaf and the host log, and a wrong-typed or unknown key fails the load |
| `dsh-plugin-lifecycle.spec.ts` | shipped client and host entries mount into real DSH `SlotRegistry` / Cordis `Context` and clean up completely on HMR dispose |
| `host-exports.spec.ts` | the host module keeps `name`/`Config`/`apply` with no default export and survives `unwrapExports`; the `Config` predicate rejects a wrong type, an unknown key, a path leaf, and a non-string log dir |
| `locale-copy-truth.spec.ts` | every rendered sentence is one template and the clock speaks the copy's language |
| `preset-instruction-truth.spec.ts` | the model-visible preset text offers only the routes and skills the CLI actually ships |
| `dsh-slot-runtime.vitest.ts` | in-memory `SlotTestRuntime` + live `registerCockpitRoutes` HTTP adapter (`in-memory-host-fetch.mjs`), HTTP 400 fail-closed UI checks, and multi-property `fast-check` route/state invariants (`pnpm test:client:whole`) |
| `dsh-whole-client-assembly.vitest.ts` | whole-client DSH `webApp` + BizSim assembly (`pnpm test:client:whole`, Vitest + `jsdom` + `RemoteMock`): 66-plugin mount, disabled chrome rows, live `locale` switch, `Cases` nav, closed-world slots, `denied-access` mode, clean dispose |
| `dsh-whole-client-cases.vitest.ts` | whole-client BizSim cases & viewer reuse lifecycle (`pnpm test:client:whole`): workspace archive/delete guards, search/filter/sort, error banners, preview routing (`brief` vs `Studio`), `installViewerReuseGuard` |
| `dsh-whole-client-intake-expert.vitest.ts` | whole-client BizSim intake & expert panel (`pnpm test:client:whole`): `QuickstartDock`, `HeroOptionsEntry`, `ExpertPanel` / `ExpertToolCard`, workspace file preview |
| `dsh-whole-client-settings-locale.vitest.ts` | whole-client BizSim settings & 8-locale sync (`pnpm test:client:whole`): `SettingsEntry` unpersisted drafts/rollback, `/pace` pre-hydration, cold-cache single-field writes, `SHIPPED_LOCALE_IDS` coverage |
| `dsh-whole-client-decision.vitest.ts` | whole-client BizSim decision studio, `/bizsim` commands & real-seam flows (`pnpm test:client:whole`): `WhatIfLab` switch, `openCockpitTab`, `ExpertToolCard`, readonly composer lock, `fast-check` state fuzzing |
| `dsh-whole-client-reconnect.vitest.ts` | whole-client Brief reconnect binding state machine (`pnpm test:client:whole`): `idle` blank sessions, 3× failure `failed` recovery banner, `wsConnected` `false -> true` auto-rebind, manual re-link & Cases shortcut, `restricted`/`blocked` recovery truth |
| `engine-range-authority.spec.ts` | the distribution spec and the shipped manifest name the same engine range |
| `executive-language.spec.ts` | the five presets carry the case-language rule |
| `extension-catalog.spec.ts` | `what-if` formulas/labels share one source, generated catalog matches live sources with zero drift, and customization SOPs are reachable in 2 hops |
| `kickoff-briefing.spec.ts` | the start skill and communication reference open with a ≤12-line five-stage briefing before the first card, ban internal words, and count phase briefs as n/5 |
| `lead-reading-surface.spec.ts` | the case manual keeps the Lead's reads inside the case (pack code is not a reading surface) and points a missing field at the gate message |
| `stage-spine.spec.ts` | the progress strip derives the five stages from phase, run type, and review progress, says whether the human is needed, and the Basis has one Chinese word |
| `install-surface.spec.ts` | the README opens its install section with the three host commands |
| `launch-order.spec.ts` | the dev launcher performs only the native DSH order |
| `locale-default.spec.ts` | the bundle sets a Chinese locale base that a profile or user preference overrides |
| `manual-shape.spec.ts` | the generated manual carries the ten install sections |
| `module-surface.spec.ts` | the pack's public module surface matches its declared map |
| `owner-pair-parity.spec.ts` | host/client formula owners share one strict-numeric corpus; navigation and phase-gate owners share one versioned gate list across run types and phases |
| `presets.spec.ts` | only the Lead has the web tool face |
| `profile-patch-writer.spec.ts` | exactly one module writes the user profile patch |
| `readme-facts.spec.ts` | the root README repeats the release version, tarball and DSH range |
| `readme-manual-commands.spec.ts` | every README command resolves to a real package script |
| `session-trace.spec.ts` | the session trace fixture exposes preset, persona, tool face, assistant and turn end |
| `situation-engine.spec.ts` | pure 3-axis `deriveCaseSituation()`, `store.ts` `syncStale` action freeze / `no-run` eviction, and expanded `projectionFingerprint` |
| `spec-trace.spec.ts` | every requirement has exactly one proof row |
| `state-truthful-types.spec.ts` | state-truthful type unions, one shared `assertNever`, `BIZSIM_ERROR_CODES`-owned web codes, `getHostService` validation, and the `ArtifactSink` error-class split |
| `capability-guide.spec.ts` | the capability guide exists with its six blocks, stays 1:1 with `openspec/specs/`, and is reachable from the entry chain |
| `stale-phrases.spec.ts` | live carriers do not repeat retired phrases |
| `surface.spec.ts` | the recorded surface matches the pack the tarball ships |
| `template-skill-gate-conformance.spec.ts` | shipped run templates (`ASSESSMENT`, `panel`, `PEV-A`, `CANDIDATE`, `PEV-C`, `FINAL`) pass real `runGate(...)` and `SKILL.md` required columns/paths/order match live gate contracts |
| `tool-parity.spec.ts` | closed-set model-visible tool-plugin parity across all 5 presets (`lead`, `analyst`, `critic`, `panelist`, `validator`) and `cordis.patch.yml`, rejecting leaked upstream 0.2.2 tools |
| `transcript-detail-default.spec.ts` | the bundle sets a compact work-details base that a profile or user preference overrides |

## See also

- Which suite proves which requirement: [docs/reference/spec-trace.md](../../docs/reference/spec-trace.md)
- The lane grammar: [docs/engineering/testing.md](../../docs/engineering/testing.md)
- The policy lane: [tests/checks](../checks/README.md)
