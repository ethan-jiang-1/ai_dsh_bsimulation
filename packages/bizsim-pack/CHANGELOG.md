# Changelog

All notable changes to `dsh-bizsim-pack`. The version here is the pack version,
the same string as the root mirror, the git tag once the release step cuts it,
and the tarball name.

## Unreleased

## 0.7.8 — 2027-01-01

- **Re-tag on the closeout tree.** No pack behavior change: this version
  re-cuts the 0.7.7 pack after the release-flow closeout commits (research
  archive, backlog GC, docs) so the tag sits on the current master tip.

## 0.7.7 — 2027-01-01

- **Clean declaration output.** The pack build now cleans `lib/types` too; a
  stale `.d.ts` from a previous source tree (a retired engine) leaked into the
  0.7.6 tarball after the bisect rebuilds and broke clean-tree reproducibility
  (1102547 vs 1100112 bytes).

## 0.7.6 — 2027-01-01

- **CI green again.** The dsh-page probe waits for the new session to persist
  before binding (the immediate composer-exists check raced the new session);
  the tag CI restores the annotated tag object after checkout (actions/checkout
  makes a lightweight ref); the whole-client reconnect test waits for
  data-bind-state to settle before asserting.
- **Release preflight is release facts only.** `pnpm release:preflight` no
  longer re-runs CI's matrix (test/coverage/mutants/openspec:check duplicates
  removed); it adds `export-dist -- --check`, derives the release-status
  expectation from the package version, and runs after the tag.

## 0.7.5 — 2027-01-01

- **Reproducible declaration emit.** The pack declaration build always runs a
  clean program (`tsc -b --force`). Incremental declaration emit reused type
  objects and printed union members in a different order (`2 | 0` vs `0 | 2`),
  so a local incremental build and CI's clean build of the same tag produced
  different `.d.ts` bytes and a different tarball; `0.7.4`'s tag fails
  `pnpm export-dist -- --check` for that reason. `0.7.5` re-cuts the artifact
  from the clean build; no runtime behavior changes.

## 0.7.4 — 2027-01-01

- **Exploratory-BP north star and single What-If core.** CHARTER §18 locks the
  exploratory-BP direction: the causal `what-if` v2 DAG engine
  (`bizsim-causal-what-if/2`) becomes the sole 1:1:1 simulation core after the
  four legacy vertical engines and five legacy specimens (including
  `cafe-payback`) are retired. Three exploratory BP specimens
  (`bp-ai-saas-launch`, `bp-chain-expansion`, `bp-hardtech-mfg`), the
  `model.causal` projection, and the WhatIfCausalLab land with it.
- **Schema and protocol governance.** One artifact schema registry validates
  every artifact; `SUPPORTED_SCHEMA_MIN` rises from v7 to v11 and
  `RUN_SCHEMA_VERSION` from 12 to 14 (v13 four-way brief cross-check links,
  v14 anti-anchoring, ask receipts, and present-work guards). Basis digests are
  versioned (v2/v3), a frozen v14 schema corpus pins the read floor, and the
  brief/sources rules are version-gated. Same-schema runs from an older pack
  still need `bsim accept-pack`.
- **Lead deep typed tools.** `bizsim_case`, `bizsim_project`, and
  `bizsim_transition` replace the Lead's bash lifecycle loop; the zero-bash
  lifecycle is proven end to end, and `bizsim_methods` surfaces engine
  discovery.
- **Cockpit UX v10.** Five interactive labs with calc receipts, a data-driven
  five-gate GuidePage with a causal flow diagram, display/action truth fixes,
  BP hero naming and home copy, entry first-screen polish, and the zh UI copy
  pass.
- **Gates, tests, and eval.** The shared YAML parser replaces the dev shadow
  scanners, a pack build-freshness manifest and baseline-guard ledger land, the
  mutant baseline is 99/99, and organic eval oracles accept a pending ask as a
  legal stage-slice terminal.
