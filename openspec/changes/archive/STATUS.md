# Archive status — history, not current authority

> Read this first. `openspec/specs/` is the current contract. This directory is a
> dated record of what each change concluded when it landed; a later decision may
> replace a clause here without editing the archived text. When this file and
> `openspec/specs/` disagree, the specs win.

## How to read an archived change

- “New runs are vN” is an era fact, not a current rule. The current run schema is
  v11; the pack supports v7..v11.
- A change with `Removed: 0` can still have been superseded by a later change.
- Do not copy an archived requirement into a new proposal. Cite the current spec.
- Do not edit an archived conclusion. Add a row here or a banner on the affected
  proposal instead; the conclusion stays as landed.

## Run-schema eras

| Era | Landed | Representative change | What it added |
|---|---|---|---|
| v1 | 2026-10-22 | `2026-10-22-run-record-and-index` | write-once identity record and schema version |
| v2 | 2026-10-22 | `2026-10-22-source-ledger-and-handling` | source ledger and `SRC-*` ids |
| v3 | 2026-10-22 | `2026-10-22-human-control-gates` | H0/H1/H2 human gates |
| v4 | 2026-10-22 | `2026-10-22-artifact-iteration-binding` | iteration and digest headers |
| v5 | 2026-10-22 | `2026-10-22-assessment-did-settlement` | D-ID settlement rule |
| v6 | 2026-10-22 | `2026-10-22-deterministic-calculator` | formula registry and calculator |
| v7 | 2026-10-22 | `2026-10-22-candidate-plan-minimum` | candidate plan levels |
| v8 | 2026-10-23 | `2026-10-23-on-demand-artifacts` | phase-aware init and structure |
| v9 | 2026-10-23 | `2026-10-23-decision-brief-minimum` | authored `DECISION.json` and rendered brief |
| v10 | 2026-10-25 | `2026-10-25-case-portability` | pack identity, relocatable entry, `closed_unpublished` |
| v11 | 2026-11-12 | `2026-11-12-bilingual-run-language` | delivery language and closed-enum run posture (`frame/GOAL.md`) |

`v1..v6` are historical contracts; `v7..v11` remain in the support range. The
era table is a reading aid, not a second compatibility table.

## Superseded or amended

The successor column is the authority to follow. “What no longer holds” names the
part that was replaced; the surviving conclusion is still useful provenance.

| Change | Status | Superseded / amended by | What no longer holds | What still holds |
|---|---|---|---|---|
| `2026-10-22-acceptance-satisfiable` | partial | D12; current `decision-brief` | FINAL only at `validated`/`closed` | final gate requires the H2 disposition; FINAL is allowed from `reviewed` |
| `2026-10-22-client-cockpit` | partial | D29/D39/D43/D57 | one right-sidebar tab as the whole cockpit surface | one projection, no browser scan, no write path |
| `2026-10-22-gate-contract-run-protocol` | partial | current `run-protocol`; D84 | trace “BizSim Lead persona”; no-candidate H2 folded into H1 | gate provenance and phase checks |
| `2026-10-22-gate-spec-conformance` | partial | current `scenario-model` | base plus alternative is always required | open-gaps and top-strengths fixes |
| `2026-10-22-human-control-gates` | partial | D84 | H0 seeding, Basis Ask, and no-candidate H2 as landed | H0/H1/H2 decision rows |
| `2026-10-22-publish-requires-present` | partial | D68/D76 | log-only evidence; unset `DSH_HOME` fails | close → present → publish |
| `2026-10-23-agent-navigation` | partial | D84 | init seeds a pending question and H0 always replaces it | compass, entry skill, bounded entry |
| `2026-10-23-bilingual-locale` | partial | D65 | bundle sets `locale.preference: zh` | Chinese copy with English identifiers |
| `2026-10-23-case-workspace-view` | partial | D43 | no cockpit cases home | case language and manual derived index |
| `2026-10-23-decision-brief-minimum` | partial | v10 | new runs use `run_schema_version: 9` | v9 brief, render, readiness boundary |
| `2026-10-24-legacy-runs-core` | partial | D84 | legacy H0 without explicit confirmation | legacy gate skip and no-migration |
| `2026-10-25-case-portability` | partial | D69 | digest match as the compatibility unit | v10 identity, relocatable entry, `closed_unpublished` |
| `2026-10-25-cockpit-process` | partial | `2026-10-28-executive-cockpit` | process tab renders gate names/results in the main list | process document, no answer control |
| `2026-10-25-run-gates-2` | partial | D76 | log-only publish evidence | failure ledger and trace gate |
| `2026-10-25-run-protocol-slim-brief` | partial | v10 | new runs use v9 | current-only brief requirement |
| `2026-10-25-standalone-bootstrap` | partial | D67 | default case root `<home>/cases` | isolated home/profile, doctor, data outside pack |
| `2026-10-27-session-evidence-adapter` | amended | D76; `2026-10-28-streaming-session-log` | D72’s receipt-preferred wording (not the adapter) | v3/v4 adapter, no prompt-prose trace |
| `2026-10-29-new-simulation-entry` | partial | D83 / `2026-10-30-case-entry-integrity` | cleanup could remove a winner's completed case | route, entry UI, `not_ready` state |
| `2026-11-13-h0-bind-order` | amended | closeout evidence correction | the live bind was tool-call seq 130 with `--id` (seq 129 is the assistant message); the evidence class is accepted-contract consistency + controlled observation | the cwd-before-bind order and the unchanged attach proof |
| `2026-11-13-session-binding-ownership` | amended | `2026-11-13-session-open-view` | opening a linked case is no longer a bind request; it uses `mode: view` | the owner guard, idempotent repeat, and auto-link refusal |

Rows marked “partial” keep a current contribution. Do not discard the whole
change just because one clause moved.

## Process-only archive

These changes have no spec delta. They define how the repository works, not how a
case runs; keep them for provenance and do not read them as runtime contract.

