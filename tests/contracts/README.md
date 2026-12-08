# tests/contracts — what ships, and what the docs promise

> Read when: you are changing the pack, the install surface, the cockpit
> documents, the distribution contract, or a README fact that a test repeats.

Fifty-six `.spec.mjs` suites, one subject each, all in the spec lane: in-process,
no child process, no model, no browser. They assert the **written and shipped
contract** — the pack's assembled surface, the install and distribution
promises, the cockpit documents, the authority carriers, and the traceability
tables. They are not policy tests for the maintenance tools; those live in
[tests/checks](../checks/README.md).

`checks-layout.spec.mjs` is the one conformance guard for the test tree itself:
it keeps [tests/checks](../checks/README.md) subject-grouped. It lives here
because it asserts a written layout contract, not a gate's behavior; the gate
policy suites stay under `tests/checks/`.

| Suite | Proves |
|---|---|
| `agent-preset-default.spec.mjs` | the bundle sets a `lead` agent-preset base (`agent-preset-registry`) and disables `ui-agent-preset` while user overrides win |
| `archive-authority.spec.mjs` | a live page cites a decision, not an archived card, as the reason |
| `authority.spec.mjs` | authority carriers describe the pinned submodule, not a tracked copy |
| `checks-layout.spec.mjs` | the `tests/checks/` tree is subject-grouped and its map is complete |
| `carrier-consistency.spec.mjs` | every phase is advance-reachable from a shipped skill and every gate template heading matches its gate constant |
| `client-harness.spec.mjs` | every client contract suite imports the shared harness |
| `client-modules.spec.mjs` | `client.js` is the fresh build of the module graph |
| `client-route-resolution.spec.mjs` | all `src/client/**/*.{ts,tsx}` and built `client.js` use document-relative `bizsim/*` routes (TS AST guard + negative control + prefix-stripping reverse proxy test) |
| `code-view-default.spec.mjs` | the bundle defaults `ui-settings.enabled` to `false` and disables `ui-permission` while keeping `ui-open-in-app` and overrides |
| `cockpit-client.spec.mjs` | the pack declares its client bundle, package edges, bilingual dictionaries, canonical enum completeness, AST hardcoded-English UI literal guard, ambient slots, and dispose cleanup |
| `cockpit-client-store.spec.mjs` | client projection store polling, session-binding, latest-wins race guards, and FINAL links |
| `cockpit-client-interactions.spec.mjs` | `openCase`/`createNewCase` error fallbacks, `ui-primitives` delegation, `CockpitHub` tabs, optional `commandUi`/`shortcuts`, and popovers |
| `cockpit-client-surfaces.spec.mjs` | `Brief`/`DecisionView`/`ProcessTab`/`SettingsTab` rendering fallbacks, read-only viewer guards, narrow doc actions, and helper branches |
| `cockpit-documents.spec.mjs` | the brief, decision and process documents render without a fetch or a model |
| `cockpit-expert-onboarding.spec.mjs` | `tool.call.toolview`, 4-guard `QuickstartDock`, path-scoped `CaseDocActions`, and H1/H2 Brief highlight |
| `cockpit-intake-concierge.spec.mjs` | `hero.subtitle`, `ImportFolderEntry` -> `/bizsim/intake/import`, reactive Executive Concierge cues, blank historical viewer handoff, and Lead 3-path intake triage |
| `cockpit-cases-client.spec.mjs` | the Cases home refetches on a list revision and keeps its rows on a failed refresh |
| `cockpit-async-interleaving.spec.mjs` | the four client async surfaces share one latest-wins/generation controller |
| `cockpit-charts-whatif.spec.mjs` | strict scalar `parseEffect`, narrow-pane sensitivity CSS containment, and `what-if-calc` parity/zero-divisor bounds |
| `cockpit-first-screen.spec.mjs` | the first screen keeps the unified intake statement ([R-039](../../openspec/rejected/cockpit.md#r-039)) in both locales |
| `cockpit-settings-client.spec.mjs` | the composer entry records the active locale through the browser route |
| `cockpit-shell.spec.mjs` | the cockpit shell fills the pane and owns its scroll |
| `cockpit-studio.spec.mjs` | `detail=studio` projection, `what-if-calc.ts` formula isomorphism, and Decision Studio components |
| `cockpit-surface-parity.spec.mjs` | cross-surface real-React parity & structural ARIA accessibility (`assertAccessibleMarkup`) oracle over canonical disk cases (`Cases`, `Brief`, `Decision Studio`, `Process`) in `zh` and `en` |
| `cockpit-surface.spec.mjs` | `askOptions` lists every option with recommended and recorded flags |
| `cockpit-view-model.spec.mjs` | closed 4-state `SessionMode` capability matrix, single `deriveCaseViewModel`, and `createLatestAction` latest-wins/timeout/fault paths |
| `data-card.spec.mjs` | every card table carries the ten per-fact columns |
| `defensive-coverage.spec.mjs` | host and CLI fail-closed guards reject malformed inputs and degraded filesystem states |
| `defensive-coverage-client.spec.ts` | client fail-closed branches: actions/dock/turn-card edge paths, primitives/studio fallbacks, viewer-tabs storage, subagent unavailable state, and legacy confidence formatting |
| `distribution-contract.spec.mjs` | guide 68 names the six distribution axes with an owner each |
| `doc-contract.spec.mjs` | every documented `--gate` list equals the gate registry |
| `doc-structure.spec.mjs` | docs page shape, read-when, See also, the lib/helper maps, and inline test paths |
| `dsh-bundle-composition.spec.mjs` | `cordis.patch.yml` composes over real upstream DSH bundles via `applyEntryPatches` with zero unmatched ids |
| `dsh-client-contracts.spec.mjs` | every `dshIcon`, `PRIMITIVES` access, DSH client service call/arity, recursive `SlotMap` slot signature, and host `Config` schema matches real `vendor/dsh` contracts |
| `dsh-host-contracts.spec.mjs` | TS compiler host contract checks compile live host `.ts` modules directly against real `vendor/dsh` `.d.ts` shapes (`PreToolDecision`, `WebRoute`, `WebServer`, `WorkingDirectoryService`, `WorkspaceController`, `InspectorService`) and enforce optional-only `inspector` access |
| `dsh-loader-composition.spec.mjs` | the `bizsim-hitl-answerer` row boots through the real Loader from a `cordis.yml`: its `Config` reaches the workspace leaf and the host log, and a wrong-typed or unknown key fails the load |
| `dsh-plugin-lifecycle.spec.mjs` | shipped client and host entries mount into real DSH `SlotRegistry` / Cordis `Context` and clean up completely on HMR dispose |
| `host-exports.spec.mjs` | the host module keeps `name`/`Config`/`apply` with no default export and survives `unwrapExports`; the `Config` predicate rejects a wrong type, an unknown key, a path leaf, and a non-string log dir |
| `dsh-slot-runtime.vitest.ts` | in-memory `SlotTestRuntime` + live `registerCockpitRoutes` HTTP adapter (`in-memory-host-fetch.mjs`), HTTP 400 fail-closed UI checks, and multi-property `fast-check` route/state invariants (`pnpm test:client:whole`) |
| `dsh-whole-client-assembly.vitest.ts` | whole-client DSH `webApp` + BizSim assembly (`pnpm test:client:whole`, Vitest + `jsdom` + `RemoteMock`): 66-plugin mount, disabled chrome rows, live `locale` switch, `Cases` nav, closed-world slots, `denied-access` mode, clean dispose |
| `dsh-whole-client-cases.vitest.ts` | whole-client BizSim cases & viewer reuse lifecycle (`pnpm test:client:whole`): workspace archive/delete guards, search/filter/sort, error banners, preview routing (`brief` vs `Studio`), `installViewerReuseGuard` |
| `dsh-whole-client-intake-expert.vitest.ts` | whole-client BizSim intake & expert panel (`pnpm test:client:whole`): `QuickstartDock`, `HeroOptionsEntry`, `ExpertPanel` / `ExpertToolCard`, workspace file preview |
| `dsh-whole-client-settings-locale.vitest.ts` | whole-client BizSim settings & 8-locale sync (`pnpm test:client:whole`): `SettingsEntry` unpersisted drafts/rollback, `/pace` pre-hydration, cold-cache single-field writes, `SHIPPED_LOCALE_IDS` coverage |
| `dsh-whole-client-decision.vitest.ts` | whole-client BizSim decision studio, `/bizsim` commands & real-seam flows (`pnpm test:client:whole`): `WhatIfLab` switch, `openCockpitTab`, `ExpertToolCard`, readonly composer lock, `fast-check` state fuzzing |
| `engine-range-authority.spec.mjs` | the distribution spec and the shipped manifest name the same engine range |
| `executive-language.spec.mjs` | the five presets carry the case-language rule |
| `install-surface.spec.mjs` | the README opens its install section with the three host commands |
| `launch-order.spec.mjs` | the dev launcher performs only the native DSH order |
| `locale-default.spec.mjs` | the bundle sets a Chinese locale base that a profile or user preference overrides |
| `manual-shape.spec.mjs` | the generated manual carries the ten install sections |
| `module-surface.spec.mjs` | the pack's public module surface matches its declared map |
| `presets.spec.mjs` | only the Lead has the web tool face |
| `profile-patch-writer.spec.mjs` | exactly one module writes the user profile patch |
| `readme-facts.spec.mjs` | the root README repeats the release version, tarball and DSH range |
| `readme-manual-commands.spec.mjs` | every README command resolves to a real package script |
| `session-trace.spec.mjs` | the session trace fixture exposes preset, persona, tool face, assistant and turn end |
| `spec-trace.spec.mjs` | every requirement has exactly one proof row |
| `capability-guide.spec.mjs` | the capability guide exists with its six blocks, stays 1:1 with `openspec/specs/`, and is reachable from the entry chain |
| `stale-phrases.spec.mjs` | live carriers do not repeat retired phrases |
| `surface.spec.mjs` | the recorded surface matches the pack the tarball ships |
| `template-skill-gate-conformance.spec.mjs` | shipped run templates (`ASSESSMENT`, `panel`, `PEV-A`, `CANDIDATE`, `PEV-C`, `FINAL`) pass real `runGate(...)` and `SKILL.md` required columns/paths/order match live gate contracts |
| `tool-parity.spec.mjs` | closed-set model-visible tool-plugin parity across all 5 presets (`lead`, `analyst`, `critic`, `panelist`, `validator`) and `cordis.patch.yml`, rejecting leaked upstream 0.2.2 tools |
| `transcript-detail-default.spec.mjs` | the bundle sets a compact work-details base that a profile or user preference overrides |

## See also

- Which suite proves which requirement: [docs/reference/spec-trace.md](../../docs/reference/spec-trace.md)
- The lane grammar: [docs/engineering/testing.md](../../docs/engineering/testing.md)
- The policy lane: [tests/checks](../checks/README.md)