- **Boundary and docs.** A zero-dependency boundary decode codec moves the
  workspace, routes, and projection off ad-hoc decoding; the bilingual
  storefront is revamped (compass icon, locale titles).

## 0.7.3 — 2026-12-19

- **Host baseline moved to DSH `dsh-v0.3.0-rc.4`.** `vendor/dsh` clean-syncs to the
  0.3.0-rc.4 tag; `engines.dsh` becomes `>=0.3.0-rc.4 <0.4.0-0` and all 19 peers
  move to `>=0.3.0-rc.4`. Node and React ranges are unchanged. The three new
  upgrade guides live inside the already-reviewed `v0.3.0-rc.2` directory.
- **Computer Use stays off by default.** The bundle sets `ui-cua`
  `config.enabled: false` as an overridable base (DSH 0.3.0-rc.3+ otherwise
  enables it on macOS and Windows, adding `cua_run_code`/`cua` tools and the
  `computer-use` skill to every BizSim role). A user profile patch can still set
  `enabled: true`.
- **Composition gate and snapshots follow the host.** The pack gate reads every
  bundle patch file declared by the base/web-app manifests (including
  `web-app/cua.patch.yml`), composition tests include that layer, and the surface
  and session snapshot oracles are re-recorded for `0.7.3`.

## 0.7.2 — 2026-12-17

- **Zero-approval runtime invariant.** CHARTER §17 and the `zero-approval-runtime` policy make host approval cards a detected design defect on BizSim-driven paths; governed product HITL decisions are unchanged. A static token scan runs through the `host-boundary` gate, and the e2e turn probe fails on any host `approval/asked` event (`approvalAsks` counts only the card ask, not policy knob events). Issue `2026-12-17-zero-approval-runtime` archived with evidence.

## 0.7.1 — 2026-12-16

- **Release-evidence and test-maintenance patch.** Test documentation names the
  Vitest lanes and the real-tarball entry once; four stale mutation sites were
  retargeted to the current code and the 80-mutant baseline refreshed; the host
  route admission error paths gained deterministic coverage; the real-page probe
  accepts the current right-sidebar dossier and re-recorded page evidence against
  the pinned DSH `0.3.0-rc.2` host. Package-internal code-map links now name the
  current TypeScript test files. No shipped pack behavior, dependency range, or
  host range changes from `0.7.0`.

## 0.7.0 — 2026-12-15

- **Host baseline moved to DSH `dsh-v0.3.0-rc.2`.** `vendor/dsh` clean-syncs to the
  0.3.0-rc.2 tag, `engines.dsh` becomes `>=0.3.0-rc.2 <0.4.0-0`, `engines.node`
  becomes `^24.22.3 || >=26.13.1` (Node 25 excluded), and all 19 peers move to
  `>=0.3.0-rc.2`. All 24 reviewed upgrade guides are recorded.
- **Pack composition follows 0.3.0.** The two deleted host settings rows leave
  `cordis.patch.yml` (26 disabled rows total), role presets pin
  `tool-fs.applyPatch: false` so `apply_patch` stays off, React/types move to 19,
  and the workspace picks up the 0.3.0 patches (pi-ai 1.9.0, `@yao-pkg/pkg`).
- **Host half preserves its tool and route contracts.** `bizsim_calc`,
  `bizsim_state`, and `bizsim_check` move to the per-Agent tool registry with
  event-driven visibility and the monotonic guard; `/bizsim/*` read routes
  declare anonymous and write routes answer `connection.admit`, keeping
  fail-closed 401s. Client contracts, snapshots, page fixtures, and docs match
  the new host.
- **Upgrade note (one-way session store).** DSH `0.3.0` writes newer persistence
  acknowledgements; back up sessions before rollback and do not share a session
  directory with 0.2.2 processes.
## 0.6.5 — 2026-12-15