- `2026-12-04-fix-case-tar-long-cjk-paths` — BUG-451: added POSIX.1-2001 PAX `'x'` extended header emission (`buildEntryChunks`/`buildPaxPathPayload`) and strict PAX `'x'` + GNU `'L'` decoding (`readTar`/`parsePaxPath` with 64 KiB header / 4096 B path bounds, `safeArchivePath` enforcement, and malformed/nested/dangling header rejection) in `packages/bizsim-pack/src/lib/case-tar.mjs`, preserving byte-identical classic USTAR for <=100 B paths, conforming to `run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`. No spec delta.
- `2026-12-04-fix-init-atomicity-before-runs-marker` — BUG-447: extracted `renderValidatedRunMd` in `packages/bizsim-pack/src/lib/init.mjs` to validate `RUN.md` question syntax before creating `runs/`, and deferred `ensureRunsDir`/`writeRunSetMarker` in `packages/bizsim-pack/scripts/bsim/commands/lifecycle.mjs` until `initRun` succeeds on clean workspaces (preserving pre-existing `runs/` symlink checks), conforming to `platform/deployment::Case creation writes atomically under the workspace run set`. No spec delta.
- `2026-12-04-fix-pdf-extraction-fidelity` — BUG-437/442/443/444/445/450/466/473: hardened `packages/bizsim-pack/src/lib/ingest-pdf.mjs` with string/comment/hex-aware `splitContentBlocks` (preventing literal `BT`/`ET` truncation), `/Pages` tree `/Parent` `/Resources` inheritance with per-page font dictionary isolation, trailing-dot `Tf` font size & multiline/hex `<code...>`/`[<name...>]` `beginbfrange` parsing, `Td`/`TD`/`Tm` horizontal column-advance word spacing (`|dx| >= wordSpaceThreshold` without splitting negative TJ kerning), trailer/root `/Encrypt` verification + `/Length`-bounded stream extraction before `endstream`/`endobj` scanning, balanced-hex-token CID width preservation (`>= 4` hex digits for 2-byte codes + ASCII fallback), inline `/Font` dictionary CMap extraction, and FlateDecode PNG (`/Predictor 10..15`) & TIFF (`/Predictor 2`) unfiltering + cross-object ObjStm resolution for `/ToUnicode`, conforming to `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`. No spec delta.
- `2026-12-04-fix-export-preserve-materials-manifest` — BUG-432: removed `'manifest.json'` from basename `SKIP_NAMES` in `packages/bizsim-pack/src/lib/case-export.mjs` and filtered only root-level `file.path !== MANIFEST_NAME` so `bsim export` / `bsim import` preserves `input/materials/manifest.json` verbatim while continuing to exclude stray root `manifest.json`, conforming to `run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`. No spec delta.
- `2026-12-04-fix-intake-ingest-format-fidelity` — BUG-430/431: hardened `packages/bizsim-pack/src/lib/ingest-pdf.mjs` (`/Length`-bounded stream slice preventing binary `0x0d`/`0x0a` truncation, `/Type /ObjStm` unpacking, per-page `/Resources /Font` CMap isolation, balanced `<<...>>` dict skipping + `/ActualText` decoding, `(tx, ty)` `Td`/`TD` newline threshold, and `Tm` y-shift line breaks), `ingest-ooxml.mjs` (balanced `<w:tbl>`/`<w:tr>`/`<w:tc>`/`<w:p>` scanning, typed `<w:br>` and non-self-closing `<a:br>...</a:br>` breaks), and `ingest.mjs` (`|` escaping in directory `BP.md` index tables), conforming to `run/lifecycle::Intake ingest copies and converts closed-format documents or directories into a workspace inbox`. No spec delta.
- `2026-12-04-fix-intake-client-dsh-contract` — BUG-425/426/427/428/429: aligned `intake-actions.mjs::importFolderForSession` with DSH `captureInsertion()`/`insertText(text, span)` + `setDraft` fallback, wired `ctx.get('conversation')?.resolveDraftAttachments` into `QuickstartDock` so native `.xlsx` attachments show amber Excel guidance instead of `docReady`, kept active folder-import and `default-workspace` cues visible after idle dismiss, switched to real `IconFolderOpenOutlineRegular` with `.bsim-toolbar-entry` nowrap and borderless `.bsim-intake-strip--cue-only`, and shared Lead host-default preset gating across `ImportFolderEntry` plus sync/async error catching on `onUseDefaultWorkspace()`, conforming to `cockpit/ui::Blank Lead Quickstart dock and case document actions stay scoped and draft-only`. No spec delta.
- `2026-12-03-green-baseline-and-anti-drift` — process-only green baseline recovery and anti-drift engineering safeguards (`x-conforms-to: cockpit/projection::Single host projection store stays read-only and race-safe`): added `--strict-warnings` and warning-count summary in `checks/verify/verify.mjs`, upgraded `tools/dev/hooks/pre-push` (`verify --strict-warnings` + `test:coverage` + `test:mutants`) and `.github/workflows/release-canary.yml`, added closeout `structureFn` + pack settlement notice in `tools/openspec/archive-change.mjs`, synced docs/decisions, removed dead `emptyCase` in `packages/bizsim-pack/src/cockpit/cases.mjs`, closed 12 host coverage gaps without loosening `coverage-baseline.json`, and refreshed `suite-census.json`, `artifact-manifest.json`, and `mutants/baseline.json`. No spec delta.
- `2026-12-03-defect-family-ledger` — process-only defect-family ledger and census hygiene (defect-family-loop 3/3): added `family: none` to `tools/backlog/templates/bug.md`, documented `family` in `_backlog/AGENTS.md`, added committed static ledger `probes/analyze/defect-families.json` (`BUG-337..BUG-424`), wired `--families` and JSON `families` aggregation into `probes/analyze/escape-rate.mjs` (documented in `probes/analyze/README.md`), and wired `censusErrors(root)` into `checks/gates/hygiene.mjs::checkHygiene(root)`. No spec delta.
- `2026-12-03-family-oracle-pilot` — process-only test/probe pilot (defect-family-loop 2/3): exported `judge` in `probes/e2e/consistency.mjs`, committed portable `tests/fixtures/consistency-known-bad/` (`failing: 1`, `exit 1`) documented in `tests/README.md`, added deterministic `fs.readSync` `N=10` vs `N=100` bounded-read proof in `session-log-cost.spec.mjs`, and added EN/EUR↔ZH/CNY metamorphic 6-gate parity in `bilingual-gates.spec.mjs`. No spec delta.
- `2026-12-03-probe-evidence-rule` — process-only evidence discipline (defect-family-loop 1/3): added committed `known-bad` probe fixture independence, AC `"X and Y"` conjunction rule, and strict `未执行的检查` reporting across `openspec/methods/bug-fix.md`, `docs/engineering/testing.md`, and `openspec/schemas/bizsim/templates/tasks.md`. No spec delta.
- `2026-12-03-setup-create-after-preflight` — aligned `setup.mjs` and `tests/cli/setup-boundaries.e2e.mjs` with `platform/deployment::Setup validates the profile and records an installed deployment`: runs read-only `assertWorkspaceBoundary` before touching `home` and defers `assertWorkspace(..., { create: true })` until profile, `dsh-bizsim-pack`, `cli.mjs`, and preset `SKILL.md` preflight checks pass. No spec delta.

