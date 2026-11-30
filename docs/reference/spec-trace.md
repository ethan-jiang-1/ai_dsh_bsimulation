# Spec trace — one proof per requirement

> Read when: you need the test or human review that proves a requirement.

`tests/contracts/spec-trace.spec.mjs` keeps this table honest: every requirement
in `openspec/specs/` must have exactly one row, and the named proof must exist.
A `human:` entry is a declared judgment that no keyless test can make; the reason
is required. A `path` :: title proof names an exact `test('...')` title; a
substring or a commented-out title is not proof. Rows are grouped by capability
and follow the spec's requirement order, so a reader can load one capability
block instead of scanning the whole table.

| Capability | Requirement | Proof |
|---|---|---|
| assessment | D-ID rows declare settlement | `tests/lib/gates/did-settlement.e2e.mjs` :: a settled D-ID needs evidence_ready and a real reviewer |
| assessment | Only settled D-IDs support a conclusion | `tests/lib/gates/did-settlement.e2e.mjs` :: a draft D-ID in the core conclusion fails |
| candidate-plan | Candidate plans declare a level and its minimum rows | `tests/lib/gates/candidate-plan.e2e.mjs` :: a thin plan, a placeholder owner, and a missing candidate section fail |
| host-boundary | The host half binds a session to its run bundle | `tests/lib/host/host-workspace.spec.mjs` :: enterSession binds a contained run and reports every refusal |
| host-boundary | The host session link retries a case created later | `tests/lib/host/host-session-link.spec.mjs` :: a session with no case at the first event links after the case is created |
| host-boundary | The host half bootstraps and exposes a dedicated default-bsim-workspace | `tests/lib/host/host-default-workspace.spec.mjs` :: fresh home bootstraps default-bsim-workspace and POST /bizsim/workspace/default is idempotent |
| host-boundary | The host half declares its Cordis plugin contract so misconfiguration fails at load | `tests/contracts/host-exports.spec.mjs` :: the Config predicate rejects a wrong-typed value and an unknown key |
| host-boundary | The host half's configuration reaches its consumer under the real Loader | `tests/contracts/dsh-loader-composition.spec.mjs` :: the real Loader boots the package row and its config reaches the workspace consumer |
| host-boundary | The host entry survives the Loader's export unwrap | `tests/contracts/host-exports.spec.mjs` :: the host namespace round-trips through the real Loader unwrap |
| cockpit | The cockpit reads one host projection | `tests/lib/cockpit/cockpit.e2e.mjs` :: the projection returns the v2 run, readiness, brief, ask, and FINAL |
| cockpit | The client offers one entry: a new session plus a pasted BP | `tests/contracts/cockpit-client.spec.mjs` :: the client registers one unified BizSim tab, left-sidebar Cases hub, and chips |
| cockpit | The client tab is read-only and session-local | `tests/contracts/cockpit-client.spec.mjs` :: the client registers one unified BizSim tab, left-sidebar Cases hub, and chips |
| cockpit | The cockpit tab is discoverable and names the next HITL | `tests/contracts/cockpit-client.spec.mjs` :: the cockpit tab is discoverable and carries the next HITL ask |
| cockpit | The FINAL read route serves a regular file inside the case | `tests/lib/cockpit/cockpit.e2e.mjs` :: final refuses a symlink outside the case and non-GET methods |
| cockpit | The client registers one Decision view | `tests/contracts/cockpit-client.spec.mjs` :: the client registers one Decision view and its session-local injection |
| cockpit | The client identifies the pack in the sidebar | `tests/contracts/cockpit-client.spec.mjs` :: the client identifies the pack in the sidebar without owning the document title |
| cockpit | Every cockpit string is bilingual and key-complete | `tests/contracts/cockpit-client.spec.mjs` :: every static dictionary key resolves and no CJK literal lives outside the zh dictionary |
| cockpit | The cockpit has a cases home | `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: the cases route returns project metadata and writes nothing |
| cockpit | The cases home marks the run its session is bound to | `tests/contracts/cockpit-client.spec.mjs` :: a viewer-opened run is marked current |
| cockpit | The run settings page is a right-sidebar page | `tests/contracts/cockpit-settings-client.spec.mjs` :: selecting custom with no text shows an inline error and writes nothing |
| cockpit | Run settings persist as one workspace file | `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: the settings route records the interface locale and preserves it on a save |
| cockpit | Run settings writes serialize and recover | `tests/contracts/cockpit-settings-client.spec.mjs` :: a delayed locale write cannot overwrite a later user save |
| cockpit | A newly created case opens its own empty state | `tests/lib/host/host-session-link.spec.mjs` :: a session created on the project workspace links through the bsim writer |
| cockpit | The cockpit projects a bounded process document | `tests/lib/cockpit/cockpit-process.spec.mjs` :: the process document carries the eight phases and the finalize skips |
| cockpit | The process tab is read-only and auditable | `tests/contracts/cockpit-client.spec.mjs` :: the process tab is read-only and does not poll |
| cockpit | The cockpit derives one reliability line from case evidence | `tests/lib/cockpit/cockpit-process.spec.mjs` :: the projection derives reliability from case evidence |
| cockpit | The process tab narrates phases and folds gate detail | `tests/lib/cockpit/cockpit-process.spec.mjs` :: the process document narrates stages and keeps gate detail |
| cockpit | The decision brief carries the countercase, gaps, and the next step | `tests/contracts/cockpit-documents.spec.mjs` :: the executive brief carries the countercase, gaps, reliability, and the next step |
| cockpit | The cases home groups cases by what the manager must do | `tests/contracts/cockpit-documents.spec.mjs` :: the cases home groups by what the manager must do |
| cockpit | A session without a case reads as empty, not as an error | `tests/lib/cockpit/cockpit-cases.e2e.mjs` :: a session opened on the run set is named, not read as empty |
| cockpit | The client binds the run created by its session | `tests/contracts/cockpit-client.spec.mjs` :: clicking a case passes its run path and view mode to openCase |
| cockpit | The composer settings entry names the current pace | `tests/contracts/cockpit-client.spec.mjs` :: the composer entry names the current pace in both locales |
| cockpit | Run settings resolve to one posture vocabulary | `tests/lib/run/run-settings.spec.mjs` :: every settings option resolves to one posture value or a declared derivation |
| cockpit | The cockpit stops polling when no subscriber remains | `tests/contracts/cockpit-client.spec.mjs` :: a late projection response does not rearm polling after unsubscribe |
| cockpit | An unreadable brief is named as unreadable | `tests/lib/cockpit/brief-readiness.spec.mjs` :: a truncated brief is unreadable, not missing |
| cockpit | The Cases page opens a transient viewer session | `tests/contracts/cockpit-client.spec.mjs` :: the cases page opens a transient viewer session |
| cockpit | A read-only open retires prior blank viewers | `tests/lib/host/host-workspace.spec.mjs` :: enterSession view retires a prior blank viewer and leaves the owner session |
| cockpit | A closed run with FINAL is summarized as delivered | `tests/lib/cockpit/cockpit-process.spec.mjs` :: a closed run with FINAL is summarized as delivered even after a gate exception |
| cockpit | Every FINAL consumer gives the same answer | `tests/lib/cockpit/cockpit.e2e.mjs` :: process and brief agree with the final route on a symlinked FINAL |
| deployment | A command acts on the target it declares | `tests/cli/command-matrix.spec.mjs` :: every command refuses a positional it does not take |
| run-gates | The drift warning covers every shipped reference file | `tests/lib/run/run.spec.mjs` :: the drift check covers every reference file the pack ships |
| deployment | The purge audit lands in the run set or the purge fails | `tests/lib/case/case-archive.spec.mjs` :: purge refuses a symlinked audit file and keeps the case |
| host-boundary | A present event serves every readable case | `tests/lib/host/host-receipt.spec.mjs` :: a read-only case in a batch does not cost the other cases their receipt |
| deployment | Run-set bootstrap files are created, never followed | `tests/cli/init-workspace.e2e.mjs` :: a dangling run-set bootstrap symlink is not followed |
| cockpit | An unreadable case row is named on its card | `tests/contracts/cockpit-client.spec.mjs` :: a malformed case row renders its error and does not offer a failing open |
| cockpit | Workspace run-settings reader rejects symlinks and non-object JSON | `tests/lib/cockpit/reachability.spec.mjs` :: readRunSettingsResult rejects null, array, and symlinked _run-settings.json as settings-unreadable |
| cockpit | Cockpit cases reader refuses unreadable runs directories consistently with bsim list | `tests/cli/cross-consumer-dirty-home.e2e.mjs` :: unreadable runs directory EACCES fails closed across bsim list, readCases, and /bizsim/cases |
| cockpit | Cockpit surface tabs tolerate null settings and null readiness without crashing | `tests/lib/cockpit/reachability.spec.mjs` :: SettingsTab and ProcessTab render without throwing when settings or readiness is null |
| cockpit | Client case actions fall back to HTTP status on non-JSON error responses | `tests/contracts/cockpit-client.spec.mjs` :: openCase and createNewCase fall back to HTTP status when error response body is not JSON |
| cockpit | Cases marks the effectively bound run | `tests/lib/cockpit/cases-current-run.spec.mjs` :: Cases prefers host currentRun over sessionId owner fallback and marks only the bound card current |
| cockpit | A cockpit document degrades an unreadable artifact | `tests/lib/cockpit/cockpit-process.spec.mjs` :: the process and projection documents report a directory artifact as unreadable instead of throwing |
| cockpit | The cockpit buckets a verdict through the gate vocabulary | `tests/lib/cockpit/cockpit-process.spec.mjs` :: the process and projection documents report a directory artifact as unreadable instead of throwing |
| cockpit | A settings POST is validated before it is normalized | `tests/lib/run/run-settings.spec.mjs` :: a POST carrying an unknown enum value is refused and leaves the file unchanged |
| cockpit | A process step's state is derived from its artifact kind | `tests/lib/cockpit/cockpit-process.spec.mjs` :: the process steps report unreadable, not ran, when an artifact is a directory |
| cockpit | The client uses DSH native primitives and token hierarchy with graceful fallback | `tests/contracts/cockpit-client.spec.mjs` :: createClient delegates Button/Tag/StateDot/MarkdownText to React.forwardRef and React.memo DSH ui-primitives and falls back cleanly |
| cockpit | The cockpit opens FINAL and case evidence in DSH native document preview | `tests/contracts/cockpit-client.spec.mjs` :: sessionFileAddress encodes DSH resource URIs and FinalLink/DocLink prefer openResource with fallback |
| cockpit | The cockpit renders read-only ambient conversation perception slots and stays silent on non-BizSim sessions | `tests/contracts/cockpit-client.spec.mjs` :: Ambient perception slots render read-only BizSim status and return null on non-BizSim sessions |
| cockpit | The cockpit integrates native commands, shortcuts, quick-pace menu, and one-shot right-sidebar auto-open | `tests/contracts/cockpit-client.spec.mjs` :: Optional commandUi, shortcuts, quick-pace menu, file-change invalidation, and subagentchat links work cleanly |
| cockpit | The cockpit invalidates projections on workspace file events and degrades cleanly on minimal hosts | `tests/contracts/cockpit-client.spec.mjs` :: Optional commandUi, shortcuts, quick-pace menu, file-change invalidation, and subagentchat links work cleanly |
| cockpit | Session-scoped cockpit projection ignores unrelated single runs | `tests/lib/host/host-workspace.spec.mjs` :: unbound fresh session in single-run workspace does not project unrelated single run |
| cockpit | DSH internal default workspace does not surface a run-settings read failure | `tests/contracts/cockpit-settings-client.spec.mjs` :: DSH Documents default-workspace and directories containing .desk/state.json are handled cleanly |
| cockpit | Session row ambient slots reactively subscribe to the passive projection cache | `tests/contracts/cockpit-surface.spec.mjs` :: SessionRowMark re-renders reactively when passive cache populates after mount |
| cockpit | Opening a case from Cases reuses a live non-blank linked session and activates BizSim once | `tests/contracts/cockpit-client.spec.mjs` :: openCase reuses live non-blank linked session and CaseProgressDock triggers one-shot right sidebar auto-open |
| cockpit | Cases detail preview loads by selected run path and surfaces projection errors | `tests/contracts/cockpit-cases-client.spec.mjs` :: CaseDetailPane previews selected case by run path even when recorded sessionId is missing or stale |
| cockpit | DshMarkdown escapes currency dollar signs before host MarkdownText handoff | `tests/contracts/cockpit-client.spec.mjs` :: DshMarkdown preserves currency dollar signs without hijacking prose bolding |
| cockpit | DecisionView suppresses CaseProgressDock and SURFACE_CSS prevents dock translucency overlap | `tests/contracts/cockpit-client.spec.mjs` :: DecisionView hides CaseProgressDock while active and SURFACE_CSS isolates the dock backdrop |
| cockpit | Cases cards are keyboard-focusable and Escape dismisses the preview regardless of focus | `tests/contracts/cockpit-cases-client.spec.mjs` :: Cases card supports keyboard activation and Escape dismisses preview without internal focus |
| cockpit | Cockpit responsive stylesheet prevents button wrap, narrow search truncation, sticky footer clipping, and mobile overflow | `tests/contracts/cockpit-surface.spec.mjs` :: SURFACE_CSS prevents narrow button wrap, constrains search width, unsticks footer, and avoids 390px overflow |
| cockpit | FinalLink omits missing and symlink-blocked FINAL deliverables from native preview | `tests/contracts/cockpit-documents.spec.mjs` :: FinalLink and openDocument refuse symlinked or blocked final deliverables instead of handing to openResource |
| cockpit | Floating cockpit popovers dismiss on Escape and outside pointerdown | `tests/contracts/cockpit-client.spec.mjs` :: SessionHeaderChip popover and SettingsEntry pace menu close on Escape and outside pointerdown |
| cockpit | Cases empty-state project picker shows selection copy and recovers from stalled pickers | `tests/contracts/cockpit-cases-client.spec.mjs` :: pickProject uses selection copy instead of new.submitting and recovers cleanly when picker stalls or fails |
| cockpit | DeliverableTurnCard renders only for the latest turn in a session | `tests/contracts/cockpit-client.spec.mjs` :: DeliverableTurnCard hides earlier turn card when a later turn mounts in React render-then-effect order |
| cockpit | Right-sidebar auto-open waits for surface adoption before consuming its one-shot token | `tests/contracts/cockpit-cases-client.spec.mjs` :: Cases open waits until sidebarRight session surface is adopted before consuming auto-open |
| cockpit | New session creation retires prior run-bound blank viewer sessions | `tests/contracts/cockpit-cases-client.spec.mjs` :: clicking New session after Cases view open does not reuse run-bound blank viewer |
| cockpit | Process blocked exception attaches only to the active blocked phase | `tests/lib/cockpit/cockpit-process.spec.mjs` :: buildProcessDetail attaches blocked exception only to the active blocked phase |
| cockpit | Unclosed phases stay pending summary and unavailable subagents surface a disabled state | `tests/lib/cockpit/cockpit-process.spec.mjs` :: unclosed phase never claims closedDelivered summary and missing subagent session surfaces clear unavailable state |
| cockpit | CaseCard attributes unreadable DECISIONS.md errors to DECISIONS.md rather than state.json | `tests/lib/cockpit/reachability.spec.mjs` :: CaseCard distinguishes unreadable decisions/DECISIONS.md from state.json |
| cockpit | Narrow split-pane SegmentedTabs stay single-line and SurfaceHeader preserves short titles | `tests/contracts/cockpit-shell.spec.mjs` :: segmented tabs stay single-line and SurfaceHeader title wraps cleanly under narrow split pane |
| cockpit | Client activation avoids un-injected Cordis proxy property reads and marks AskOptions fold toggles with aria-expanded | `tests/contracts/cockpit-cases-client.spec.mjs` :: apply activates cleanly on a strict Cordis Context proxy before uiWorkspace is provided |
| cockpit | Disposing the client plugin fiber resets module caches and the client bundle exports only apply and inject | `tests/contracts/cockpit-client.spec.mjs` :: disposing the client plugin fiber resets store and settings caches |
| cockpit | Not-ready brief explains human gaps and folds technical schema fields | `tests/contracts/cockpit-documents.spec.mjs` :: not-ready brief explains human gaps, offers draft CTA, and folds technical schema fields |
| cockpit | Studio projection serves bounded read-only decision visuals | `tests/contracts/cockpit-studio.spec.mjs` :: buildStudioDetail and detail=studio route return bounded visuals without changing default projection |
| cockpit | Decision Studio renders token-native visuals, HoverCard provenance, and isomorphic read-only What-If | `tests/contracts/cockpit-studio.spec.mjs` :: decisionDocument renders SVG tornado, panel matrix, HoverCard(inline,grouped), and draft-only WhatIfLab |
| cockpit | Live Expert Room renders role-specific subagent tool views | `tests/contracts/cockpit-expert-onboarding.spec.mjs` :: ExpertToolCard safely handles preparing/start/result, malformed argsRaw, child navigation, and cached panelist verdicts |
| cockpit | Blank Lead sessions show dismissible draft-only Quickstart dock and case documents expose scoped actions | `tests/contracts/cockpit-expert-onboarding.spec.mjs` :: QuickstartDock enforces 4-guard isolation (Lead/default Lead, blank, no case, empty draft) and only sets draft |
| cockpit | Pending H1 and H2 ask states highlight brief decision sections | `tests/contracts/cockpit-expert-onboarding.spec.mjs` :: H1/H2 pending highlights brief sections, composer padding clears float, and studio polish guards edge cases |
| cockpit | Process projection clears superseded check failures after covering advance passes | `tests/lib/cockpit/cockpit-process.spec.mjs` :: closed published run with earlier check:brief FAIL does not render blocked |
| cockpit | Process subagents and session-log lookup discover bare-UUID DSH child sessions | `tests/lib/evidence/session-log.spec.mjs` :: listChildSubagents and process projection discover bare-UUID DSH subagent sessions |
| cockpit | Cockpit Studio derives readable basis labels and strips scenario Markdown syntax | `tests/contracts/cockpit-studio.spec.mjs` :: buildStudioDetail derives readable basis label fallback and strips Markdown syntax in scenarios |
| cockpit | Cockpit enables settings in default-bsim-workspace and offers one-click switch from DSH default-workspace | `tests/contracts/cockpit-settings-client.spec.mjs` :: default-bsim-workspace supports run-settings + locale sync and default-workspace offers one-click switch |
| cockpit | Cockpit switch actions reflect the profile-configured default workspace name | `tests/contracts/cockpit-settings-client.spec.mjs` :: SettingsTab renders profile-configured defaultWorkspaceName from GET /bizsim/workspace on its switch button |
| decision-brief | FINAL is the sole terminal deliverable | `tests/cli/lifecycle.e2e.mjs` :: a compliant quick_review reaches closed |
| decision-brief | FINAL cites evidence and a human decision | `tests/lib/gates/artifact-gates.spec.mjs` :: final gate requires a real DEC reference and non-empty open gaps |
| decision-brief | FINAL outcome matches the disposition | `tests/lib/gates/did-settlement.e2e.mjs` :: FINAL outcome cannot contradict the disposition |
| decision-brief | FINAL carries a source map and settled judgments | `tests/lib/gates/did-settlement.e2e.mjs` :: FINAL key judgments and source map only cite settled D-IDs |
| decision-brief | A v9 case has one authored decision brief | `tests/lib/gates/brief.e2e.mjs` :: the renderer replaces only the region and is idempotent |
| decision-brief | The brief carries the required depth by run type | `tests/lib/gates/brief.e2e.mjs` :: a complete v9 brief validates for every run type |
| decision-brief | Readiness is derived, never authored | `tests/lib/gates/brief.e2e.mjs` :: legacy is a schema fact; a v9 run without the brief is not_ready |
| decision-brief | The brief gate rejects placeholders | `tests/lib/gates/brief.e2e.mjs` :: a missing field is named and a placeholder is rejected |
| decision-brief | The region digest covers the rendered inputs | `tests/lib/gates/brief.e2e.mjs` :: the gate passes a rendered brief and fails a stale digest |
| decision-brief | The rendered brief names every row field | `tests/lib/gates/brief.e2e.mjs` :: a legacy row shape renders its text, never undefined |
| decision-brief | The decision pack renders one page from case files | `tests/lib/delivery/pack.e2e.mjs` :: the pack renders one page with the appendix and provenance |
| decision-brief | The decision pack degrades explicitly instead of inventing | `tests/lib/delivery/pack.e2e.mjs` :: a legacy case degrades to the FINAL link |
| decision-brief | The brief writer commits all documents or none | `tests/cli/commands.spec.mjs` :: a failed FINAL write leaves ASSESSMENT and DECISION.json unchanged |
| decision-brief | The pack output is never the case | `tests/cli/commands.spec.mjs` :: pack --out refuses a target inside the case |
| decision-brief | An empty recommendation is a legal brief state | `tests/lib/cockpit/brief-readiness.spec.mjs` :: an empty recommendation is ready, not missing |
| decision-brief | Every authored against row is an object | `tests/lib/gates/brief.e2e.mjs` :: validateBrief and checkBrief reject non-object items in against.dissent and against.red_team |
| decision-brief | A rendered brief cell is grammar-safe | `tests/lib/gates/brief.e2e.mjs` :: writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief |
| decision-brief | The brief region marker is structure, never a mention | `tests/lib/gates/brief.e2e.mjs` :: writeBrief preserves inline-code mentions and escapes change-table pipes cleanly across checkBrief |
| decision-brief | A brief scalar is a single line | `tests/lib/gates/brief.e2e.mjs` :: a multi-line brief scalar is either rejected or rendered as a readable document |
| decision-brief | Brief rendering normalizes gap routes, omits empty verified-crux noise, and syncs confirmed decisions | `tests/lib/gates/brief.e2e.mjs` :: brief render avoids double route prefix, contradictory decisions recorded, and verified no-owner noise |
| deployment | A command validates its flags and paths before acting | `tests/cli/command-matrix.spec.mjs` :: every registered command declares and enforces its flag schema |
| deployment | Setup records an installed deployment | `tests/cli/setup.e2e.mjs` :: setup records a deployment and leaves the profile patch byte-identical |
| deployment | Doctor reports environment readiness | `tests/cli/setup.e2e.mjs` :: doctor passes a clean setup and fails a missing pack or a one-of-two conflict |
| deployment | Case data stays outside the pack | `tests/installation/case-boundaries.e2e.mjs` :: init and index refuse to write inside the pack |
| deployment | Setup resolves the host home and validates data roots | `tests/installation/setup-doctor-boundaries.e2e.mjs` :: a blank home resolves to the global default and a workspace inside it is refused |
| deployment | The new-case route writes only under the workspace's run set | `tests/lib/cockpit/new-case.e2e.mjs` :: the new-case route reports the case as pending session link |
| deployment | Doctor exposes the deployment data inventory | `tests/cli/setup-data.e2e.mjs` :: doctor --data prints the deployment inventory and its deletion note |
| deployment | Clean removes only deployment metadata | `tests/cli/setup-data.e2e.mjs` :: clean removes only deployment metadata and needs --yes |
| deployment | The setup record is a per-profile registry | `tests/cli/setup-data.e2e.mjs` :: two profiles keep two records and clean --profile removes one |
| deployment | The case archive lives under the workspace's run set | `tests/cli/archive.e2e.mjs` :: purge needs the archived run id, --yes, and leaves a session log alone |
| deployment | A fresh home inherits the user environment references | `tests/lib/host/host-credentials.spec.mjs` :: a fresh home inherits the default home model credential |
| deployment | Credential inheritance respects its boundaries | `tests/lib/host/host-credentials.spec.mjs` :: an already configured reference is never overwritten |
| deployment | Destructive CLI commands declare destructive mode and reject ambient defaults | `tests/cli/command-matrix.spec.mjs` :: destructive commands declare destructive:true and never fall back to ambient DSH_HOME or BSIM_WORKSPACE |
| distribution | The repository states the distribution contract | `tests/contracts/distribution-contract.spec.mjs` :: 68 names the six axes with an owner each |
| distribution | The pack manifest declares host compatibility and publish metadata | `tests/checks/gates/framework.test.mjs` :: pack manifest, presets, and skills are complete |
| distribution | The release artifact is reproducible and data-free | `tests/checks/release/artifact-clean.test.mjs` :: a clean tracked surface passes, an untracked packed file fails |
| distribution | A clean profile installs the release artifact | gate: pack-install |
| distribution | The repository exposes one generated handoff directory | `tests/checks/gates/repo-gates.test.mjs` :: dist manual pins version, tarball name, digest, and host baseline |
| distribution | Pack identity records behavior and assets separately | `tests/lib/case/pack-id.spec.mjs` :: behavior and asset digests move independently |
| distribution | An existing profile installs the pack explicitly | gate: pack-install |
| distribution | The pack manifest is publishable and its engine range is a bounded tested range | `tests/contracts/engine-range-authority.spec.mjs` :: the distribution spec and the shipped manifest name the same engine range |
| distribution | The generated manual names the artifact digest from one fact source | `tests/checks/release/manual-facts.test.mjs` :: the manual repeats every volatile fact from the one facts source |
| distribution | A published version yields a valid market index | `tests/checks/release/market-index.test.mjs` :: a generated index validates against the pinned host and installs a version |
| distribution | The install surface is the host's own | `tests/contracts/install-surface.spec.mjs` :: README opens its install section with the three host commands |
| distribution | A repository market index matches the manifest or is absent | `tests/checks/release/market-index.test.mjs` :: a committed market-index.json matches the manifest when it exists |
| distribution | Hand-edited release carriers state the current version | `tests/checks/release/install-literals.test.mjs` :: the hand-edited release carriers match the pack version on this tree |
| distribution | Install troubleshooting rows name only entrances the CLI accepts | `tests/contracts/doc-contract.spec.mjs` :: the README no-workspace row names only entrances that accept the flag |
| distribution | The shipped surface has one owner | `tests/lib/case/shipped-surface.e2e.mjs` :: shippedFiles matches pnpm pack --dry-run --json for the live manifest |
| distribution | Shipped carriers name the phase and gate contract | `tests/contracts/carrier-consistency.spec.mjs` :: every phase reachable from the state model is reachable from a shipped Lead skill |
| distribution | A case's agent identity is the whole tuple | `tests/lib/gates/agent-pack.e2e.mjs` :: a different agent_pack name or asset digest is a mismatch |
| distribution | The decision page never renders a case scalar as structure | `tests/lib/delivery/pack.e2e.mjs` :: a brief the gate rejects renders as degraded, never as a clean page |
| distribution | BizSim presets declare non-interleaving order and localized jargon-free descriptions | `tests/contracts/presets.spec.mjs` :: presets define localized descriptions and avoid exposing internal worker presets without clear framing |
| distribution | Pack peerDependencies and root devDependencies mirror declared host packages | `tests/checks/gates/framework.test.mjs` :: checkPack enforces exact peerDependencies and root devDependencies mirroring against patches and client.inject |
| distribution | Shipped preset patches and skill catalogs stay within resident context byte ceilings | `tests/contracts/presets.spec.mjs` :: assembled resident prompt surface stays within lead, total patch, and skill catalog byte ceilings |
| expert-panel | Rubric precedes verdicts | `tests/lib/gates/artifact-gates.spec.mjs` :: panel gate requires the brief to name Basis and scenario inputs |
| expert-panel | Verdicts are independent and structured | `tests/lib/gates/artifact-gates.spec.mjs` :: panel gate rejects content-free verdicts |
| expert-panel | The chair preserves dissent | `tests/lib/gates/gates.spec.mjs` :: checkPanel accepts Chinese split/dissent consensus phrasing when verdicts differ while still rejecting false unanimity |
| host-boundary | The pack imports only public DSH packages | `tests/checks/gates/repo-gates.test.mjs` :: host-boundary gate catches a vendor/dsh import |
| host-boundary | DSH source is a pinned submodule | `tests/checks/gates/framework.test.mjs` :: vendor/dsh is a pinned submodule, not tracked source |
| host-boundary | The host half reads the effective session directory from the public service | `tests/lib/host/host-directory.spec.mjs` :: the public working-directory service wins over the session header |
| host-boundary | The host half records a portable present receipt | `tests/lib/host/host-receipt.spec.mjs` :: a presented file in a case gets one relative receipt |
| host-boundary | The bundle defaults the GUI to Chinese | `tests/contracts/locale-default.spec.mjs` :: the bundle sets a Chinese locale base that a profile or user preference overrides |
| host-boundary | Profile Cordis config customizes the default BizSim workspace directory name | `tests/lib/host/host-default-workspace.spec.mjs` :: profile Cordis config customizes default workspace leaf name across bootstrap, GET /bizsim/workspace, and POST /bizsim/workspace/default, and invalid names fail closed |
| host-boundary | The host half emits structured runtime decision and tool observation traces through ctx.logger | `tests/lib/host/host-trace-log.spec.mjs` :: apply(ctx) wires exporter, egress denial, headless HITL, Cockpit 4xx, and tools/result without appending custom Session events |
| host-boundary | The host half persists redacted bounded host logs via ctx.logger.exporter | `tests/lib/host/host-trace-log.spec.mjs` :: installHostLogExporter persists bizsim:* and host warn/error, skips noisy non-bizsim info, and rotates at maxBytes |
| legacy-runs | Legacy runs keep their contract | `tests/cli/frame-decision.e2e.mjs` :: a legacy run without H0 confirm stays pending and cannot advance |
| legacy-runs | The v8 structure gate follows the current phase | `tests/lib/run/on-demand.e2e.mjs` :: the current structure gate follows the current phase and run type |
| legacy-runs | A v8 case starts without later-phase artifacts | `tests/lib/run/on-demand.e2e.mjs` :: a v8 init has no later-phase real artifacts |
| legacy-runs | The v8 frame carries the H0 question | `tests/lib/run/on-demand.e2e.mjs` :: the v8 frame gate requires the H0 question |
| legacy-runs | A legacy run has no identity-record obligation | `tests/lib/run/run-record.spec.mjs` :: a legacy run has no record obligation and is skipped, not passed |
| legacy-runs | A legacy rerun fails and points to a new run | `tests/lib/run/failure-rerun.e2e.mjs` :: rerun is refused on a legacy run and outside the material phases |
| legacy-runs | A legacy run keeps the pre-v7 validated gate set | `tests/lib/run/run-record.spec.mjs` :: a legacy decision_review keeps the pre-v7 validated set |
| legacy-runs | A legacy run delegates research | `tests/hitl/egress.spec.mjs` :: a legacy run delegates |
| legacy-runs | A v7 case keeps the 19-file structure gate | `tests/lib/run/on-demand.e2e.mjs` :: the v7 structure gate keeps the 19-file list |
| legacy-runs | A v8 case keeps its pre-v9 structure set | `tests/lib/run/on-demand.e2e.mjs` :: a v8 run keeps its structure gate without the brief |
| legacy-runs | A v8 case keeps its pre-v9 FINAL | `tests/lib/gates/brief.e2e.mjs` :: a v8 FINAL keeps the twelve-section list and needs no region |
| legacy-runs | A v7 case keeps its root shims | `tests/lib/run/on-demand.e2e.mjs` :: the reference move keeps the v7 root shims beside reference/ |
| run-gates | PEV gate requires a passing verdict | `tests/lib/run/comparison-set.e2e.mjs` :: the third failed attempt exhausts the retry cap and terminal-blocks the route |
| run-gates | PEV pass requires hook coverage | `tests/lib/gates/pev-contract.e2e.mjs` :: PEV gate rejects empty hooks, missing results, and a failing hook under pass |
| run-gates | PEV pass requires disposition, identity, and attempt cap | `tests/lib/gates/pev-contract.e2e.mjs` :: PEV gate rejects a fourth attempt, a fake validator, and an undisposed finding |
| run-gates | Advance enforces the phase acceptance gates | `tests/cli/lifecycle.e2e.mjs` :: reviewed without FINAL stays reviewed, and the failure names the gate |
| run-gates | bsim check evaluates one named gate | `tests/cli/surface.e2e.mjs` :: check requires --gate and never prints a bare PASS |
| run-gates | A failed standalone check is audited | `tests/cli/surface.e2e.mjs` :: a failing check appends an audit row and touches no state; a pass stays silent |
| run-gates | The trace gate requires a completed turn with provable provenance | `tests/cli/surface.e2e.mjs` :: trace gate rejects a failed last turn and a missing cwd |
| run-gates | The trace gate reports child session evidence | `tests/lib/evidence/trace.spec.mjs` :: trace gate rejects a role-clone child in a full run |
| run-gates | The trace gate requires the run goal at close | `tests/lib/evidence/trace.spec.mjs` :: trace gate requires a completed run goal at close |
| run-gates | Publishing requires a present record | `tests/lib/delivery/publish.spec.mjs` :: publishing requires a present record for FINAL |
| run-gates | The current validated phase requires the candidate plan gate | `tests/lib/gates/comparison-round.e2e.mjs` :: a confirmed multi-member set advances to validated and records H2 |
| run-gates | The pack gate fails a mismatched agent pack | `tests/lib/gates/agent-pack.e2e.mjs` :: a pack mismatch fails the gate and refuses a state write |
| run-gates | A current-schema case requires the decision brief | `tests/lib/gates/brief.e2e.mjs` :: structure requires the brief at simulated for v9 |
| run-gates | A gate reads document structure, not fenced text | `tests/lib/gates/artifact-gates.spec.mjs` :: a heading inside a fenced block does not satisfy the gate |
| run-gates | The artifact grammar is one contract | `tests/lib/gates/grammar-corpus.spec.mjs` :: every invalid document fails its real gate with the rule id it declares |
| run-gates | Inline code hides a table-cell pipe and comment opening | `tests/lib/gates/grammar-corpus.spec.mjs` :: table cells keep a pipe inside inline code |
| run-gates | Inline code hides a comment close | `tests/lib/gates/grammar-corpus.spec.mjs` :: an inline-code comment close stays inside the comment |
| run-gates | Every case document read is contained | `tests/lib/gates/artifact-gates.spec.mjs` :: the final gate refuses a FINAL outside the case |
| run-gates | Repository domain linter enforces case I/O and invariant boundaries via AST | `tests/checks/gates/document-only.test.mjs` :: a bare case read or write in any case-domain module fails no-raw-case-fs |
| run-gates | AST domain linter enforces no-silent-error-collapse and no-unchecked-json-deref | `tests/checks/gates/document-only.test.mjs` :: no-silent-error-collapse and no-unchecked-json-deref catch silent collapse and raw JSON derefs |
| run-gates | Static shape gate enforces strictNullChecks over core boundary modules | `tests/checks/gates/static-shapes.test.mjs` :: strictFiles check catches unguarded nullable dereferences and fails on missing strict targets |
| run-gates | Adoption guard verification inspects brief.call.recommendation and fails closed on corrupt DECISION.json | `tests/lib/run/adoption-guard.e2e.mjs` :: corrupt or null DECISION.json fails closed on adoption |
| run-gates | Artifact grammar parser enforces exact inline code delimiters, whitespace-only closing fences, comment reopen re-stripping, and G11 delimiter row width | `tests/lib/gates/grammar-combinatorial.spec.mjs` :: multiline comment reopen on closing line and fence line with trailing text stay invisible |
| run-gates | Publish failure audit covers receipt containment and read errors | `tests/lib/delivery/publish.spec.mjs` :: G17/G18: publish rejects a cross-workspace receipt or escaping symlink receipt naming its rule id |
| run-gates | Basis gate fails closed on corrupt, missing, or escaped state.json | `tests/lib/gates/adversarial-matrix.spec.mjs` :: checkBasis fails closed when state.json is corrupt or symlink-escaped even with valid BASIS artifacts |
| run-gates | Manual drift distinguishes unreadable manual files from missing files | `tests/lib/run/run.spec.mjs` :: manualDrift classifies EACCES and EISDIR manual files as unreadable, not missing |
| run-gates | AST error-collapse and JSON-dereference rules cover tail fallbacks, empty containers, and multi-statement JSON.parse | `tests/checks/gates/document-only.test.mjs` :: no-silent-error-collapse and no-unchecked-json-deref catch silent collapse and raw JSON derefs |
| run-gates | Strict null-check floor includes client surfaces and Bug-227..247 domain modules | `tests/checks/gates/static-shapes.test.mjs` :: strictFiles check catches unguarded nullable dereferences and fails on missing strict targets |
| run-gates | A PEV iteration always names its next step | `tests/lib/gates/artifact-gates.spec.mjs` :: pev gate still requires a Next section when the Disposition table is absent |
| run-gates | A required artifact exists only as a regular file | `tests/lib/gates/artifact-gates.spec.mjs` :: structure fails when a required path is a directory instead of a regular file |
| run-gates | A panel seat is a distinct lens with a declared verdict | `tests/lib/gates/artifact-gates.spec.mjs` :: panel needs three distinct lenses, not three files |
| run-gates | A lane iteration number names exactly one directory | `tests/lib/gates/artifact-gates.spec.mjs` :: pev rejects two lane directories that name the same numeric iteration |
| run-gates | CURRENT.md is derived, singular, and complete | `tests/lib/run/state.e2e.mjs` :: CURRENT.md fails when the Question or posture diverges and when a field repeats |
| run-gates | The compass Gate line is derived from the gate owner | `tests/lib/run/state.e2e.mjs` :: the compass Gate line names exactly the gates phaseGates returns |
| run-gates | PEV validator evidence accepts bare-UUID validator child session ids | `tests/lib/gates/pev-contract.e2e.mjs` :: PEV gate accepts bare-UUID validator child session and rejects non-validator bare-UUID |
| run-gates | PEV-A templates omit header backticks and PEV gate detects Lead tampering with VALIDATE.md | `tests/lib/gates/pev-contract.e2e.mjs` :: PEV-A PLAN template placeholders round-trip cleanly and pev gate detects Lead tampering with VALIDATE.md |
| deployment | Setup resolves the default workspace | `tests/cli/setup.e2e.mjs` :: setup --create makes a missing workspace and refuses without it |
| deployment | Run-set discovery resolves a workspace | `tests/cli/read-path.e2e.mjs` :: an explicit workspace resolves to its runs container |
| deployment | bsim start resolves a workspace and launches the profile | `tests/cli/start.e2e.mjs` :: start --dry-run plans the native profile launch with BSIM_WORKSPACE |
| deployment | Uninstall removes the deployment record only | `tests/cli/uninstall.e2e.mjs` :: uninstall removes only the setup record and leaves the profile patch byte-identical |
| deployment | The run-local resolvers agree on one branch | `tests/cli/resolver.e2e.mjs` :: both resolvers name the same branch for each condition |
| deployment | bsim names the branch it resolved | `tests/cli/resolver.e2e.mjs` :: the CLI answers DIRECT when nothing resolved it |
| deployment | Doctor reports a profile without a Web surface | `tests/cli/setup.e2e.mjs` :: doctor fails a profile that carries the pack but no Web surface |
| deployment | Setup refuses to replace a directory that is not a profile | `tests/cli/setup.e2e.mjs` :: setup refuses to replace a directory that is not a profile |
| deployment | Doctor reports a preset skill root with no skill file | `tests/cli/setup.e2e.mjs` :: doctor fails when the installed pack has no skill files |
| deployment | One resolver decides what a workspace input is | `tests/cli/workspace-resolve.spec.mjs` :: a run set is refused as a workspace and the parent is named |
| deployment | A workspace write refuses a run set | `tests/cli/init-workspace.e2e.mjs` :: init refuses a run set and writes a nested run set nowhere |
| deployment | A rejected init leaves the workspace unchanged | `tests/cli/case-creation.e2e.mjs` :: init refuses an invalid slug before it creates a run set |
| deployment | A failed adopt leaves no partial case | `tests/lib/case/adopt.spec.mjs` :: a throwing copy leaves no target and no staging directory |
| deployment | A case target is not a run-set directory | `tests/cli/export.e2e.mjs` :: import refuses the run-set root as a case target |
| deployment | The setup registry preserves every profile record | `tests/cli/env.spec.mjs` :: a setup registry keeps a record for a prototype-key profile name |
| deployment | Setup verifies the recorded CLI exists | `tests/cli/setup.e2e.mjs` :: setup refuses a pack layer without scripts/bsim/cli.mjs |
| deployment | The resolved default home is a protected root | `tests/cli/init-workspace.e2e.mjs` :: init refuses the default global DSH home when DSH_HOME is unset |
| deployment | Every DSH-owned home is a protected root | `tests/cli/init-workspace.e2e.mjs` :: init refuses the default global home even when another DSH_HOME is configured |
| deployment | Setup verifies the profile dependency and preset skills | `tests/cli/setup.e2e.mjs` :: setup refuses a pack layer with no preset skills |
| deployment | A case move judges the path components it was named | `tests/cli/commands-errors.e2e.mjs` :: migrate-case refuses a symlinked target parent |
| deployment | bsim adopt rejects overlapping source and target paths before staging | `tests/cli/adopt.e2e.mjs` :: adopt refuses when target workspace is inside source case |
| deployment | Archive restore refuses symlinked or non-object sidecar metadata | `tests/lib/case/case-archive.spec.mjs` :: restore refuses a symlinked or non-object archive sidecar |
| run-protocol | Phases advance only through bsim | `tests/cli/surface.e2e.mjs` :: advance refuses a phase jump and leaves state unchanged |
| run-protocol | state.json has exactly one writer | `tests/cli/concurrency.e2e.mjs` :: a held lock fails a second writer closed, then the writer proceeds |
| run-protocol | A writer's lock wait is a deployable budget | `tests/cli/concurrency.e2e.mjs` :: a lock-wait budget wider than the hold still yields exactly one owner |
| run-protocol | A malformed wait budget is refused before the writer waits | `tests/cli/concurrency.e2e.mjs` :: an invalid lock-wait budget fails closed instead of waiting forever |
| run-protocol | BP and Basis are frozen | `tests/lib/run/run.spec.mjs` :: structure gate rejects a Basis changed after freeze |
| run-protocol | A frozen BP copy names its source | `tests/lib/run/bp-source.spec.mjs` :: init records the BP basename, digest, and capture time |
| run-protocol | Persisted case evidence carries portable paths | `tests/lib/evidence/trace.spec.mjs` :: the derived trace keeps the machine out of the case |
| run-protocol | The effective agent preset is the last selection event | `tests/lib/evidence/trace.spec.mjs` :: a later seat selection satisfies the Lead preset gate |
| run-protocol | Headless HITL answers are run-scoped and fail closed | `tests/hitl/hitl.spec.mjs` :: headless HITL fails closed when the answer file is absent |
| run-protocol | Decisions carry provenance | `tests/cli/surface.e2e.mjs` :: decide records who supplied the decision |
| run-protocol | H2 disposition is recorded at the review route | `tests/lib/run/h2-no-candidate.e2e.mjs` :: a no-candidate finalize H2 accepts all four dispositions |
| run-protocol | Runs are listed without selecting a latest | `tests/cli/runs.e2e.mjs` :: list shows every run without selecting a latest |
| run-protocol | The run index is derived data | `tests/cli/runs.e2e.mjs` :: index is derived and never writes state |
| run-protocol | H0 writes a confirmed frame | `tests/cli/frame-decision.e2e.mjs` :: confirm after revise reveals the exact question and advances |
| run-protocol | The Basis is authorized before simulation | `tests/lib/run/human-control.e2e.mjs` :: a stale Basis authorization fails and a matching one passes |
| run-protocol | The review route is a human decision | `tests/lib/run/human-control.e2e.mjs` :: the review gate requires a non-stop route at reviewed |
| run-protocol | Decision options are finite and phase-bound | `tests/lib/run/human-control.e2e.mjs` :: unknown options and wrong phases append no row |
| run-protocol | Evidence names the iteration and digest it used | `tests/lib/gates/iteration-binding.e2e.mjs` :: a stale assessment iteration or digest fails the assessment gate |
| run-protocol | PEV follows the active candidate | `tests/lib/gates/comparison-round.e2e.mjs` :: the pev gate aggregates every confirmed member in the current round |
| run-protocol | PEV binds the digest it verified | `tests/lib/gates/iteration-binding.e2e.mjs` :: a stale PEV-A basis digest fails |
| run-protocol | Candidate decisions are finite and name a real candidate | `tests/lib/run/comparison-set.e2e.mjs` :: retry reconfirmation opens after an owner PLAN revision, with unchanged membership |
| run-protocol | A block is a human-routed control state | `tests/lib/run/failure-rerun.e2e.mjs` :: only a human block_disposition changes the blocked status |
| run-protocol | Feedback carries a finite route | `tests/lib/run/failure-rerun.e2e.mjs` :: feedback routes are finite |
| run-protocol | Research results are recorded with provenance | `tests/lib/method/research.e2e.mjs` :: plan, approve, record, and accept form one auditable batch |
| run-protocol | The case compass is derived | `tests/lib/run/navigation.e2e.mjs` :: the compass is derived, route-aware, and byte-identical |
| run-protocol | The entry skill resolves from the case state | `tests/lib/run/navigation.e2e.mjs` :: the resolver covers every reachable state and route |
| run-protocol | The H0 question is the cover question | `tests/lib/run/navigation.e2e.mjs` :: the question is pending until H0 explicitly confirms RUN.md |
| run-protocol | The case entry is bounded | `tests/contracts/doc-contract.spec.mjs` :: the case router stays inside the entry budget and keeps the invariants |
| run-protocol | The run-set view uses case language | `tests/cli/runs.e2e.mjs` :: the run-set view says case and keeps run_id in JSON |
| run-protocol | The run-set index is manual and derived | `tests/cli/runs.e2e.mjs` :: the run-set index is manual and byte-identical when nothing changed |
| run-protocol | bsim calc reads only numeric basis values | `tests/lib/method/calc.spec.mjs` :: numericBasisValues skips rules, statements, and gaps |
| run-protocol | A run's identity record is write-once | `tests/lib/run/run-record.spec.mjs` :: init writes a matching identity record and a versioned state |
| run-protocol | A current run's rerun is a material iteration | `tests/lib/run/failure-rerun.e2e.mjs` :: rerun archives evidence, increments the iteration, and returns to basis |
| run-protocol | Current research is one approved, frozen batch | `tests/hitl/egress.spec.mjs` :: only an exact approved URL is allowed before H1 |
| run-protocol | A run records and enforces its agent pack | `tests/lib/gates/agent-pack.e2e.mjs` :: a v10 run records the pack and passes the pack gate |
| run-protocol | A case entry and discovery are relocatable | `tests/lib/case/portability.e2e.mjs` :: a moved case runs with BSIM_PACK and names a bad one |
| run-protocol | A closed run is unpublished until publish | `tests/lib/delivery/publish.spec.mjs` :: a v10 closed run must be closed_unpublished before publish |
| run-protocol | Publish accepts a portable present receipt | `tests/lib/delivery/publish.spec.mjs` :: a receipt that disagrees with a readable log fails closed |
| run-protocol | A case continues under a compatible pack by explicit acceptance | `tests/lib/case/compat.e2e.mjs` :: a same-schema drift is refused until accept-pack records the current identity |
| run-protocol | A case migrates by copy-forward | `tests/lib/case/compat.e2e.mjs` :: migrate-case copies forward and never rewrites the source |
| run-protocol | A case cannot be created inside a DSH-owned root | `tests/cli/setup-data.e2e.mjs` :: init and index refuse DSH-owned roots |
| run-protocol | A closed run keeps a frozen trace summary | `tests/lib/evidence/trace.spec.mjs` :: a closed run keeps its projection when the home is gone |
| run-protocol | Session-log access uses one supported-generation adapter | `tests/lib/evidence/session-adapter.e2e.mjs` :: an unknown generation is reported as unsupported |
| run-protocol | The trace gate identifies a Lead run without prompt prose | `tests/lib/evidence/trace.spec.mjs` :: trace gate accepts a session without the prose persona marker |
| run-protocol | The trace projection reports child sessions | `tests/lib/evidence/trace.spec.mjs` :: trace projection names a child session with its preset and depth |
| run-protocol | Full runs use fixed subagent roles | `tests/contracts/presets.spec.mjs` :: the Lead mounts four fixed role tools and no team rows |
| run-protocol | A run has one durable goal | human: the first-turn goal create is a skill procedure; the 2026-11-11 goal probe recorded a create and round on the first human turn, and the trace test proves the terminal gate |
| run-protocol | The run goal yields at every human checkpoint | human: the no-advance/no-write HITL rule is procedural; the goal probe recorded a pending answer turn, and the skills state the rule |
| run-protocol | Export writes a verifiable case package | `tests/cli/export.e2e.mjs` :: export writes a manifest-first tar with hashes and no session log |
| run-protocol | Import verifies a package and creates a new case | `tests/cli/export.e2e.mjs` :: import round-trips a case and leaves the source unchanged |
| run-protocol | Archive, restore, and purge are explicit lifecycle commands | `tests/cli/archive.e2e.mjs` :: archive requires --yes, moves under .archive, and list hides it |
| run-protocol | User-facing run output follows the case language | `tests/contracts/executive-language.spec.mjs` :: the five presets carry the case-language output rule |
| run-protocol | A case records its delivery language | `tests/cli/case-creation.e2e.mjs` :: init resolves the interface locale, records its provenance, and warns on the default |
| run-protocol | Each completed phase ends with a five-line executive brief | human: 2026-10-28 单 turn 证明 5 行格式；完整 H0–H2 走查移交 issue 后置人工验收 |
| run-protocol | Each human checkpoint is one decision card | human: 完整 H0–H2 的三张卡走查尚未执行，移交 issue 后置人工验收 |
| run-protocol | A v11 run declares a run posture | `tests/lib/gates/frame-binding.spec.mjs` :: a v11 frame without a posture table fails |
| run-protocol | Run posture values are closed enums | `tests/lib/gates/frame-binding.spec.mjs` :: an unknown posture value fails |
| run-protocol | The compass names the run posture | `tests/lib/run/navigation.e2e.mjs` :: the compass names a declared posture |
| run-protocol | H0 creates the case from the BP it read | `tests/lib/run/run-settings.spec.mjs` :: the start skill sets the working directory before the bind |
| run-protocol | The archive move is a real-directory operation | `tests/lib/case/case-archive.spec.mjs` :: archive refuses a symlinked .archive destination |
| run-protocol | An imported case carries no foreign session pointer | `tests/lib/case/case-export.spec.mjs` :: import clears a foreign session pointer |
| run-protocol | Case-domain commands and helpers read and write through contained channels | `tests/lib/gates/artifact-gates.spec.mjs` :: appendContained refuses a symlinked leaf via O_NOFOLLOW and leaves outside targets intact |
| run-protocol | Case lifecycle moves, identity transfers, and external outputs use shared operation skeletons | `tests/cli/adopt.e2e.mjs` :: adopt refuses a symlinked target workspace/runs parent and a symlinked source |
| run-protocol | Case and JSON readers return discriminated ReadResult states without swallowing escapes | `tests/lib/method/read.spec.mjs` :: readTextResult and readJsonObject discriminate ok, absent, escaped, corrupt, and unreadable |
| run-protocol | Core boundary modules declare nullable signatures, branded path types, and exhaustive switches | `tests/lib/method/read.spec.mjs` :: assertNever rejects unexpected discriminated variants |
| run-protocol | State mutation commits state.json and derived CURRENT.md atomically | `tests/lib/run/state.e2e.mjs` :: mutateState does not commit state.json when deriving CURRENT.md fails |
| run-protocol | Rerun directory rotation rejects target collisions and rolls back partial moves | `tests/lib/run/failure-rerun.e2e.mjs` :: rerun leaves all iteration directories intact when history target already collides |
| run-protocol | HITL web egress guard fails closed on non-object research/plan.json | `tests/cli/cross-consumer-dirty-home.e2e.mjs` :: webEgressDecision denies null-JSON research/plan.json without throwing |
| run-protocol | Calc, research, and archive import readers reject non-object JSON explicitly | `tests/cli/adversarial-matrix.e2e.mjs` :: calc, research, and import fail with explicit object-JSON errors on null JSON instead of TypeError |
| run-protocol | Basis digest calculation fails closed on corrupt state or non-object sources ledger | `tests/cli/adversarial-matrix.e2e.mjs` :: bsim digest refuses corrupt state.json and non-object sources.json |
| run-protocol | Session log streaming readers skip non-object JSONL rows without crashing | `tests/lib/evidence/session-log.spec.mjs` :: skips non-object JSONL rows such as null, scalars, and arrays without crashing |
| run-protocol | Formula calculation accepts only finite numbers and non-empty numeric strings | `tests/lib/method/calc.spec.mjs` :: computeMetric rejects null, empty string, boolean, and array parameters as not numeric |
| run-protocol | A rerun commits as one transaction | `tests/lib/run/failure-rerun.e2e.mjs` :: rerun leaves iteration directories untouched and retryable when state/compass commit fails |
| run-protocol | init refuses a question that would break RUN.md structure | `tests/cli/lifecycle.e2e.mjs` :: bsim init rejects a question that would change RUN.md structure and leaves no case directory |
| run-protocol | A decision id is issued once and never reused | `tests/lib/run/run.spec.mjs` :: a duplicate DEC id fails and a deleted id is never reused |
| run-protocol | A path target is a string without NUL | `tests/lib/run/paths.spec.mjs` :: assertContainedPath rejects a non-string and a NUL-bearing target |
| run-protocol | A case archive excludes DSH session logs | `tests/cli/export.e2e.mjs` :: export never includes a DSH session log even when one sits inside the case |
| run-protocol | A CLI command refuses a malformed flag or a wrong-kind artifact by name | `tests/cli/runs.e2e.mjs` :: index refuses a directory or unreadable INDEX.md with a named error |
| run-protocol | A command names a missing or unreadable artifact | `tests/cli/commands.spec.mjs` :: digest and calc name a missing artifact instead of leaking ENOENT |
| run-protocol | A machine fact precedes the user note in a decision row | `tests/lib/run/human-control.e2e.mjs` :: a note cannot shadow the recorded basis_digest |
| run-protocol | An accepted question reads back verbatim | `tests/cli/lifecycle.e2e.mjs` :: a structural single-line question is refused or read back verbatim after H0 confirm |
| run-protocol | Multi-role trajectory diagnosis analyzes a run's session tree read-only from its bucket or a DSH export ZIP | `tests/lib/evidence/trajectory-diagnose.spec.mjs` :: diagnoseRun isolates its workspace bucket, computes per-role ledger, detects smells/projection drift, and correlates host logs |
| scenario-model | Scenarios include a base and an alternative | `tests/lib/gates/scenario.spec.mjs` :: scenario matrix needs a base, or a base-only reason |
| scenario-model | Derived metrics are computed, not narrated | `tests/lib/gates/scenario.spec.mjs` :: derived metrics need a formula and a B-* input |
| scenario-model | Derived metrics use a registered formula | `tests/lib/method/calc.spec.mjs` :: the registered formulas compute their declared values |
| scenario-model | The calculator includes a human-efficiency formula | `tests/lib/method/calc.spec.mjs` :: the human-efficiency formula is registered and computes CNY per person |
| scenario-model | Non-SaaS cases may explicitly disclose when closed derived formulas do not apply | `tests/lib/gates/scenario.spec.mjs` :: non-SaaS CNY case passes scenario gate honestly without fabricating bogus EUR cac metric |
| simulation-basis | Every run owns one Basis ledger | `tests/lib/run/run.spec.mjs` :: init creates a structurally valid run |
| simulation-basis | Basis rows declare role, use, and readiness | `tests/lib/run/run.spec.mjs` :: basis gate rejects blank row fields and a bad decision-critical route |
| simulation-basis | Every Basis source has an id and a ledger | `tests/lib/gates/sources.spec.mjs` :: a valid source ledger, coverage, and Basis refs pass the sources gate |
| simulation-basis | Source readiness and sensitivity are declared | `tests/lib/gates/sources.spec.mjs` :: a secret source fails the gate |
| simulation-basis | Basis rows resolve source ids | `tests/lib/gates/sources.spec.mjs` :: an unknown source_ref fails and names the row |
| simulation-basis | The Basis digest covers the source ledger | `tests/lib/gates/sources.spec.mjs` :: a v2 digest ignores a readiness-only flip on a 7-column Sources table |
| simulation-basis | Basis constraints cite the H0 frame | `tests/lib/gates/frame-binding.spec.mjs` :: a constraint and a preference resolve to the H0 frame |
| simulation-basis | Captured research is a reference-only source until accepted | `tests/lib/method/research.e2e.mjs` :: captured research is reference-only until a human accepts it |
| simulation-basis | A restricted run fences the shell | `tests/hitl/egress.spec.mjs` :: a restricted run fences the shell to the case CLI |
| simulation-basis | Basis rows declare a closed role, materiality, and use_mode | `tests/lib/gates/artifact-gates.spec.mjs` :: basis gate names an unknown role, materiality, and use_mode instead of silently disabling its critical rules |
| simulation-basis | frame_ref belongs to the frame roles | `tests/lib/gates/frame-binding.spec.mjs` :: a non-frame role with a resolvable frame_ref fails the basis gate |
| simulation-basis | SRC-1 is the BP whose fingerprint the run froze | `tests/lib/gates/sources.spec.mjs` :: SRC-1 is the BP: a drifted sha256, a non-bp kind, or an absent SRC-1 fails the sources gate |
| simulation-basis | Both source views declare the same closed values | `tests/lib/gates/sources.spec.mjs` :: the Markdown Sources view rejects an unknown kind, readiness, or sensitivity, including secret |
| simulation-basis | A table declares each id once and both Basis views agree | `tests/lib/gates/artifact-gates.spec.mjs` :: the two Basis views must agree on every declared field |

The sole-writer row proves a **detectable inconsistent edit**, not authorship: a
coherent edit that also repairs `CURRENT.md` and the digests is not
distinguishable from a legitimate write without a trusted external log. That is
the honest limit recorded in [CHARTER §2](../../CHARTER.md); do not read the row as
"hand edits are impossible".

## See also

- What the faces mean: [evaluation](../engineering/evaluation.md)
- Where the contracts live: [openspec specs](../../openspec/specs/run-protocol/spec.md)
- A concern-grouped reading map: [run-protocol-map](run-protocol-map.md)