- **Host role containment is monotonic.** All five roles now guard their tool
  surface through `ctx.tools.guard()` instead of a reorderable
  `tools/pre-execute` hook; the guard closes the `{ prepend: true }` bypass and
  the Bash ParseGap paths, while keeping the typed Lead tools and their
  `when`/`guard` boundaries. The Lead's case compass is re-anchored through
  `ctx.systemPrompt.context()`, retried tool failures trip a non-mutating
  circuit breaker, and the Cockpit uses the host's live session query.
- **Agent evaluation follows the real Web composition.** The eval oracle derives
  ECG claims from the shared formula registry, ignores failed calls, and runs
  against the DSH Web host composition (`agentPreset` plus workspace/session
  binding) instead of a presetless SDK harness. The Lead's skills and case manual
  point at the inner-loop `bizsim_state`/`bizsim_calc`/`bizsim_check` tools.
- **Release evidence names its source.** The real-page evidence records the
  source commit and whether the pack tree was clean, and handoff refuses a
  record from another commit or dirty source. Handoff's post-tag drift message
  now tells the operator to bump the version instead of proposing a same-version
  re-cut that `export-dist` refuses. The shipped README states the validated host
  `Config` blocks and the authoring guide describes `dsh.client.inject` as the
  client composition edge it is.

## 0.6.4 — 2026-12-14

- **Twelve write paths commit once.** `publish`, `rerun`, `decide --type
  block_disposition`, `research plan|approve|record|accept`, `session`,
  `accept-pack`, `block`, and `advance --to closed` each commit their facts
  together — state, compass, decision ledger, audit row, journal, research
  views, and the frozen trace summary — so a failed second write leaves the
  case byte-identical instead of publishing, rotating, approving, or closing
  half a world a retry cannot repair (BUG-781..786, 788..792). A command that
  previously reported success-with-a-missing-row now refuses before committing.
- **Write failures name the artifact, not the host.** Every case write,
  audit append, transaction, rerun rotation, run lock, and purge-audit failure
  names the run-relative artifact and the failure class (directory / symlink /
  permission / space / atomic) with the `G17`-`G20` rule id, and no longer
  shows the host's absolute path, the temp file name, or the kernel errno
  (BUG-787).
- **Class assets instead of one literal per bug.** A write-fence matrix over
  every structured-tool spelling, a transaction rollback matrix at every rename
  position, a `pack` gate that rejects a bundle patch replacing a row the
  pinned host no longer declares, `verify`'s four evidence lines on every run,
  and `bsim --version`.
- **Also since 0.6.3:** the 750-780 adversarial and lifecycle-transaction
  hardening wave, Lead-only case-scoped host typed tools with calc write
  guards, the simulation-method registry (state v12), and the
  multi-period-cashflow method with CashflowLab.

## 0.6.3 — 2026-12-13

- **Repository quality, duplicate-code gate, and cold-start ergonomics.** Added
  `checks/gates/dup.ts` (`dup` gate in `GATE_LIST`) backed by `.jscpd.json` and
  a red→green test in `tests/checks/gates/lint-and-dup.test.ts`, eliminated all
  five existing `jscpd` clones across `checks/`, `tools/build/pack.ts`, and
  `src/client/decision/brief-not-ready.tsx`, added root `.nvmrc` (`24.23.0`),
  added `--no-write` read-only support to `pnpm verify` and `pnpm typecheck`,
  and trimmed `presets/lead/preset.patch.yml` to `5717 B` (`483 B` headroom
  under the `6200 B` ceiling) with refreshed `snapshots/surface/` and
  `snapshots/session/lead-short/` sidecars.

## 0.6.2 — 2026-12-10

- **Evidence reads only DSH `v4` session logs, and child sessions come only from
  `subagent/catalog`.** The pack drops legacy `v3` support: `SUPPORTED_GENERATIONS` is
  `['v4']`, a v3-only session directory is reported unsupported and fails closed in
  `bsim check --gate trace` and `bsim publish` ("this pack supports v4"), and the
  workspace-bucket fallback that guessed child sessions from sibling directories is
  gone from `session-log.ts` and `trajectory-diagnose.ts`. The pinned host migrates
  older session logs itself; copy an old session before citing it as evidence.