- `2026-12-03-upgrade-migration-and-smoke-integrity` — BUG-361..367: repaired `checks/release/upgrade-smoke.mjs` with a temporary `.mjs` `--dsh` wrapper, `workspace/runs/case-migrated` target, and zero-drift migrated-case status check (`0.0.9 -> 0.5.6` PASS); updated `scaffold/templates/run/bin/bsim.mjs` to prioritize `state.pack_accept.version` ahead of `created_with`; preserved omitted `run_schema_version` in `case-ops.mjs::transferCaseIdentity` and stamped `'legacy'` in `init.mjs::writeRunRecord` for unversioned legacy migrations; allowed omitted pre-v11 `- language:` compass lines in `gates/structure.mjs` when `state.language === undefined`; added `--profile ${profile}` to `doctor.mjs` `--data` plugin-remove hints; filtered transient `.bsim.lock*` files (`isTransientLockName`) and refreshed `MANUAL_FILES`, `reference/*`, and `bin/bsim{,.mjs,.cmd}` in `migrate.mjs`; and scrubbed checkout-relative `packages/bizsim-pack/scaffold` from `manual.mjs::describeManualDrift`, conforming to `run/lifecycle::A case records its agent pack and migrates or accepts compat explicitly`. No spec delta.
- `2026-12-03-cockpit-ui-state-routing-and-bilingual-copy` — BUG-352/372/411/413/414: completed bilingual `hitl.*` coverage over all `decisions.mjs::DECISION_OPTIONS` types/options, added `process.minor`/`process.major`, `studio.materiality.*`, and `settings.error` keys in `dictionaries-{zh,en}.mjs` (398 lines each), localized Decision Studio critical gaps, `BasisRefChip` materiality, and Process PEV severities (with case normalization for uppercase `cockpit/process.mjs` items), scrubbed raw HTTP 500 error strings from `ProcessTab`/`SettingsTab`/`Cases` banners, and routed `CaseDetailPane` through `projectionState(view)` and `p.legacy`, conforming to `cockpit/ui::Every cockpit string is bilingual and key-complete`. No spec delta.
- `2026-12-03-client-lifecycle-and-case-scoping` — BUG-407/408/409/410/412: decoupled `Brief` auto-bind `useEffect` from `view.failure`/`view.data` with a bounded/capped `bindRetry` timer and `!alive` guards on `POST /bizsim/session/enter`; guarded `subscribeSettings`, queued `saveSettings`, `syncSettingsLocale`, and retry timers against unsubscribe and `settingsGeneration`; registered `triggerAutoOpenWhenMounted` cleanups in `onStoreReset` and per-sidebar replacement while preserving the final 800ms backoff retry; wired `store.mjs::useCases` and `quickstart.mjs::readHostDefaultPreset` into `async-guard.mjs` generations; and scoped `doc-actions.mjs::cachedBriefText(runRoot)` strictly by normalized `runRoot` without writing to clipboard on miss, conforming to `cockpit/ui::Client plugin activates safely on strict Cordis contexts and cleans up on dispose`. No spec delta.
- `2026-12-03-runtime-slot-governance` — process-only repo hygiene governance: established `## Runtime slot registry` in `docs/engineering/repo-hygiene.md`, ignored all of `runtime/` in `.gitignore`, aligned `probes/e2e/*` and `tools/` defaults to registered slots, added fail-closed `parseRuntimeSlots`/`runtimeSlotViolations` in `checks/gates/hygiene.mjs`, and shipped `tools/dev/runtime-clean.mjs` (`pnpm runtime:status` / `pnpm runtime:clean`). No spec delta.
- `2026-12-03-dev-gui-launcher-integrity` — BUG-338/340/348/349/350/404/405: hardened `tools/dev/gui.sh` with per-state log derivation, exact port URL extraction, `verify_gui` workspace realpath check with automatic `stop_gui` cleanup on failed cold-start `--verify`, `pid_owns_port` (rejecting `PID<=1` and port `3080`, multi-listener `ss` support) + `url_port_matches` in `healthy()`/`stop_gui()`, single-host replacement stopping any owned prior host with explicit permission-mode emission and safe dead-state workspace handling, empty/whitespace `--workspace` refusal, `CDPATH= cd --` + single-owner `assertWorkspace` canonicalization (skipping default-workspace validation on `status`/`stop`), `set +u` `read_state()` guard, and macOS nested `sandbox-exec` / `EACCES`/`EROFS` read-only dir separation in `probe_caller_reach`, conforming to `platform/host-boundary::The host half bootstraps a configurable default workspace`. No spec delta.
- `2026-12-03-home-profile-doctor-and-start-alignment` — BUG-397/399/400/401/402/403/406: added structured `setup-record` error reporting and direct `W_OK | X_OK` writability checks (`checkRunSetWritability`) in `doctor.mjs`; kept `readSetup(home)` inside `try/catch` in `runs.mjs::resolveWorkspace` for ancestor fallback; aligned `start.mjs` with `doctor.mjs` on sole profile/port/dsh, multi-profile ambiguity refusal, `assertWorkspace` validation, and child `BSIM_WORKSPACE`/`BSIM_HOME` scrubbing; introduced single-owner `resolveHostHomeAndProfile` & `resolveConfiguredStartupWorkspace` (using `ctx.get('profileContext')` and exported `assertWorkspaceBoundary`) shared across `default-workspace.mjs`, `cockpit/routes.mjs`, `cockpit/new-case.mjs`, `host/trace-log.mjs`, and `paths.mjs::dshHomeRoots()`; and updated `tools/dev/env.sh` to `unset BSIM_HOME`, conforming to `platform/deployment::One workspace resolver separates workspace roots from run sets`. No spec delta.
- `2026-12-03-brief-pack-and-structure-gate-integrity` — BUG-415/416/423: fixed shadowed `text()` in `pack.mjs::panelAppendix` (with `kind==='dir'` guard and `scalar()` folding across `lens`/`verdict`/`confidence`/`dissent_note`), preferred `provenance.brief_digest` in `pack.mjs::footer`, resolved bounded integer `ask.recommended` (incl. `0`) via `recommendedLabel`, scanned `candidates/<id>/pev/c` (incl. dot IDs) via `latestLaneVerdict`, preserved finite numeric `change[].threshold` (incl. `0`) in `brief-core.mjs`/`brief-render.mjs`, bounded `ask.recommended` integer/non-empty-label validation in `brief-core.mjs`, and enforced multi-candidate `comparisonSet` `PLAN.md`/`pev/c` + corrupt-ledger fail-closed checks in `gates/structure.mjs`, conforming to `artifacts/decision-brief::The decision pack renders one page and degrades explicitly`. No spec delta.
- `2026-12-03-calc-numeric-strictness-and-scenario-gate` — BUG-343/421/422: exported single-owner `calc.mjs::parseStrictNumeric` rejecting European comma-decimal formats (`1.234,56`, `12,34`), malformed thousands groupings, JSON arrays, booleans, objects, and hex/octal/binary literals across `numericBasisValues`, `computeMetric`, `gates/scenario.mjs::numberFrom`, and `cockpit/studio.mjs` (deleting duplicate `parseFiniteNumber`); enforced `model.json` `formula_ref`/`unit` verification, exact `Driver Tree`/`Scenario Matrix` column headers (rejecting `not_<column>`), non-empty unique scenario names, and non-placeholder `no_alternative_reason` on the `base` row in `gates/scenario.mjs`, conforming to `artifacts/scenarios::Deterministic calculator validates numeric Basis inputs`. No spec delta.
- `2026-12-03-locale-invariant-gate-and-placeholder-rules` — BUG-341/342/417/418/419/420/424: added full-width `：` to `document.mjs::LABELED_LINE` and unified bare/bulleted bilingual placeholder detection in `document.mjs::isPlaceholderText` across `frame`, `posture`, `panel`, `plan`, `brief-core`, `brief`, `scenario`, and `final`; anchored English prose-word placeholders (`pending`, `as needed`) and added bilingual `unknown`/`未知` + full-width colon checks in `plan.mjs`; implemented bilingual unanimous/split/false-unanimity & multi-line consensus in `panel.mjs`, CJK/backtick delimiter parsing in `sources.mjs`, bilingual + inflected non-pass `## Next` in `pev.mjs`, and Unicode/CJK `extractEvidenceFiles` + unfenced `TBD`/`TODO` scanning in `final.mjs`, conforming to `artifacts/expert-panel::The chair preserves dissent`. No spec delta.
- `2026-12-03-session-bounded-read-and-hotpath` — BUG-346/347/394/395: added bounded `{ includeWorkingDirectory }` to `session-log.mjs::readSessionHeader` (preserving pinned exports), head-filtered other-run workspace sessions in `trace.mjs::findWorkspaceSessions` (with frame-1 recovery for `includeUnreadable`) and `attachSession`, added `hasCatalog` + `mode !== 'external'` direct catalog lookup & head-only bucket filtering in `trajectory-diagnose.mjs::loadBucketTree`, memoized per-run Lead/child scans with corrupt-log fault isolation in `gates/pev.mjs::checkPev`, and filtered bare-UUID subagents/non-trigger events + deduplicated warnings + `mtimeMs`/`ctimeMs`/`size` stat-gating + non-throwing probe error handling in `host/session-link.mjs`, conforming to `run/evidence::Child-session discovery is bounded by the parent session`. No spec delta.
- `2026-12-03-session-log-resilience-and-bsim-home` — BUG-392/393/396/356: unified `configuredHome()` (`BSIM_HOME || DSH_HOME`, trimmed) across `session-log.mjs` and `gates/pev.mjs`, hardened `findSessionDir`/`resolveSessionLog`/`unsupportedIn`/`realChildDirs` against `EACCES`/`ENOTDIR`/non-dir/empty-dir shadowing, added `StringDecoder('utf8')`/cross-frame carry/EOF flush to zstd & head readers, and isolated group- and session-level symlink/fs probe errors in `trace.mjs::findWorkspaceSessions`, conforming to `run/evidence::Session-log adapter reads supported generations safely and skips corrupt JSONL rows`. No spec delta.
- `2026-12-03-cockpit-route-containment-and-errors` — BUG-379/380/381/383: enforced direct-child non-dot/non-underscore containment, `legacy-cwd-is-run` refusal, and absolute `retire` workspace in `host/workspace.mjs`, pre-write `lstatOrNull` fail-closed refusal (`500 settings-unreadable`) on symlink/non-regular/unreadable `_run-settings.json` in `lib/run-settings.mjs` (preserving `2026-11-22-read-failure-attribution` corrupt regular JSON repair), structured `ELOOP`/`ENAMETOOLONG`/`EACCES`/`G18` handling across `lib/workspace.mjs`/`lib/read.mjs`/`host/workspace.mjs`/`cockpit/routes.mjs`, and absolute-workspace + POST `dsh-default-workspace` refusal across `routes.mjs`/`new-case.mjs`, conforming to `platform/host-boundary::The host half binds a session to its run bundle`. No spec delta.
- `2026-12-03-cockpit-projection-symlink-degradation` — BUG-351/382: guarded optional artifact probes (`files.exists`/`files.kind`/`files.list`, `retryExhausted`, `pendingBlockRequest`, `briefDigest`) against `isArtifactReadError` across `brief-readiness.mjs`, `projection.mjs`, `process.mjs`, and `studio.mjs` so escaping artifact symlinks degrade partially into deduplicated `errors[]` with 0 bytes leaked, conforming to `cockpit/projection::Process projection narrates phases, gate state, and child subagents read-only`. No spec delta.
- `2026-12-03-projection-reader-single-owner` — BUG-369/370/371/373/374/375/377: aligned cockpit projections (`projection.mjs`, `process.mjs`, `cases.mjs`), client case grouping + bilingual dictionaries (`client.js`), `decisions.mjs::dispositionPhaseRejection`, and independent `probes/e2e/consistency.mjs` oracle with single-owner writer/gate truth (`review_route=stop`, `candidates` retry exhaustion, per-lane fail-first PEV selection, `superseded` terminal stage/grouping, non-advancing `revise`/stale-digest HITL with degraded basis reads, and corrupt verdict JSON degradation), conforming to `cockpit/projection::The pending decision a projection reports is one the writer accepts`. No spec delta.
- `2026-12-03-navigation-decision-authority` — BUG-357: moved pure `DECISION_OPTIONS`/`DECISION_PHASES`/`decisionRejection` (with optional `{ route }`) to `decisions.mjs` (re-exported verbatim by `ledger.mjs`) and routed `navigation.mjs` (`nextAction`, `phaseSkill`, `reviewedGate`) through `decisionRejection` so compass advice never suggests rejected `block` or reviewed-phase `candidates`-route H2, conforming to `run/protocol::Case compass, entry skill, and bounded entry are derived from state`. No spec delta.
- `2026-12-03-case-copy-lock-filter-and-export-excl` — BUG-390/391: shared `case-ops.mjs::isTransientLockName` excludes `.bsim.lock` and `.bsim.lock.*` consistently across `adopt` (`countRegularTree`/`copyCaseFiltered`) and `export` (`collectCaseFiles`), and `withExternalCaseOutput` publishes non-`--force` external outputs atomically via `linkSync` (`EEXIST` refusal) instead of `renameSync`, conforming to `run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`. No spec delta.
- `2026-12-03-cli-writer-lock-and-toctou` — BUG-384/386/388/389: `research` (`plan`/`approve`/`record`/`accept`), `advance` (pre-gate `writeCurrent` with revision guard and removal of unlocked catch write), `accept-pack`, and `block` execute their read-check-write critical sections under `withLock(runDir)`, conforming to `run/protocol::state.json has one atomic writer with bounded lock wait`. No spec delta.
- `2026-12-03-lock-primitive-atomic-claim` — BUG-385: `state.mjs` publishes `.bsim.lock` and `.bsim.lock.reclaim` atomically via `publishExclusiveToken` (`linkSync`), guards fresh 0-byte files with a 2000ms grace window (`isStaleLockFile`), and verifies `pid:nonce` ownership on reclaim/cleanup, conforming to `run/protocol::state.json has one atomic writer with bounded lock wait`. No spec delta.
- `2026-12-03-dsh-v4-turn-end-and-child-trace` — BUG-376/378: single-owner `session-log.mjs::classifyTurnEnd` classifies DSH v4 `turn/end` `data.reason.kind` across `summarizeSessionLog`/`sessionTimeline`/`trajectory-diagnose`, and `trace.mjs`/`gates/trace.mjs` reject crashed, stalled, or zero-output child subagents, conforming to `run/gates`. No spec delta.
- `2026-12-03-host-credentials-enabled-config` — BUG-398: `credentials.mjs::installCredentialInheritance` reads `config?.enabled` before legacy `config?.inherit`, conforming to `platform/host-boundary::The host entry satisfies Cordis Loader contract and config validation` with a real Cordis Loader + `LocalCredentialProvider` regression. No spec delta.
- `2026-12-03-cockpit-connection-strict-proxy` — BUG-368: `routes.mjs::callerRefusal` queries `ctx.get('connection')` before touching `ctx?.connection` (guarded against strict Cordis proxy throws), conforming to `cockpit/projection::Write routes require the host's authenticated caller` with a real Cordis Loader regression. No spec delta.

