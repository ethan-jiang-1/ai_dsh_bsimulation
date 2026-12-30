# Spec trace — one proof per requirement

> Read when: you need the test or human review that proves a requirement.

`tests/contracts/spec-trace.spec.ts` keeps this table honest: every requirement
in `openspec/specs/` must have exactly one row, and the named proof must exist.
A `human:` entry is a declared judgment that no keyless test can make; the reason
is required. A `path` :: title proof names an exact `test('...')` title; a
substring or a commented-out title is not proof. Rows are grouped by capability
and follow the spec's requirement order, so a reader can load one capability
block instead of scanning the whole table.

| Capability | Requirement | Proof |
|---|---|---|
| agent/orchestration | Shipped carriers stay aligned with phase and gate contracts | `tests/contracts/carrier-consistency.spec.ts` :: every phase reachable from the state model is reachable from a shipped Lead skill |
| agent/orchestration | Role presets declare isolated tool faces, ordering, and localized framing | `tests/contracts/presets.spec.ts` :: presets define localized descriptions and avoid exposing internal worker presets without clear framing |
| agent/orchestration | Resident prompt and skill catalog surface stays within byte ceilings | `tests/contracts/presets.spec.ts` :: assembled resident prompt surface stays within lead, total patch, and skill catalog byte ceilings |
| agent/orchestration | User-facing run output follows the case delivery language | `tests/contracts/executive-language.spec.ts` :: the five presets carry the case-language output rule |
| agent/orchestration | Phase summaries and human checkpoints follow structured interaction cards | `tests/contracts/carrier-consistency.spec.ts` :: lead carriers and pinned replay schemas enforce five-line phase briefs and single-card human checkpoints |
| agent/orchestration | Lead maintains one durable run goal that yields at human checkpoints | `tests/contracts/carrier-consistency.spec.ts` :: lead preset and pinned replay schemas enforce one durable run goal that yields on pending human checkpoints |
| agent/orchestration | Start skill binds cwd and creates the case from the read BP at H0 | `tests/lib/run/run-settings.spec.ts` :: the start skill sets the working directory before the bind |
| agent/orchestration | Subagent collaboration enforces one-way messaging and role write boundaries | `tests/contracts/carrier-consistency.spec.ts` :: all five presets enforce worker tool isolation, one-way messaging, and validator EXECUTE isolation |
| agent/orchestration | Prompt-named reference files resolve for the phase that reads them | `tests/contracts/presets.spec.ts` :: every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback |
| agent/orchestration | The Lead reads and searches only the workspace, the attachment store, and human-given paths | `tests/lib/evidence/trajectory-diagnose.spec.ts` :: a recorded Lead turn that searches the host home tree is flagged and an attachment and workspace only turn is clean |
| agent/orchestration | Checkpoint asks stay on the preset's bounded timed budget | `tests/contracts/presets.spec.ts` :: the Lead ask tool stays on a finite timed budget and the prompts never pass a per-call timeout |
| agent/orchestration | The Lead opens every simulation with a kickoff briefing before the first decision card | `tests/contracts/kickoff-briefing.spec.ts` :: the start skill opens with a human sentence and a kickoff briefing before the H0 card |
| agent/orchestration | Lead simulation inner-loop typed tools complement shell gates without crossing role isolation | `tests/lib/host/host-typed-tools.spec.ts` :: multi-period-cashflow case executes in real AgentLoop turn via Lead typed tools without touching state.json |
| agent/orchestration | Deterministic bsim projection and scaffold levers automate copy-bound artifacts | `tests/cli/projection-levers.e2e.ts` :: lever 1: bsim basis --seed-sources seeds SRC-1 and manifest blind spots idempotently while preserving prose |
| agent/orchestration | Structured subagent receipts obey a strict zero-dependency schema | `tests/lib/evidence/subagent-receipt.spec.ts` :: validateSubagentReceipt fails closed on missing keys, extra keys, bad JSON, and non-objects |
| agent/orchestration | probe:trajectory diagnoses anchored panelist dispatch prompts read-only | `tests/checks/analyze/trajectory-dispatch-anchoring.test.ts` :: probe:trajectory flags anchored panelist dispatch prompts leaking recommendations or conclusions |
| artifacts/assessment | D-ID rows declare settlement | `tests/lib/gates/did-settlement.e2e.ts` :: a settled D-ID needs evidence_ready and a real reviewer |
| artifacts/assessment | Only settled D-IDs support a conclusion | `tests/lib/gates/did-settlement.e2e.ts` :: a draft D-ID in the core conclusion fails |
| artifacts/basis | Every run owns one Basis ledger | `tests/lib/run/run.spec.ts` :: init creates a structurally valid run |
| artifacts/basis | Basis rows declare role, use, and readiness | `tests/lib/gates/artifact-gates.spec.ts` :: basis gate names an unknown role, materiality, and use_mode instead of silently disabling its critical rules |
| artifacts/basis | Every Basis source has an id and a ledger | `tests/lib/gates/sources.spec.ts` :: SRC-1 is the BP: a drifted sha256, a non-bp kind, or an absent SRC-1 fails the sources gate |
| artifacts/basis | Source readiness and sensitivity are declared | `tests/lib/gates/sources.spec.ts` :: the Markdown Sources view rejects an unknown kind, readiness, or sensitivity, including secret |
| artifacts/basis | Basis rows resolve source ids | `tests/lib/gates/sources.spec.ts` :: an unknown source_ref fails and names the row |
| artifacts/basis | The Basis digest covers the source ledger | `tests/lib/gates/sources.spec.ts` :: a v2 digest ignores a readiness-only flip on a 7-column Sources table |
| artifacts/basis | Basis constraints cite the H0 frame | `tests/lib/gates/frame-binding.spec.ts` :: a constraint and a preference resolve to the H0 frame |
| artifacts/basis | Captured research is a reference-only source until accepted | `tests/lib/method/research.e2e.ts` :: captured research is reference-only until a human accepts it |
| artifacts/basis | bsim basis --write re-projects Sources from sources.json | `tests/cli/projection-levers.e2e.ts` :: lever 1b: bsim basis --write re-projects ## Sources from basis/sources.json (single owner) |
| artifacts/candidate-plan | Candidate plans declare a level and its minimum rows | `tests/lib/gates/candidate-plan.e2e.ts` :: a thin plan, a placeholder owner, and a missing candidate section fail |
| artifacts/decision-brief | FINAL is the sole terminal deliverable | `tests/cli/lifecycle.e2e.ts` :: a compliant quick_review reaches closed |
| artifacts/decision-brief | FINAL cites evidence and a human decision | `tests/lib/gates/artifact-gates.spec.ts` :: final gate requires a real DEC reference and non-empty open gaps |
| artifacts/decision-brief | FINAL outcome matches the disposition | `tests/lib/gates/did-settlement.e2e.ts` :: FINAL outcome cannot contradict the disposition |
| artifacts/decision-brief | FINAL carries a source map and settled judgments | `tests/lib/gates/did-settlement.e2e.ts` :: FINAL key judgments and source map only cite settled D-IDs |
| artifacts/decision-brief | Current cases author DECISION.json as the sole brief source | `tests/lib/gates/brief.e2e.ts` :: the renderer replaces only the region and is idempotent |
| artifacts/decision-brief | The brief carries the required depth by run type | `tests/lib/gates/brief.e2e.ts` :: a complete v9 brief validates for every run type |
| artifacts/decision-brief | Readiness is derived, never authored | `tests/lib/gates/brief.e2e.ts` :: legacy is a schema fact; a v9 run without the brief is not_ready |
| artifacts/decision-brief | The brief gate rejects placeholders and structural escapes | `tests/lib/gates/brief.e2e.ts` :: a missing field is named and a placeholder is rejected |
| artifacts/decision-brief | The region digest covers the rendered inputs | `tests/lib/gates/brief.e2e.ts` :: the gate passes a rendered brief and fails a stale digest |
| artifacts/decision-brief | Brief rendering is deterministic, grammar-safe, and normalized | `tests/lib/gates/brief.e2e.ts` :: brief render avoids double route prefix, contradictory decisions recorded, and verified no-owner noise |
| artifacts/decision-brief | The decision pack renders one page and degrades explicitly | `tests/lib/delivery/pack.e2e.ts` :: the pack renders one page with the appendix and provenance |
| artifacts/decision-brief | The brief writer commits all documents or none | `tests/cli/commands.spec.ts` :: a failed FINAL write leaves ASSESSMENT and DECISION.json unchanged |
| artifacts/expert-panel | Rubric precedes verdicts | `tests/lib/gates/artifact-gates.spec.ts` :: panel gate requires the brief to name Basis and scenario inputs |
| artifacts/expert-panel | Verdicts are independent and structured | `tests/lib/gates/artifact-gates.spec.ts` :: panel needs three distinct lenses, not three files |
| artifacts/expert-panel | The chair preserves dissent | `tests/lib/gates/gates.spec.ts` :: checkPanel accepts Chinese split/dissent consensus phrasing when verdicts differ while still rejecting false unanimity |
| artifacts/scenarios | Scenarios include a base and an alternative | `tests/lib/gates/scenario.spec.ts` :: scenario matrix needs a base, or a base-only reason |
| artifacts/scenarios | Derived metrics are computed, not narrated | `tests/lib/gates/scenario.spec.ts` :: non-SaaS CNY case passes scenario gate honestly without fabricating bogus EUR cac metric |
| artifacts/scenarios | Derived metrics use a registered formula | `tests/lib/method/calc.spec.ts` :: the registered formulas compute their declared values |
| artifacts/scenarios | Deterministic calculator validates numeric Basis inputs | `tests/lib/method/calc.spec.ts` :: computeMetric rejects null, empty string, boolean, and array parameters as not numeric |
| artifacts/scenarios | Multi-period cashflow method computes deterministic trajectories and validates accounting conservation | `tests/lib/method/multi-period-cashflow.spec.ts` :: multi-period-cashflow computes deterministic trajectories, enforces cash conservation and currency parity, and validates scenarios/structure/brief |
| artifacts/scenarios | Simulation methods register isomorphically and declare case method in v12 state | `tests/lib/method/simulation-methods.spec.ts` :: shared and node simulation method registries register what-if, reject duplicate and unknown methods, and preserve v7-v11 read-only compatibility |
| artifacts/scenarios | Funnel-cohort method computes dual-axis acquisition, return loss, and reverse breakeven | `tests/lib/method/funnel-cohort.spec.ts` :: funnel-cohort CLI calc, scenario gate, conditional_refs, panel brief, and reverse_breakeven solved_for_basis_ref |
| artifacts/scenarios | Inventory working-capital and pricing channel-mix methods enforce accounting conservation and closed-form breakeven | `tests/lib/method/inventory-working-capital.spec.ts` :: inventory-working-capital CLI calc and scenario gate pass with duration scalar B-02 (days) and reject tampering |
| artifacts/scenarios | Unified causal What-If v2 engine evaluates dimension-checked acyclic DAGs across four built-in analytical lenses | `tests/lib/method/what-if-causal.spec.ts` :: three cross-industry exploratory BPs run deterministically on the exact same unified causal engine |
| cockpit/decision-ui | Unified right-sidebar tab is read-only, discoverable, and session-local | `tests/contracts/cockpit-client.spec.ts` :: the client registers one unified BizSim tab, left-sidebar Cases hub, and chips |
| cockpit/decision-ui | Decision view and brief surface present evidence, countercase, and HITL cues | `tests/contracts/cockpit-documents.spec.ts` :: the executive brief carries the countercase, gaps, reliability, and the next step |
| cockpit/decision-ui | Decision Desk renders full-lifecycle six-section dossier and coordinates with DSH composerSeat | `tests/contracts/cockpit-surface-parity.spec.ts` :: Decision Desk renders six-section full-lifecycle dossier, preserves middle states under lock, and restores dropped fields |
| cockpit/decision-ui | Evidence and deliverable links surface a refusal and the brief names the error class | `tests/contracts/dsh-whole-client-decision.vitest.ts` :: BUG-711: evidence links surface open failures and the brief banner separates read failures from gate errors |
| cockpit/decision-ui | Decision Studio renders evidence visuals, provenance hover, and read-only What-If | `tests/contracts/cockpit-studio.spec.ts` :: decisionDocument renders SVG tornado, panel matrix, HoverCard(inline,grouped), and draft-only WhatIfLab |
| cockpit/decision-ui | Decision Studio renders a read-only multi-period cashflow lab via STUDIO_LABS | `tests/contracts/cockpit-studio.spec.ts` :: WhatIfLab v2 renders 3 exploratory BPs zero-jargon, full-width in dossier, with open factory slot dispatch |
| cockpit/live-ui | Ambient conversation slots stay read-only, reactive, and silent on non-BizSim sessions | `tests/contracts/cockpit-client.spec.ts` :: Ambient perception slots render read-only BizSim status and return null on non-BizSim sessions |
| cockpit/live-ui | The progress strip speaks one five-stage vocabulary and always says whether the human is needed | `tests/contracts/stage-spine.spec.ts` :: the stage spine maps every run phase, run type and review progress onto the five stages |
| cockpit/live-ui | Live Expert Room renders role-specific subagent tool views | `tests/contracts/cockpit-expert-onboarding.spec.ts` :: ExpertToolCard safely handles preparing/start/result, malformed argsRaw, child navigation, and cached panelist verdicts |
| cockpit/live-ui | Typed tool.call.toolview cards mount cleanly and fail closed | `tests/contracts/cockpit-expert-onboarding.spec.ts` :: registerTypedToolViews and BizSimToolCard render all six host tools with fault-safe JSON parsing |
| cockpit/live-ui | Adaptive Brief pulse, host chrome deduplication, and commercial term separation | `tests/contracts/cockpit-surface-parity.spec.ts` :: Brief adapts between live pulse and blank historical six-section dossier while separating commercial terms |
| cockpit/projection | Single host projection store stays read-only and race-safe | `tests/lib/cockpit/cockpit.e2e.ts` :: the projection returns the v2 run, readiness, brief, ask, and FINAL |
| cockpit/projection | Process projection narrates phases, gate state, and child subagents read-only | `tests/lib/cockpit/cockpit-process.spec.ts` :: closed published run with earlier check:brief FAIL does not render blocked |
| cockpit/projection | Run settings validate, serialize, persist per workspace, and resolve to posture | `tests/lib/run/run-settings.spec.ts` :: a POST carrying an unknown enum value is refused and leaves the file unchanged |
| cockpit/projection | FINAL route and native document previews stay contained and consistent | `tests/lib/cockpit/cockpit.e2e.ts` :: process and brief agree with the final route on a symlinked FINAL |
| cockpit/projection | Default BizSim workspace supports settings while generic default workspace offers one-click switch | `tests/contracts/cockpit-settings-client.spec.ts` :: default-bsim-workspace supports run-settings + locale sync and default-workspace offers one-click switch |
| cockpit/projection | Studio projection serves bounded read-only visuals with readable labels | `tests/contracts/cockpit-studio.spec.ts` :: buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios |
| cockpit/projection | The pending decision a projection reports is one the writer accepts | `tests/lib/cockpit/cockpit-blocked.spec.ts` :: a candidates-route H2 is not offered at reviewed, where the writer refuses it |
| cockpit/projection | Write routes require the host's authenticated caller | `tests/lib/cockpit/routes-adversarial.spec.ts` :: an unauthenticated write route is rejected by the host seam and writes nothing |
| cockpit/projection | Host intake import route stages external sources into a workspace inbox | `tests/lib/cockpit/intake-import.spec.ts` :: POST /bizsim/intake/import stages an external directory and refuses invalid methods, payloads, DSH default workspace, and Excel standalone |
| cockpit/projection | Read-route failures are coded, portable refusals | `tests/lib/cockpit/routes-contract-hardening.spec.ts` :: damaged state answers a coded portable refusal instead of a raw parser or errno string |
| cockpit/projection | Session enter reports the effect it achieved | `tests/lib/cockpit/routes-contract-hardening.spec.ts` :: a reset against a session with no live agent reports the refusal instead of success |
| cockpit/projection | Projection separates unreadable artifacts from content-gate errors | `tests/lib/cockpit/cockpit-process.spec.ts` :: BUG-711: the projection keeps a parse failure out of readErrors and a real read failure in it |
| cockpit/projection | Read-only projection exposes middle-state lifecycle, compatibility, blockers, decisions, and breaker metadata | `tests/lib/cockpit/projection-v9.spec.ts` :: buildProjection emits read-only v9 middle-state fields and StudioSourceItem preserves readiness |
| cockpit/projection | Cockpit client JSON responses are narrowed at the wire boundary | `tests/contracts/cockpit-wire-narrowing.spec.ts` :: client wire guards accept their documented JSON shapes and fail closed on malformed ones |
| cockpit/workspace-ui | Client plugin activates safely on strict Cordis contexts and cleans up on dispose | `tests/contracts/cockpit-client.spec.ts` :: disposing the client plugin fiber resets store and settings caches |
| cockpit/workspace-ui | Client uses DSH native primitives, brand identity, and accessible responsive layout | `tests/contracts/cockpit-surface.spec.ts` :: SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow |
| cockpit/workspace-ui | Every cockpit string is bilingual and key-complete | `tests/contracts/cockpit-client.spec.ts` :: every static dictionary key resolves and no CJK literal lives outside the zh dictionary |
| cockpit/workspace-ui | Cases hub lists, groups, previews, and opens cases read-only | `tests/contracts/cockpit-cases-client.spec.ts` :: CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale |
| cockpit/workspace-ui | Case session binding, viewer retirement, and new-case entry stay isolated | `tests/contracts/cockpit-cases-client.spec.ts` :: clicking New session after Cases view open does not reuse run-bound blank viewer |
| cockpit/workspace-ui | Client tracks sync freshness, watches case state files, and derives uniform three-axis situations | `tests/contracts/situation-engine.spec.ts` :: deriveCaseSituation maps every stage, owner, and fault axis deterministically and freezes actions when sync_stale or disconnected |
| cockpit/workspace-ui | Blank Lead Quickstart dock and case document actions stay scoped and draft-only | `tests/contracts/cockpit-expert-onboarding.spec.ts` :: QuickstartDock enforces 4-guard isolation (Lead/default Lead, blank, no case, empty draft) and guides via placeholder without prefilling draft |
| platform/deployment | Setup validates the profile and records an installed deployment | `tests/cli/setup.e2e.ts` :: setup records a deployment and leaves the profile patch byte-identical |
| platform/deployment | Doctor reports environment readiness and data inventory | `tests/cli/setup.e2e.ts` :: doctor passes a clean setup and fails a missing pack or a one-of-two conflict |
| platform/deployment | Case creation writes atomically under the workspace run set | `tests/cli/case-creation.e2e.ts` :: init refuses an invalid slug before it creates a run set |
| platform/deployment | Case data stays outside the pack and DSH-owned roots | `tests/cli/init-workspace.e2e.ts` :: init refuses the default global home even when another DSH_HOME is configured |
| platform/deployment | Clean and uninstall remove only deployment metadata | `tests/cli/uninstall.e2e.ts` :: uninstall removes only the setup record and leaves the profile patch byte-identical |
| platform/deployment | The setup record is a per-profile registry | `tests/cli/env.spec.ts` :: a setup registry keeps a record for a prototype-key profile name |
| platform/deployment | Case archive, restore, and purge stay contained in the run set | `tests/lib/case/case-archive.spec.ts` :: restore refuses a symlinked or non-object archive sidecar |
| platform/deployment | One workspace resolver separates workspace roots from run sets | `tests/cli/workspace-resolve.spec.ts` :: a run set is refused as a workspace and the parent is named |
| platform/deployment | bsim start resolves a workspace and launches the native profile | `tests/cli/start.e2e.ts` :: start --dry-run plans the native profile launch with BSIM_WORKSPACE |
| platform/deployment | Run-local CLI resolvers agree on branch order and report their branch | `tests/cli/resolver.e2e.ts` :: both resolvers name the same branch for each condition |
| platform/deployment | Case adopt and move validate paths and leave no partial state | `tests/cli/adopt.e2e.ts` :: adopt refuses when target workspace is inside source case |
| platform/deployment | CLI commands enforce flag/target schemas and destructive guards | `tests/cli/command-matrix.spec.ts` :: destructive commands declare destructive:true and never fall back to ambient DSH_HOME or BSIM_WORKSPACE |
| platform/deployment | Run-set bootstrap files are created without following symlinks | `tests/cli/init-workspace.e2e.ts` :: a dangling run-set bootstrap symlink is not followed |
| platform/distribution | The pack manifest declares publishable metadata and bounded host compatibility | `tests/contracts/engine-range-authority.spec.ts` :: the distribution spec and the shipped manifest name the same engine range |
| platform/distribution | The release artifact is reproducible, data-free, and single-owned | `tests/lib/case/shipped-surface.e2e.ts` :: shippedFiles matches pnpm pack --dry-run --json for the live manifest |
| platform/distribution | Profiles install and activate the release artifact cleanly | gate: pack-install |
| platform/distribution | Release handoff manual and carriers derive volatile facts from one source | `tests/checks/release/manual-facts.test.ts` :: the manual repeats every volatile fact from the one facts source |
| platform/distribution | Pack identity records behavior and assets separately as one tuple | `tests/lib/case/pack-id.spec.ts` :: behavior and asset digests move independently |
| platform/distribution | Market index validates against the pinned host and matches the manifest | `tests/checks/release/market-index.test.ts` :: a generated index validates against the pinned host and installs a version |
| platform/distribution | The install surface is the host's own | `tests/contracts/install-surface.spec.ts` :: README opens its install section with the three host commands |
| platform/distribution | The repository states the distribution contract | `tests/contracts/distribution-contract.spec.ts` :: 68 names the six axes with an owner each |
| platform/distribution | Bundled specimens track current RUN_SCHEMA_VERSION and pass all specimen gates | `tests/checks/gates/pack-gate.test.ts` :: checkPack enforces bundled specimen RUN_SCHEMA_VERSION parity and gate validity (Pass -> Fail -> Pass) |
| platform/host-boundary | The pack imports only public DSH packages | `tests/checks/gates/repo-gates.test.ts` :: host-boundary gate catches a vendor/dsh import |
| platform/host-boundary | DSH source is a pinned submodule | `tests/checks/gates/framework.test.ts` :: vendor/dsh is a pinned submodule, not tracked source |
| platform/host-boundary | The host half reads the effective session directory from the public service | `tests/lib/host/host-directory.spec.ts` :: the public working-directory service wins over the session header |
| platform/host-boundary | The host half binds a session to its run bundle | `tests/lib/host/host-workspace.spec.ts` :: enterSession binds a contained run and reports every refusal |
| platform/host-boundary | The host half bootstraps a configurable default workspace | `tests/lib/host/host-default-workspace.spec.ts` :: profile Cordis config customizes default workspace leaf name across bootstrap, GET /bizsim/workspace, and POST /bizsim/workspace/default, and invalid names fail closed |
| platform/host-boundary | The host half emits and persists redacted bounded traces via ctx.logger | `tests/lib/host/host-trace-log.spec.ts` :: apply(ctx) wires exporter, egress denial, headless HITL, Cockpit 4xx, and tools/result without appending custom Session events |
| platform/host-boundary | The host entry satisfies Cordis Loader contract and config validation | `tests/contracts/dsh-loader-composition.spec.ts` :: the real Loader boots the package row and its config reaches the workspace consumer |
| platform/host-boundary | Fresh homes inherit model credentials within strict boundaries | `tests/lib/host/host-credentials.spec.ts` :: a fresh home inherits the default home model credential |
| platform/host-boundary | The bundle sets overridable Chinese locale, compact work details, and lead preset defaults | `tests/contracts/locale-default.spec.ts` :: the bundle sets a Chinese locale base that a profile or user preference overrides |
| platform/host-boundary | The bundle purifies host developer chrome, code view, Office skills, Team UI, brand canvas, and Computer Use as overridable bases | `tests/contracts/dsh-bundle-composition.spec.ts` :: the composed BizSim profile hides every non-business chrome row, ui-trajectory included, and a user patch re-enables it |
| platform/host-runtime | The host half provides the zero-dependency ctx.bizsim Cordis service | `tests/contracts/dsh-plugin-lifecycle.spec.ts` :: host plugin provides ctx.bizsim service on a real Cordis Context and unregisters it cleanly on dispose |
| platform/host-runtime | The host half registers Lead-only case-scoped BizSim typed tools | `tests/lib/host/host-typed-tools.spec.ts` :: host plugin mounts bizsim_calc, bizsim_state, bizsim_check regardless of startup order and disposes cleanly |
| platform/host-runtime | The host half exposes a Lead case-entry tool before binding | `tests/lib/host/host-typed-tools.spec.ts` :: bizsim_enter_case moves a Lead into a workspace case and exposes the calculation tools |
| platform/host-runtime | The host half enforces egress, role isolation, and ParseGap fences monotonically via ctx.tools.guard() | `tests/lib/host/host-role-guards.spec.ts` :: monotonic ctx.tools.guard() resists peer { prepend: true } allow hooks and enforces 5-role read/write boundaries |
| platform/host-runtime | Lead sessions receive a bounded DSH-native case anchor across turns and compaction | `tests/lib/host/host-reanchor-and-breaker.spec.ts` :: DSH-native Lead case anchor tracks advance and compaction without mutating static sections or subagents |
| platform/host-runtime | The host half enforces a non-mutating observe-and-guard retry circuit breaker | `tests/lib/host/host-reanchor-and-breaker.spec.ts` :: non-mutating observe+guard retry circuit breaker blocks policy/shell loops without mutating results, spares read, and resets cleanly |
| platform/host-runtime | The host half records a portable present receipt | `tests/lib/host/host-receipt.spec.ts` :: a read-only case in a batch does not cost the other cases their receipt |
| platform/host-runtime | The host half records portable human ask receipts | `tests/lib/host/ask-receipts.spec.ts` :: sync tools/result writes 0600 receipt for non-empty answers and rejects pending/skipped/non-ask |
| platform/host-runtime | Designed paths put no host approval card in front of the user | `tests/checks/gates/repo-gates.test.ts` :: host-boundary gate catches an approval-reliant carrier through the zero-approval scan |
| platform/host-runtime | Host-only H0 answer file is explicit and fail-closed | `tests/hitl/hitl.spec.ts` :: headless HITL reads a host-only answer file outside the run workspace |
| platform/host-runtime | The host half registers Lead-only deep typed tools delegating to the canonical bsim CLI | `tests/lib/host/host-typed-tools.spec.ts` :: Lead completes full BizSim lifecycle via the 7 typed tools with zero bash calls |
| run/evidence | Evidence and PEV bind the active iteration and Basis digest | `tests/lib/gates/iteration-binding.e2e.ts` :: a stale assessment iteration or digest fails the assessment gate |
| run/evidence | PEV follows the active confirmed candidate set | `tests/lib/gates/comparison-round.e2e.ts` :: the pev gate aggregates every confirmed member in the current round |
| run/evidence | Closed runs publish only after present via log or portable receipt | `tests/lib/delivery/publish.spec.ts` :: a receipt that disagrees with a readable log fails closed |
| run/evidence | Session-log adapter reads supported generations safely and skips corrupt JSONL rows | `tests/lib/evidence/session-log.spec.ts` :: skips non-object JSONL rows such as null, scalars, and arrays without crashing |
| run/evidence | Trace projection identifies Lead preset and child sessions with portable paths | `tests/lib/evidence/trace.spec.ts` :: trace projection names a child session with its preset and depth |
| run/evidence | A closed run keeps a frozen trace summary | `tests/lib/evidence/trace.spec.ts` :: a closed run keeps its projection when the home is gone |
| run/evidence | Trajectory diagnosis analyzes a run's session tree read-only | `tests/lib/evidence/trajectory-diagnose.spec.ts` :: diagnoseRun isolates its workspace bucket, computes per-role ledger, detects smells/projection drift, and correlates host logs |
| run/evidence | Child-session discovery is strictly bound to the parent v4 catalog | `tests/lib/evidence/session-log-cost.spec.ts` :: a child outside the parent catalogue is not discovered |
| run/evidence | Standalone worker eval runs execute with live write scope and isolated context | `tests/checks/eval/eval-runner.test.ts` :: standalone validator session created on runDir can load skill and write VALIDATE.md while blind reads stay denied |
| run/gates | PEV gate requires a passing verdict with hook coverage | `tests/lib/gates/pev-contract.e2e.ts` :: PEV gate rejects empty hooks, missing results, and a failing hook under pass |
| run/gates | Advance enforces phase acceptance gates and adoption guards | `tests/lib/run/adoption-guard.e2e.ts` :: corrupt or null DECISION.json fails closed on adoption |
| run/gates | bsim check evaluates one named gate and audits failures | `tests/cli/surface.e2e.ts` :: a failing check appends an audit row and touches no state; a pass stays silent |
| run/gates | Trace gate requires provable turn provenance and goal completion | `tests/lib/evidence/trace.spec.ts` :: trace gate requires a completed run goal at close |
| run/gates | Publishing requires a contained present record and audits failures | `tests/lib/delivery/publish.spec.ts` :: G17/G18: publish rejects a cross-workspace receipt or escaping symlink receipt naming its rule id |
| run/gates | The pack gate fails a mismatched agent pack | `tests/lib/gates/agent-pack.e2e.ts` :: a pack mismatch fails the gate and refuses a state write |
| run/gates | A current-schema case requires the decision brief | `tests/lib/gates/brief.e2e.ts` :: structure requires the brief at simulated for v9 |
| run/gates | The trace gate reports child session evidence | `tests/lib/evidence/trace.spec.ts` :: trace gate rejects a role-clone child in a full run |
| run/gates | PEV gate enforces disposition, validator identity, attempt cap, and anti-tamper | `tests/lib/gates/pev-contract.e2e.ts` :: PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md |
| run/gates | Artifact grammar parses document structure fail-closed | `tests/lib/gates/grammar-corpus.spec.ts` :: every invalid document fails its real gate with the rule id it declares |
| run/gates | Case artifact reads stay contained and fail closed on wrong file kinds | `tests/lib/gates/adversarial-matrix.spec.ts` :: checkBasis fails closed when state.json is corrupt or symlink-escaped even with valid BASIS artifacts |
| run/gates | Manual drift covers every shipped reference file and distinguishes unreadable files | `tests/lib/run/run.spec.ts` :: manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing |
| run/gates | Derived CURRENT.md compass is singular, complete, and gate-aligned | `tests/lib/run/state.e2e.ts` :: CURRENT.md fails when the Question or posture diverges and when a field repeats |
| run/gates | Surface-source gate enforces model-surface byte ceilings and KV-Cache prefix hygiene | `tests/checks/gates/surface-source.test.ts` :: surface-source enforces byte ceilings and KV-Cache prefix redlines (Pass -> Fail -> Pass) |
| run/legacy | Unversioned legacy runs keep filtered gates without migration | `tests/cli/frame-decision.e2e.ts` :: a legacy run without H0 confirm stays pending and cannot advance |
| run/lifecycle | Run-set listing and derived index use case language without selecting a latest | `tests/cli/runs.e2e.ts` :: list shows every run without selecting a latest |
| run/lifecycle | A run's identity record is write-once | `tests/lib/run/run-record.spec.ts` :: init writes a matching identity record and a versioned state |
| run/lifecycle | Rerun executes an atomic material iteration with collision rollback | `tests/lib/run/failure-rerun.e2e.ts` :: rerun leaves iteration directories untouched and retryable when state/compass commit fails |
| run/lifecycle | A case records its agent pack and migrates or accepts compat explicitly | `tests/lib/case/compat.e2e.ts` :: migrate-case copies forward and never rewrites the source |
| run/lifecycle | Case entry and discovery are relocatable outside DSH-owned roots | `tests/lib/case/portability.e2e.ts` :: a moved case runs with BSIM_PACK and names a bad one |
| run/lifecycle | Export and import transfer verifiable cases without DSH session logs or pointers | `tests/cli/export.e2e.ts` :: export writes a manifest-first tar with hashes and no session log |
| run/lifecycle | Archive, restore, and purge are explicit real-directory operations | `tests/lib/case/case-archive.spec.ts` :: archive refuses a symlinked .archive destination |
| run/lifecycle | Case operations use contained I/O channels and reject invalid paths | `tests/lib/gates/artifact-gates.spec.ts` :: appendContained refuses a symlinked leaf via O_NOFOLLOW and leaves outside targets intact |
| run/lifecycle | CLI commands report missing, unreadable, malformed, or non-object artifacts by name | `tests/cli/adversarial-matrix.e2e.ts` :: calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError |
| run/lifecycle | Intake ingest copies and converts closed-format documents or directories into a workspace inbox | `tests/lib/run/ingest.spec.ts` :: ingestToInbox handles multi-file directories safely: converts docs, skips Excel/symlinks, flags scanned PDFs, and enforces caps & sensitive roots |
| run/lifecycle | Case init guards binary BPs and atomically freezes a staged inbox into input materials | `tests/cli/ingest-init.spec.ts` :: bsim ingest stages a DOCX and bsim init --inbox freezes input/materials and cleans up _inbox-* |
| run/lifecycle | Setup registry and host session marks persist atomically under locks | `tests/lib/run/write-path-atomicity.e2e.ts` :: writeSetup serializes concurrent cross-process writers under the setup lock without losing profiles |
| run/protocol | Phases advance only through bsim | `tests/cli/surface.e2e.ts` :: advance refuses a phase jump and leaves state unchanged |
| run/protocol | state.json has one atomic writer with bounded lock wait | `tests/lib/run/state.e2e.ts` :: mutateState does not commit state.json when deriving CURRENT.md fails |
| run/protocol | BP and Basis are frozen with source provenance and digest fail-closed | `tests/cli/adversarial-matrix.e2e.ts` :: bsim digest refuses corrupt state.json and non-object sources.json |
| run/protocol | Headless HITL answers are run-scoped and fail closed | `tests/hitl/hitl.spec.ts` :: headless HITL fails closed when the answer file is absent |
| run/protocol | Decisions carry provenance, unique ids, finite phase-bound options, and machine-first ordering | `tests/lib/run/human-control.e2e.ts` :: a note cannot shadow the recorded basis_digest |
| run/protocol | H0 frame confirmation and Basis authorization gate entry into framed and simulated phases | `tests/cli/lifecycle.e2e.ts` :: a structural single-line question is refused or read back verbatim after H0 confirm |
| run/protocol | H1 review route, candidate comparison decisions, and H2 disposition govern closure | `tests/lib/run/human-control.e2e.ts` :: the review gate requires a non-stop route at reviewed |
| run/protocol | Block disposition and feedback routing stay finite, human-owned, and tamper-fenced | `tests/lib/run/failure-rerun.e2e.ts` :: only a human block_disposition changes the blocked status |
| run/protocol | Public research runs only from an approved frozen batch with provenance | `tests/cli/cross-consumer-dirty-home.e2e.ts` :: webEgressDecision denies null-JSON research/plan.json without throwing |
| run/protocol | Case compass, entry skill, and bounded entry are derived from state | `tests/lib/run/navigation.e2e.ts` :: the compass is derived, route-aware, and byte-identical |
| run/protocol | A case records its delivery language | `tests/cli/case-creation.e2e.ts` :: init resolves the interface locale, records its provenance, and warns on the default |
| run/protocol | A run declares a closed-enum run posture | `tests/lib/gates/frame-binding.spec.ts` :: a v11 frame without a posture table fails |
| run/protocol | Receipt appends serialize under the case lock against rerun invalidation | `tests/lib/run/write-path-atomicity.e2e.ts` :: present and ask receipt appends serialize under the case lock against concurrent rerun invalidation |
| run/protocol | Retry circuit breaker fingerprints case state by content rather than mtime | `tests/lib/run/write-path-atomicity.e2e.ts` :: retry-breaker fingerprints state.json by content hash rather than mtimeMs |
| run/protocol | journal.md is append-only through bsim journal and fenced from direct writes | `tests/hitl/egress.spec.ts` :: the write fence refuses direct writes and shell mutations to journal.md while permitting bsim journal |
| run/protocol | Present non-template work artifacts fail closed on v14+ full runs without breaking legacy or minimal runs | `tests/lib/gates/review-tamper-audit-v14.spec.ts` :: v14 checkTrace validates present non-template work/*.md while keeping absent work, templates, v13, and quick_review safe |

The sole-writer row proves a **detectable inconsistent edit**, not authorship: a
coherent edit that also repairs `CURRENT.md` and the digests is not
distinguishable from a legitimate write without a trusted external log. That is
the honest limit recorded in [CHARTER §2](../../CHARTER.md); do not read the row as
"hand edits are impossible".

## See also

- What the faces mean: [evaluation](../engineering/evaluation.md)
- Where the contracts live: [openspec specs](../../openspec/specs/run/protocol/spec.md)
- Capability discovery catalog: [CAPABILITIES](../../openspec/CAPABILITIES.md)