- **The right-sidebar Brief CTA promises only what it can perform.** The `not_ready`
  card's action said it would take the question to the chat, but that pane never
  receives the host's `openView`, so clicking only wrote a draft and nothing visibly
  changed (BUG-712). It now fills the composer under a label that says so
  (「把问题填进输入框」/ "Fill the question into the composer") and acknowledges the
  click inside the panel that owns it (keyed by run id, rendered only where the host
  supplies no `openView`); the full-width Decision view keeps the real jump. The
  recorded dependency on DSH's file-view channel is unchanged. The first attempt
  (`uiConversation.binding().activate()` as a stand-in for `openView`) was blocked in
  review and reverted before landing.

## 0.6.1 — 2026-12-09

- **Brief evidence links say why they cannot open.** The five Brief entries
  (`完整决策简报 / 证据依据 / 情景测算 / 综合评估 / 专家评审录`) now show a refusal under
  the button when the session pane is absent or the host is unreachable, instead of
  doing nothing or leaving a bare `Failed to fetch`; a content-gate error is named as
  such rather than reported as "部分文件读取失败" (BUG-711). This landed in the 0.6.1
  tree before its tag and was missing from these notes.

- **The Lead's reading surface is bounded, and the decision brief ships a schema instance.** A recorded
  run read the installed pack's own implementation ~59 times to learn what each gate enforces (BUG-710).
  The case manual now says the pack's code is not a reading surface, the phase contract tells the Lead to
  follow the gate's `check` message when it rejects a field, and `assessment/DECISION.template.json` gives the Lead a
  copyable instance of the brief gate (its enum lists are tested against the gate's own messages and `DECISION_OPTIONS`). Carrier
  proof only — whether a model obeys the boundary is not collected.
- **Lead opens every simulation with a kickoff briefing.** The `start` skill says one plain
  sentence first, then posts a ≤12-line briefing before the first checkpoint card: the decision,
  quick findings, and five stages (确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付 / Frame ·
  Basis · Simulate · Review · Decide) marked with where the human is needed. Pre-case wording bans
  internal words; phase briefs are headed `n/5`; the basis authorization card no longer prints the
  digest. Carrier-level proof only — live model trajectories are not collected.
- **One five-stage progress strip.** The dock and the not-ready brief derive the same five stages
  from existing projection fields and always say whether the human is needed ("等你：…", "进行中 ·
  暂不需要你", or stopped at the route choice). Chinese copy calls the Basis 推演依据 everywhere
  (was 基准); the first screen previews the route in one line. Not observed in a real browser.

## 0.6.0 — 2026-12-06

- **Migrated host baseline to DSH `dsh-v0.2.2-rc.5` and Node `>=24.9.0`.**
  Updated `engines.dsh` to `>=0.2.2-rc.5 <0.3.0`, `engines.node` to `>=24.9.0`,
  and all 19 `@deepseek-ai/*` peer dependencies to `>=0.2.2-rc.5`. Simplified
  dev vendor build to upstream `build:artifacts` and retired legacy custom
  build shims.
- **Aligned Lead subagent control and client navigation with DSH `0.2.2`.**
  Removed the retired `@deepseek-ai/dsh-tool-subagent-control/list-agents`
  entry from the Lead preset and configured `tool-subagent-control` with
  `interrupt: false` (`send_message`, `list_agents`, `wait_agent` on main
  entry). Updated `ExpertToolCard` to resolve `0.2.2` short-name subagent
  receipts and `block.meta.name` through `subagentCatalog` to real child UUIDs.
- **Purified new `0.2.2` host defaults as overridable bundle bases.**
  Disabled `skill-office`, `ui-agent-team`, and `ui-brand-official` in
  `cordis.patch.yml` (each remains re-enableable via profile patch / Settings),
  and followed `0.2.2` default-off `fs-observation-policy`.
- **Upgrade note (one-way session store).** DSH `0.2.2` writes named subagent
  catalog records (`subagent/catalog` v3) that DSH `0.2.1` cannot open; back up
  existing sessions and tarballs before upgrading.
- **The blank-session hero displays BizSim's bilingual headline and badge.**
  `conversation.hero.brand.mark` mounts `BizSimHeroMark` (`商业推演工作台` /
  `Business Simulation` + `BizSim`), while `[data-slot="conversation.hero.brand.mark"]`
  anchor CSS hides DSH's adjacent default `探索未至之境 预览版` (`Into the Unknown`
  `Preview`) without modifying `vendor/dsh`. Unloading restores the host fallback.
  Card: `2026-12-03-hero-brand-headline`.
- **The conversation opens in compact work details.** The bundle sets the
  `ui-chat` row's `transcriptView: compact` as a base, the same layer as the
  Chinese locale base: completed Turns fold, step titles show no command or path
  detail, and reasoning rows do not preview their first line, so a business
  reader no longer meets English process detail by default. A choice made in
  Settings → General → work details is written to the profile patch and wins;
  nothing is removed and the Trajectory ledger is unchanged. Card:
  `2026-11-30-pack-declarable-transcript-detail-default`.
- **A new DSH home inherits the user environment's credentials.** Before the Web
  client can ask for a model key, the pack's host half copies the references the
  current home does not resolve from the user's default home
  (`$BSIM_CREDENTIALS_HOME`, default `~/.dsh`) through the credential seam. It is
  missing-only, references-only and one-way; sign-in records are not copied, no
  value is logged, and `BSIM_INHERIT_CREDENTIALS=0` opts out. The previous
  behaviour was a documented allowance with no mechanism, so every fresh
  environment regressed to a hand copy.
- **Evidence.** `tests/lib/host/host-credentials.spec.mjs` mounts the real
  `credentials-local` provider; a fresh-home boot gains the references and a page
  check shows no onboarding step. Card:
  `BUG-095-fresh-home-credential-inheritance`.

## 0.5.6 — 2026-11-15

- **The working cut is installable from a clean clone.** `0.5.6` is an untagged
  working cut: both package files agree, `_dist/` is rebuilt from this commit,
  and a post-tag re-cut of `0.5.5` stays refused by design. The bump is the
  documented remedy, not a second artifact for one version.
- **The `bundledSkillDir` anchor is stated.** The Lead preset now names the
  profile root the loader resolves the expression against, and
  `tests/contracts/presets.spec.mjs` resolves it under a simulated
  `<profile>/node_modules` layout, so a package rename fails the spec.
- **Evidence.** `pnpm verify` passes all 20 gates and `pnpm test` passes 1291
  tests with none skipped; the handoff run is recorded in
  `docs/engineering/evaluation.md#clean-clone-baseline`.

## 0.5.5 — 2026-11-15

- **Lock ownership is fail-closed.** Stale-lock reclamation now uses a unique
  token, a reclamation claim, a second token read, and an ownership check before
  release; a concurrent bind test proves exactly one owner and a foreign lock is
  never deleted.
- **`export-dist` preserves the current artifact.** The tag check runs before
  `_dist/` is touched; a refused post-tag cut leaves the existing tarball in
  place and prints its path.
- **Decision home paths are compact.** `docs/reference/decisions.md` keeps the decision
  text and a short home hop; `docs/reference/decision-homes.md` keeps the long archive/spec path, and
  the archive index follows the home index so its D column stays correct.
- **Evidence.** `pnpm verify` passes every gate, `pnpm test` passes with no test
  skipped, the fourteen mutants are killed, and a live page/model turn returns
  `BIZSIM-E2E-OK`. L4 remains the separate human release gate.

## 0.5.4 — 2026-11-13

- **One version, one artifact.** `_dist/` and `checks/release/artifact-manifest.json`
  were re-cut under `0.5.3` after that tag existed, so one version named two
  tarballs (219088 bytes / `9f3694a3…` at the tag; 223673 bytes / `d8d5492b…` at
  HEAD). The tree is now `0.5.4` and `0.5.3` keeps its tag record. The `release`
  gate compares the working tree's artifact manifest with the current version's
  tag, and `export-dist` refuses to re-cut a tagged version whose digest would
  change. Both are keyless and fail on the defect this release fixes.
- **Evidence is reachable from a clone.** The L1/L2 report paths under `runtime/`
  are marked local-only in [evaluation](../../docs/engineering/evaluation.md); the shipped
  proof is the keyless suite, the gates, and this release record.
- **The handoff copy cannot drift silently.** `CLAUDE.md` must stay identical to
  `AGENTS.md`; a contract test fails when they differ.
- **Evidence.** `tests/checks/release/tag-artifact.test.mjs` covers the identity rule
  both ways; the `pnpm verify` / `pnpm test` run is recorded in
  [evaluation](../../docs/engineering/evaluation.md).
  Cutting the `0.5.4` tag stays the human release step ([release](../../docs/distribution/release.md)).

## 0.5.3 — 2026-11-11

- **Handoff is one clean release.** The fresh-clone fallback, the v9+ brief
  wording, and their tests are part of the release tree, not an uncommitted
  working-tree fix. `_dist/` is built from the release commit.
- **v9+ is a range, not an equality.** The Lead preset, the synthesize skill,
  and the run reference all cover `run_schema_version >= 9`; a contract test
  scans every shipped preset/scaffold carrier and fails on an equality.
- **A fresh clone can start the dev GUI.** `dev/gui.sh --dsh-bin <installed dsh>`
  and `--check` do not need `vendor/dsh/apps/web/dist`; a behavior test starts a
  temp profile through a fake installed CLI and verifies the page route.
- **Release artifacts are verifiable from a clone.** `export-dist` refuses a
  dirty tree (unless `--allow-dirty` is explicit) and writes a tracked
  `checks/release/artifact-manifest.json`; the manual digest can be checked
  against it even when the gitignored tarball is absent.
- **Evidence.** The narrow contract tests and the fresh-clone behavior test run
  keyless; the full `pnpm verify`/`pnpm test` run is recorded in the release
  closeout, not assumed here.

## 0.5.2 — 2026-11-10

- **Upgrade smoke handles the 0.5.x workspace contract.** `--ref 0.5.0` no longer
  passes a bare case directory to an `init` that requires `--workspace`; the
  historical branch now detects the 0.3+ workspace contract. `pnpm
  release:upgrade-smoke -- --ref 0.5.0` passes.
- **Release state.** `0.5.2` is the tagged tree; `0.5.1` is historical.

## 0.5.1 — 2026-11-10

- **Release state is honest.** `0.5.1` is the tagged tree; `0.5.0` remains a
  historical pre-publication tag. `release:tag-manifest` now refuses a
  current-version tag that is not HEAD.
- **The first screen has one path.** README and manual say Start page or right
  sidebar, list Run process, and keep `--port 3132` explicit because DSH's own
  default is 3080.
- **Code maps tell the truth.** Six cockpit routes (four read-only + two write);
  the New simulation form writes through host routes, not "no write control".
- **Handoff is reproducible from a clone.** README points at `pnpm export-dist`;
  the tarball stays gitignored and the manual stays tracked.
- **Evidence.** Client registration disposal test; README facts test; the real
  page probe and install/remove path re-run on the release tree.

## 0.5.0 — 2026-11-04

- **A closed run keeps its own account.** `advance --to closed` freezes the
  execution projection into `logs/session-summary.json` — the facts, when they
  were taken, and the log they came from — and `bsim trace` falls back to it when
  the DSH home no longer has the log. A readable log still wins; the raw log is
  never copied; `check --gate trace` still requires a live link (D101).
- **This pack owns the Agent Teams rows.** The official
  `agent-team-profile` bundle inserts the same row ids and additionally disables
  `tool-subagent*`, which these presets declare for panelists and validators, so
  the two layers are mutually exclusive. `setup`, `doctor` and `start` share one
  predicate and refuse a profile that selects both (D100).
- **The profile patch has exactly one writer, named.** `uninstall --legacy-rows`
  removes the four rows 0.3.x wrote, by exact block text, opt-in, keeping any row
  the user edited. That is the only exception to "the host owns the profile
  patch", and a test holds the count at one (D99).
- **Containment resolves symlinks.** `enterSession` no longer accepts a symlinked
  run whose target lives outside the workspace, and a workspace reached through a
  symlink now contains its own runs. One implementation
  (`lib/paths.mjs:insidePath`) serves both halves.
- **The review route is a tested judgement.** The `advance` transition's
  route-target matrix moved from the command into `lib/decisions.mjs` and is
  covered in process instead of by spawning the CLI.
- **Layout and names.** `lib/read.mjs` holds the `exists`/`read` pair that was
  hiding inside `md.mjs`; `lib/value.mjs` holds `isRecord`/`stableStringify`; the
  client's generated bundle is now balanced per part (no function body spans two
  files) with a guard; `scripts/bsim/README.md` maps every verb to its module.