- `2026-11-30-openspec-anti-drift-and-conformance-gates` — expanded `checks/gates/openspec.mjs` guarded pack surface to full `packages/bizsim-pack/package.json#files` + `src/client/**` (incl. `presets/`, `scaffold/`, `scripts/`, `cordis.patch.yml`, `client/`, `locale/`, `package.json`), added OpenSpec-native `x-conforms-to` exit + `tools/openspec/new-change.mjs --conforms-to` + `openspec/methods/bug-fix.md` & `openspec/AGENTS.md` alignment, added delta/main-spec anti-pollution & capacity ceiling/ratchet gates (`LEGACY_SPEC_RATCHET`, `compat.mjs#SUPPORTED_SCHEMA_MIN`), and unified recursive `discoverSpecFiles` across `process`/`docs-links`/`openspec`/`archive-status`/`spec-trace`. No spec delta.
- `2026-11-30-openspec-control-plane-and-catalog` — aligned `openspec/config.yaml` (`rules.specs`, slim DSH dual-plane `context`, `operations` guidance), tightened `openspec/schemas/bizsim/schema.yaml` DAG (`design.requires: [proposal, specs]`) and templates, upgraded `openspec/methods/issues-to-openspec.md` to a 5-column thin Capability Catalog + 9-step controlled-rebaseline checklist with strict `checks/gates/process.mjs#parseCapabilityCatalog`, added `T-028` and two-step discovery hints in `tools/openspec/new-change.mjs`. No spec delta.
- `2026-11-28-cross-shell-onboarding-and-inner-loop` — zsh/bash safe `tools/dev/env.sh`, Node `PATH` auto-discovery for external `dsh`, single-lane `suite-census` warning without blocking inner-loop runs, `dom-smoke` on `push` + `test:mutants` in CI, fail-closed `vendor` `reviewedUpgradeGuides` gate, hermetic `*_API_KEY` test preload scrub, and zero-warning surface/ledger cleanup. No spec delta.
- `2026-11-28-subagent-collaboration-skill-alignment` — BUG-318: clarify Lead-only one-way `send_message`, forbid `bash sleep` polling, and align child preset shell boundaries (`validator` owns `VALIDATE.md` repairs) across `simulate/SKILL.md` and `reference/OPERATIONS.md`. No spec delta (`src/` untouched).
- `2026-11-23-reachability-and-dirty-home` — portable legacy dirty-home fixtures (`tests/fixtures/legacy-homes/`), bidirectional Brief/Process/Cases/RunSettings reachability (`tests/lib/cockpit/reachability.spec.mjs`), cross-consumer differential matrix (`tests/cli/cross-consumer-dirty-home.e2e.mjs`), and wiring mutants `M35`–`M36`. No spec delta.
- `2026-11-23-adversarial-fs-matrix` — auto-enumerating CLI/gate/cockpit chaos matrix (`COMMANDS`, `GATES`, cockpit read routes), sibling command symmetry matrix, shared canary world (`tests/helpers/adversarial.mjs`), and wiring mutants `M28`–`M29`. No spec delta.
- `2026-11-22-probe-known-guard` — BUG-205: every probe `known()` row is a real `check()` (J17 asserts the 200/`brief:null`/G18/`unreadable:brief` contract), and `docs-links` requires a live `_backlog/bugs/<id>-*.md` for every `known()` id; an archived pointer is red. No spec delta.
- `2026-11-22-test-port-isolation` — a test-only setup case holds `127.0.0.1:3132` and runs the printed doctor command with `--no-port`; a busy-port boundary asserts doctor still fails its explicit check. No spec delta.
- `2026-11-21-keyless-llm-replay-baseline` — a keyless e2e test replays the recorded Lead turn through the vendored source CLI + `llm-replay` (npm `dsh` does not bundle the package); the static fixture test is labeled a shape guard. No spec delta.
- `2026-11-17-frozen-example-scope` — the redirect ledger's coverage check asks git history whether a frozen token was ever tracked: a synthetic example is not a retired-path claim, while a tracked-and-gone path, a no-git tree, and a shallow clone keep the claim.
- `2026-11-18-redirect-declared-targets` — a same-basename redirect row must name the declared current product (`RETIRED_TARGETS`); a same-name file elsewhere, or a row with no declaration, is red.
- `2026-11-18-packed-doc-flag-paths` — a repository path after `=`/`:` in a shipped document's backticked command (`--out=docs/x.md`) fails the artifact check like prose; the URL exemption, pack-relative tokens, and diff fences are unchanged.
- `2026-11-18-redirect-successor-integrity` — a redirect row names the current product: a directory row lands on a directory the contract declares as a group, and a renamed file row's `pnpm` script reaches the target through its static import closure.
- `2026-11-19-preset-skill-contract` — the shipped carriers (preset, skills, scaffold reference, panel brief template) name the contract the gates already enforce: one card per checkpoint, the brief labels, the ASSESSMENT region markers, the basis Readiness Summary, and the candidate route's advances.
- `2026-11-18-retired-resolver-tests` — two tests assert the current resolver contract (a `.ts` CLI is refused; a checkout-shaped `packages/bizsim-pack` above a case is not a branch) instead of the retired `tsx` invocation and repository fallback; test lag from `run-cli-identity`, no product change.
- `2026-11-18-evidence-vs-prose` — `docs-links` does not resolve links or inline paths inside a ```diff/~~~diff evidence block (a reverse patch is data, relative to the patched files); an unclosed opener stays prose, and a dead link in prose or a ```sh example is still reported.
- `2026-11-18-install-guidance` — user-facing install guidance names the supported install first: the pack README's Install block uses the installed `dsh` (the checkout form moved to a `## Development` section, repo references are URLs), and `bsim setup`'s removed `--link` hint names a tarball/registry spec with `link:` marked development-only; both predicates are wired into `checkRelease`.
- `2026-11-18-evidence-fence-parse` — a card's `## 红绿证据` reverse patch is read to the card's own closing fence (own-line run of backticks, 3+ for the Markdown escape), so a patch that quotes a code fence applies; one regression applies a fenced-line patch end to end.
- `2026-11-18-run-manual-self-containment` — the model-visible run manual cites only case-local or pack-local things: feedback in `human/FEEDBACK.md` + journal, the gate table owned by the installed pack's `check.mjs` + `state.json`, and the branch order `BSIM_PACK` → installed profile → `PATH`; three doc-contract regressions over every scaffold Markdown.
- `2026-11-17-vocabulary-carrier-scope` — the term gate scans the Markdown the pack ships (derived from `packages/bizsim-pack/package.json#files`, globs expanded) instead of a hand list that missed `presets/**`; the docs/OpenSpec/root/`_dist` contract set and history exemptions are unchanged.
- `2026-11-17-proof-title-extraction` — one `stripSourceComments` for the spec-trace title extractor and the suite census: quotes, templates and regex literals carry state, so a glob or `/[\'"]/` inside a fixture no longer hides the following tests.
- `2026-11-17-redirect-identity` — a redirect row names the retired path's current product: a directory row a directory, a file row a file with the retired name, or a declared replacement naming a live `pnpm <script>`; the status-audit row now tells the reader `pnpm openspec:check`.
- `2026-11-17-gate-scope-structure` — carriers and core impact are class rules: `docs-links` scans every live Markdown carrier by exclusion (the install manual and pack CHANGELOG included) and fails an empty scan; `openspec` core is the judge/operate faces, so a release verdict or act cannot be omitted from `影响面`.
- `2026-11-17-gate-observation-integrity` — one `globFiles` helper and two scan witnesses: a directory is not a glob match (`surface`, `docs-links`) and a scan root that yields no code file is red (`dev-isolation`, `host-boundary`).
- `2026-11-16-proof-seam-fence` — one basename-scoped helper fence shared by the spec-trace test and the OpenSpec gate: an internal helper moved to `tests/cli` is rejected, while `tests/cli/*.e2e.mjs` remains the public CLI seam.
- `2026-11-16-mutant-suite-preflight` — the mutation runner validates selected suite paths before injecting a defect; a missing or non-file suite is an exit-2 config error, not a KILLED row.
- `2026-11-16-archive-pointer-integrity` — the docs-links gate resolves old-depth `../issues|bugs|research` pointers in `_backlog/_archive`; the eight stale live-card pointers are corrected and historical source/test links stay exempt.
- `2026-11-16-lane-suffix-misdeclaration` — the lane grammar rejects a `.e2e.mjs` suite that never starts the product, the reverse of the spec rule.
- `2026-11-16-suite-set-census` — the tracked path→lane suite census and the runner preflight: a missing, moved, or new suite fails until `pnpm test:census` records the deliberate change.
- `2026-11-16-mutant-runner-config` — the mutant runner requires a suite in a lane and a known/matching `--only` id before it mutates anything.
- `2026-11-16-census-case-baseline` — the suite census pins each suite's path, lane, and `test(` count; a lost or moved case fails until `pnpm test:census` records the deliberate change.
- `2026-11-16-archive-pointer-completeness` — the docs-links archive pass covers `../_archive` Markdown pointers and follows inline issue/bug card pointers to their `_backlog/_archive` targets.
- `2026-11-16-proof-title-identity` — a spec-trace proof must name an exact test title; a substring or a commented-out test is rejected by the trace test and `pnpm openspec:check`.
- `2026-11-16-archive-inline-placeholder` — the docs-links archive inline pass skips an ellipsis placeholder; a real missing card pointer still reports, and followed/historical paths stay green.
- `2026-11-15-lib-group-vocabulary` — one group vocabulary across `src/README` and `tests/lib`: a row-per-module map guard, the test tree regrouped into the six lib groups, and a name-scoped proof fence.
- `2026-11-15-gate-grammar-corpus` — real-entry grammar corpus, fourteen-mutant kill-rate baseline, and pre-push/`release:smoke` wiring.
- `2026-11-15-decision-ledger-routing` — two-table decision routes, one shared parser, and the `ledger-routing` + anchor-aware `docs-links` gates.
- `2026-10-22-backlog-change-cardinality` — D9 card cardinality.
- `2026-10-24-shape-v2-closeout` — D51 change-shape boundary.
- `2026-10-25-bridge-closeout` — D55 archive bridge.
- `2026-10-25-bridge-contract` — D52 card states.
- `2026-10-25-bridge-governance` — D53/D54 bridge gates.
- `2026-10-26-pack-conformance` — D62 / guide 67.
- `2026-10-28-client-section-guard` — client section guard.
- `2026-10-28-p3a-page-fixture` — page fixture probe.
- `2026-10-28-real-dom-gate` — real DOM gate.
- `2026-10-28-six-dimension-improvement` — D75 review and fixes.
- `2026-10-28-test-coverage-uplift` — coverage floor.
- `2026-10-28-test-tree-layering` — test tree layout.
- `2026-10-30-issue-to-openspec-readiness` — D82 readiness.
- `2026-10-30-openspec-status-audit` — D86 STATUS audit (names, banners, process-only set, successor decisions, links).
- `2026-10-30-research-shelf-gate` — D87 research shelf shape gate (`checkOpenSpec`).
- `2026-11-02-docs-conformance` — D95 data card, manual shape, archive citation, history pruning.
- `2026-11-02-backlog-lifecycle` — D96 five-gate/three-track card lifecycle, `openspec/AGENTS.md`, review closeout.
- `2026-11-04-static-shape-gate` — D103 lax `checkJs` shape gate and `pnpm typecheck`.
- `2026-11-04-complexity-budget` — D104 per-function complexity budget and debt allowlist.
- `2026-11-04-coverage-ratchet` — D105 lcov per-file gate, new-file floor, and 85.5 total branch floor.
- `2026-11-04-fast-local-gates` — D106 tiered local gates, pack-gate skip, and install-report reuse.
- `2026-11-04-local-gates-simplify` — D107 one fast commit gate; D106 classifier/reuse removed.
- `2026-11-04-coverage-baseline-slim` — D108 path-list baseline; per-file advisory removed.
- `2026-11-04-install-proof-once` — D109 install gate proof; duplicate install test removed.
- `2026-11-04-static-unused` — D110 unused locals/params in static-shapes.
- `2026-11-14-bug-red-green-evidence` — D137 red→green bug evidence, `backlog:prove-red`, carried bugs, and `fix: direct` retirement.
- `2026-11-13-test-hermetic-home` — hermetic test home preload, guard, and `BSIM_TEST_HOME` marker.
- `2026-11-13-test-lane-grammar` — D127 lanes, one runner, skip-is-red, and `docs/testing.md` policy.
- `2026-11-30-dsh-test-doctrine-internalization` — D149 five-rung evidence ladder in `docs/engineering/testing.md`; Delivery Record `失败类`/`选层理由`/`台阶` at `x-schema-rev: 3`; the `readme-limitations` gate; `snapshots/AGENTS.md` tree rules; lane test-time summary; a reopened change keeps its original git baseline. No spec delta.
- `2026-11-30-recorded-tool-call-scenario` — `lead-short` gains the closed manifest and three request sidecars (stable prompt, tool schemas, `<available_skills>` user message), compared verbatim; `session-title-llm` disabled in the replay patch; the tree guard and the nested `docs-links` exclusions. No spec delta.
- `2026-11-13-client-module-graph` — D128 client ES module graph, ordered build, export guard, client coverage split.
- `2026-11-13-test-asset-naming` — D129 spec/e2e/entry/test suffixes, non-overlapping; the lane table now agrees with a plain glob.
- `2026-11-13-model-visible-evidence` — D130 assembled surface snapshot (clean install) + part-level diff; the recorded turn is carried by `recorded-turn-baseline`.
- `2026-11-13-bug-guard-loop` — D131 omission loop: the bug card asks which check should have been red and names a regression that exists.
- `2026-11-13-product-file-floor` — D132 per-file uncovered-line ledger, client scope gate, total branch floors 85.5/66.
- `2026-11-13-recorded-turn-baseline` — D134 recorded real Lead turn + keyless replay; fixture contract + human-only refresh.
- `2026-11-13-test-cost-fence` — shared client harness, U/I/C/D/E cost classes, and the D-class rule.
- `2026-11-08-readme-manual-user-path` — D113 product README, twelve-section manual, README↔manual command test.
- `2026-11-13-closeout-evidence-gate` — closeout evidence gate: a checked task may not be named as unrun.
- `2026-11-13-gate-vacuity` — an empty gate input fails; `missing` / `empty` / `present` rule.
- `2026-11-13-real-entry-evidence` — the composer entry mounts in Chrome; `dom-smoke` is the ui-seam evidence.
- `2026-11-13-landing-semantics` — landing = a system change + evidence; `影响面` must name one.
- `2026-11-13-observable-done` — v2 change shape: observable claim + collected proof.
- `2026-11-14-document-ast` — one document parser; six register scanners retired.
- `2026-11-14-grammar-corpus` — rule corpus plus the ten-defect kill-rate baseline.
- `2026-11-14-research-thread-depth` — D136 thread tree closed at one optional level; two-way shelf index; asset groups need two files.
- `2026-11-14-closeout-proof-ratchet` — D138 closeout diff/AC reconciliation, runtime skip_specs ban, and seam-matched proof guard.
- `2026-11-27-e2e-probes-head-live-alignment` — process-only probe alignment (`BUG-300`): support auto-opened `BizSim`/`Start` right tabs in `page-replay.mjs` and `journey.mjs`, target `[data-sidebar-right-guide-entry="bizsim-cockpit"]` and native `.bsim-segmented [role="tab"]` alongside `.bsim-seg-tab`, and query `.bsim-cases-page` in `shellText('cases')`. No spec delta.
- `2026-11-27-e2e-probes-unified-ia-sync` — process-only probe alignment (`BUG-290` + `BUG-291`): sync `journey.mjs`, `cockpit-shot.mjs`, `dom-replay.mjs`, and `probes/e2e/README.md` with unified Cases + SegmentedTabs IA, EN `No-go` copy, and dark/radius theme tokens.
- `2026-11-30-snapshots-fixed-point` — process-only snapshot-tree hygiene: project `lead-short/session.v4.jsonl` to DSH's normalization fixed point with `tools/evidence/project-session.mjs`, add the idempotence guard, move the reader fixture to `tests/fixtures/session/`, and retire two stale `snapshots/visual/` PNGs. No spec delta.
- `2026-11-30-authored-tool-call-scenario` — process-only first tool-calling scenario: authored `lead-bsim-init` (one `bash` → real `bsim init`, typed-token whole-tree oracle), a shared keyless replay driver in `tests/helpers/`, and an iterating `snapshot-scenarios` e2e with two negative controls. No spec delta.
- `2026-11-30-lane-grammar-helper-door` — process-only lane-grammar repair (`BUG-323`): register the extracted keyless replay driver (`bootAndReplay`) as an e2e spawn door and pin both sides of the door in `tests/checks/test/suite-discovery.test.mjs`. No spec delta.
- `2026-11-30-openspec-specs-controlled-rebaseline` — Controlled Rebaseline (D150, `skip_specs: true`): zero runtime changes; rebuilt `openspec/specs/` from 13 flat capabilities / 327 requirements into 5 domains / 17 nested capabilities / 138 requirements, evicted 7 non-product rules + dead `v0..v6` clauses, cleared `LEGACY_SPEC_RATCHET`, closed `T-017`, retired `run-protocol-map.md`, and synced all repo anchors.
- `2026-11-30-unbound-projection-reads-empty` — no-spec fix change (`BUG-329`, conforms to `cockpit/projection::Single host projection store stays read-only and race-safe`): unbound sessions read `200` + `{code:'no-run', run:null}` from `/bizsim/projection` instead of a 404 the observer logged as a warn every 2s poll; the client classifies the empty body as `no-case` (old-host 404 fallback kept), passive session cache stays a miss, and the Brief auto-bind retries on both host shapes. No spec delta.
- `2026-12-01-launcher-workspace-registration` — no-spec fix change (`BUG-332`, conforms to `platform/host-boundary::The host half bootstraps a configurable default workspace`): an explicit `BSIM_WORKSPACE` is registered on a home that already has history (never re-defaulted, idempotent on restart), so a case created in the workspace the launcher reports appears in the Cases view. No spec delta.
- `2026-12-01-blocked-run-projection` — no-spec fix change (`BUG-333`, conforms to `cockpit/ui::Decision view and brief surface present evidence, countercase, and HITL cues`): a run whose `status` is `blocked` is projected as blocked (with the resume reason in the brief's process block) instead of being offered its phase's pending decision, matching what the CLI already refuses. No spec delta.
- `2026-12-01-eval-probe-isolation` — process-only probe repair (`BUG-334`): the keyless self-check isolates its own `DSH_HOME` (it was reading the caller's session store), announces the home it uses, prints staged progress, and honors `--self-check-timeout`; `run-silent.sh` gains a portable `--timeout` (exit 124). No spec delta.
- `2026-12-01-eval-isolation-observes-store` — test-only repair (`BUG-336`): the isolation regression's poison becomes a sealed store (one plausible zstd log inside a `sessions` root at `000`), so an unisolated self-check cannot reach a verdict instead of passing on an announcement string; the timing bound is retired as a discriminator (a lookup over 300 x 1 MB valid logs costs 163 ms after BUG-335's head read). No spec delta.
- `2026-12-01-gui-permission-effective` — no-spec tooling fix (`BUG-331`): the dev launcher probes the caller's write reach and records `permissionEffective` (`caller-sandbox` / `unknown`) beside the requested mode in `check`, `--json`, the status line, and `runtime/gui.state`; `status` and reuse read the record instead of the current shell, and `check` reports a missing vendor tree instead of dying. No spec delta.
- `2026-12-01-session-head-read-bounded` — no-spec pack fix (`BUG-335`, conforms to `run/evidence::Trace projection identifies Lead preset and child sessions with portable paths`): `forEachSessionHeadEvent` and `readSessionHeader` read a prefix instead of the whole log (listing 256 KiB, header 1 MiB, growing to 8 MiB for a fat first frame), `scanFrames` tolerates a truncated tail on the head path, and `findWorkspaceSessions` reads the header before summarizing. `bsim trace --json` on a 4.3 GB home: 1m58s -> 3.1s; the candidate-count bound stays an issue. No spec delta.
- `2026-11-30-comparison-set-budget` — process-only test-infra repair (`BUG-330`): the comparison-set concurrent `decide` pair adopts `BSIM_LOCK_WAIT_MS: '20000'` (the BUG-322 deployable budget it never picked up), plus a deterministic lock-holder case pinning that a wide-budget decide writer survives a 2500ms hold and lands exactly one row. No spec delta.
- `2026-12-01-capability-guide` — process-only governance-doc move (D152, `skip_specs: true`): the 17-row Capability Catalog and the rebaseline checklist migrated from `issues-to-openspec.md` Step 2 to the top-level `openspec/CAPABILITIES.md` guide with the first written create-a-capability procedure (four signals, naming, domains, Purpose); every wired carrier re-points at the guide; the `process` gate anchor moves with rewritten fixtures; D150's home link follows the catalog. No spec delta.

## Load-bearing history — do not move

These records are the only explanation of a current behavior or boundary. A
future cleanup may relabel them, but must keep them discoverable.

- `2026-10-28-publish-evidence-authority` — log-first reconciliation, `seq`/`call_id`, `receipt-only`.
- `2026-10-27-case-compat-and-migration` — `accept-pack`, `migrate-case`, behavior vs asset identity.
- `2026-10-27-portable-present-evidence` — receipt fields and moved-case rationale.
- `2026-10-29-new-simulation-entry` + `2026-10-30-case-entry-integrity` — the create-route contract.
- `2026-10-30-bizsim-question-checkpoints` — which H0/Basis/H2 clauses it rewrote.
- `2026-10-30-bizsim-candidate-pev` — the confirmed-set, per-candidate PEV history, retry cap, and aggregate gate (D85).
- `2026-10-28-executive-cockpit` — why the process tab hides gate detail.
- `2026-10-25-cockpit-surface` — token-only stylesheet rule (D57).
- `2026-10-22-host-boundary-vendor-mode` — why the old “no submodule” rule was removed.
- `2026-10-26-pack-conformance` — the DSH FAQ 24 conformance lines.

## Current-spec debt (resolved 2026-11-30, D150)

The historical merge debt previously listed here was settled in full by the
2026-11-30 Controlled Rebaseline (D150), which rebaselined `openspec/specs/` from
13 flat directories (327 requirements) to 5 domains / 17 nested capabilities
(138 requirements, zero legacy ratchets, `v0..v6` dead clauses and 7 non-product
requirements removed):

| Historical flat path | Current nested path(s) |
|---|---|
| `host-boundary` | `platform/host-boundary` |
| `distribution` | `platform/distribution` (+ model-visible rules → `agent/orchestration`) |
| `deployment` | `platform/deployment` (+ credential inheritance → `platform/host-boundary`) |
| `run-protocol` | `run/protocol`, `run/lifecycle`, `run/evidence`, `agent/orchestration`, `artifacts/scenarios` |
| `run-gates` | `run/gates` (+ panel lenses → `artifacts/expert-panel`; 5 repo lint/tsc rules evicted to `CHARTER.md`) |
| `legacy-runs` | `run/legacy` |
| `simulation-basis` | `artifacts/basis` |
| `scenario-model` | `artifacts/scenarios` |
| `assessment` | `artifacts/assessment` |
| `candidate-plan` | `artifacts/candidate-plan` |
| `expert-panel` | `artifacts/expert-panel` |
| `decision-brief` | `artifacts/decision-brief` |
| `cockpit` | `cockpit/projection`, `cockpit/ui` |

Historical archive directories remain frozen under their original flat paths;
`removedRequirementErrors` safely skips paths retired or moved by D150.

If this file and a current spec disagree, the spec wins. If a decision line and a
spec disagree, the decision is amended or the spec is wrong; open a reconciliation
change rather than choosing one silently.