- **Feedback paths.** `pnpm test` writes a JUnit report that names the test file
  (`classname`), the coverage floor moved into `package.json`, and the real-page
  probe renders a full 900x1600 decision brief and exits clean.

## 0.4.0 — 2026-11-02

- **Distribution, not a product.** The delivery is described by six axes with one
  owner each (`docs/distribution/contract.md`). <!-- term-policy: retirement note --> The two
  retired delivery words are rejected by the `terms` gate. <!-- term-policy: retirement note -->
- **No package `bin`.** The data CLI is invoked by its path inside the installed
  pack (`node <pack>/scripts/bsim/cli.mjs`) or through the run-local resolver,
  which now discovers a pack installed under `DSH_HOME` before `PATH`.
- **`bsim setup` records only.** It no longer installs, creates or edits a
  profile, and it refuses before writing when the pack is not a profile layer.
  `bsim uninstall` deletes only the deployment record; `--legacy-rows` removes
  the four rows 0.3.x wrote, once.
- **Install and uninstall are the host's own.** The generated manual carries the
  ten install sections, the CLI path, the restart requirement and the
  no-command-level-rollback rule; the market index is deferred until a published
  release exists.
- **One data card.** Every persistent fact is one row with owner, authority,
  source, path, scope, readers, writers, rebuildability and retention; the
  six-layer/6+2-plane taxonomies are retired.

## 0.3.0 — 2026-11-01

- **One profile, one workspace.** A run lives at `<workspace>/runs/case-<slug>/`
  inside your project; the Lead session opens on the project and binds the run
  as its effective working directory. `BSIM_CASES`, `--data`, and `casesRoot` are
  removed; `bsim adopt` is the one-way import.
- **Profile ownership is evidence-based.** `bsim setup` treats a profile as
  dedicated only for an explicit `--profile-mode`, a mode already recorded for
  it, or the product name `bizsim`. A shipped `web` profile is left untouched.
- **`bsim uninstall`.** Takes back the rows setup wrote (only while their text is
  unchanged) and the profile's deployment record; runs and sessions are never
  touched.
- **Publishable manifest.** No `private`, `engines.dsh` states a tested range
  (`>=0.2.1-rc.5 <0.3.0`), and the handoff manual names the
  artifact's SHA-256.
- Web-only: the Desktop `desktop` profile belongs to the Electron application and
  is refused by the install documentation and by `bsim setup`.

## 0.2.0

- Case-root layout (`<home>/../BizSim/cases`) with `BSIM_CASES` / `--data`
  overrides. Superseded by 0.3.0; see `bsim adopt`.

## 0.1.0

- First bundle release: five presets, run scaffold, and the `bsim` CLI.
