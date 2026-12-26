# Rejected: platform

## Scope

Rejected architecture routes, forbidden host/packaging seams, and eliminated
deployment alternatives for the `platform` domain (`platform/host-boundary`,
`platform/host-runtime`, `platform/distribution`, `platform/deployment`). Enforced by
`checks/gates/rejected.ts`.

## Active

### <a id="r-001"></a>R-001 — Patching `vendor/dsh`, agent-initiated bumps, or non-upstream-sync changes
- **Seam**: `host-boundary`
- **Rejected**: Editing, patching, forking, cherry-picking, leaving untracked files inside `vendor/dsh/`, importing `vendor/dsh` internal paths from shipped pack code, replacing the `160000` gitlink with a tracked source copy, or adjusting the `vendor/dsh` pin without an explicit, deterministic human instruction or via anything other than clean upstream sync.
- **Why**: Breaks DSH upgradeability, violates the pinned host-skeleton boundary (`CHARTER.md` §1), introduces untracked fork drift, and lets shipped pack code depend on private host internals that vanish in standalone installs.
- **Instead**: Keep `vendor/dsh` as a strictly read-only pinned git submodule (`vendor/MANIFEST.json`) tracking upstream; import only `peerDependencies` public packages; record host gaps in `_backlog/issues/` + `openspec/triggers.md`. Adjust `vendor/dsh` **only** upon an explicit, deterministic human instruction and **only** via clean upstream sync.
- **Reopen when**: never: core host-skeleton invariant (`CHARTER.md` §1).
- **Origin**: `2026-10-22-host-boundary-vendor-mode`, `CHARTER.md` (Legacy: D1, D111)

### <a id="r-002"></a>R-002 — Pre-splitting `packages/bizsim-pack` or shipping a custom executable / runtime
- **Seam**: `distribution`
- **Rejected**: Splitting `packages/bizsim-pack` into preventive `flows/` + `tools/` + `pack/` packages, adding a package `bin` entry, or shipping a standalone agent runtime, database, or web server.
- **Why**: Creates speculative packaging boundaries with no second consumer, duplicates DSH's runtime/CLI lifecycle, and breaks the single-tarball DSH plugin install surface.
- **Instead**: Ship one read-only DSH plugin unit (`packages/bizsim-pack`) installed into a user-owned DSH profile (`dsh --profile bizsim`).
- **Reopen when**: A real second external consumer needs an independently versioned subpackage (`openspec/policies/simple-reliable-control.md`).
- **Origin**: `2026-10-25-pack-distribution`, `docs/architecture/overview.md` (Legacy: D2, D58)

### <a id="r-003"></a>R-003 — Adding third-party runtime npm dependencies to `packages/bizsim-pack`
- **Seam**: `distribution | host-boundary`
- **Rejected**: Adding runtime npm dependencies (`pdf-parse`, `pdfjs-dist`, `mammoth`, `fflate`, `adm-zip`, `zod`, `@deepseek-ai/schemastery`, or direct dep on `@deepseek-ai/dsh-client-ui-primitives`) to `packages/bizsim-pack/package.json`.
- **Why**: Breaks the zero-runtime-dependency offline tarball contract (`pack-install`), inflates install-time supply-chain/network failure modes, and risks schema/version skew against the host's own module loader.
- **Instead**: Keep `packages/bizsim-pack` zero-runtime-dependency using Node built-ins (`node:zlib`, `node:fs`), `peerDependencies` for DSH public packages, and lightweight Standard Schema validation objects.
- **Reopen when**: A proven runtime requirement cannot be satisfied reliably with Node built-ins or DSH host peers and offline tarball install semantics are explicitly re-baselined.
- **Origin**: `2026-12-04-intake-ingest-and-convert`, `2026-11-30-host-plugin-contract-and-loader-composition`, `2026-11-28-trajectory-diagnostic-probe-and-playbook`, `2026-11-26-cockpit-native-visual-foundation`

### <a id="r-004"></a>R-004 — Mounting official DSH Agent Teams or shipping AT rows in the pack
- **Seam**: `host-boundary | distribution`
- **Rejected**: Enabling or co-installing DSH's official `agent-team-profile` / Agent Teams bundle rows alongside `dsh-bizsim-pack`.
- **Why**: Upstream `agent-team-profile` inserts colliding IDs and disables `tool-subagent*`, directly breaking BizSim's fixed `analyst`/`critic`/`panelist`/`validator` subagent tools; because the pack cannot hook install time, coexistence silently corrupts role orchestration.
- **Instead**: Use BizSim's fixed depth-1 subagent role tools and refuse Agent Teams rows via shared predicates in `setup` / `doctor` / `start`.
- **Reopen when**: Upstream DSH makes Agent Teams non-exclusive with fixed `tool-subagent*` presets and provides deterministic role isolation.
- **Origin**: `2026-11-11-worker-topology`, `docs/distribution/pack-conformance.md` (Legacy: D4, D100, D115)

### <a id="r-006"></a>R-006 — Appending custom events into DSH session logs or mutating tool results for host telemetry
- **Seam**: `host-boundary`
- **Rejected**: Calling `Session.append` / `appendPluginRecord` to write custom BizSim event types into DSH session JSONL logs, or mutating tool result payloads to smuggle host telemetry.
- **Why**: `Session.append` cannot mark plugin records ignorable for replay/compaction, risking session-log corruption and breaking DSH v4 readers and replay snapshots.
- **Instead**: Emit redacted structured `bizsim:*` records via `ctx.logger` (persisted to rotating `bizsim-host.jsonl`) and write portable present receipts to `<run>/logs/present.jsonl`.
- **Reopen when**: Upstream DSH provides a formally supported, replay-safe plugin event channel on `Session`.
- **Origin**: `2026-11-28-runtime-native-trace-and-logging`, `openspec/specs/platform/host-boundary/spec.md`

### <a id="r-007"></a>R-007 — Using `process.cwd()` for session directory resolution or regex-scraping upstream schema source
- **Seam**: `host-boundary`
- **Rejected**: Reading `process.cwd()` inside host hooks to guess a session's working directory, or regex-scraping `vendor/dsh` `.ts` source files to mirror upstream `Config` schemas.
- **Why**: `process.cwd()` belongs to the DSH server process, not the active session (cross-session corruption); regex-scraped shadow schemas drift silently on upstream formatting refactors.
- **Instead**: Resolve session directory via binding -> `ctx.workingDirectory.get(session)` -> `session.header.cwd`; validate upstream `Config` shapes by importing real exported Schemastery/Standard Schema objects in tests.
- **Reopen when**: never: single-truth host seam invariant.
- **Origin**: `2026-11-28-pack-peers-and-context-budget`, `openspec/specs/platform/host-boundary/spec.md`

### <a id="r-008"></a>R-008 — Exporting a `default` export on `packages/bizsim-pack/src/index.ts`
- **Seam**: `host-boundary`
- **Rejected**: Adding `export default` alongside named `name`, `Config`, and `apply` on the Cordis host plugin entry `packages/bizsim-pack/src/index.ts` (compiled to `packages/bizsim-pack/lib/index.js`).
- **Why**: Cordis `Loader.prototype.unwrapExports` unwraps a default export and strips sibling named `Config`/`inject` exports, silently disabling config validation and service injection under the real Loader.
- **Instead**: Export only named `{ name, Config, apply }` (with zero default export) and pin the contract under the real Cordis Loader test.
- **Reopen when**: Upstream Cordis changes `unwrapExports` semantics and the real Loader contract test is updated accordingly.
- **Origin**: `2026-11-30-host-plugin-contract-and-loader-composition`, `openspec/specs/platform/host-boundary/spec.md`

### <a id="r-009"></a>R-009 — Legacy case-root flags (`BSIM_CASES`, `--data`, `casesRoot`) and automatic default-workspace takeover
- **Seam**: `deployment`
- **Rejected**: Resolving cases from legacy `<home>/cases`, `BSIM_CASES`, `--data`, or `casesRoot`, or mutating an existing non-empty DSH home's default workspace during bootstrap.
- **Why**: Splits case data away from the user's project workspace (creating hidden global data stores) and hijacks existing DSH users' active workspace registry on upgrade.
- **Instead**: Anchor runs strictly under `<workspace>/runs/case-<slug>/` (fail loud on removed legacy flags; migrate legacy cases explicitly via `bsim adopt`) and bootstrap `default-bsim-workspace` only on a fresh empty home (`BSIM_AUTO_DEFAULT_WORKSPACE=0` opt-out).
- **Reopen when**: never: workspace-owned data boundary (`openspec/specs/platform/deployment/spec.md`, `docs/architecture/data-and-storage.md`).
- **Origin**: `2026-11-01-workspace-session-identity`, `2026-11-28-default-bsim-workspace`, `2026-11-28-profile-default-workspace-config` (Legacy: D20, D67, D71, D89, D147)

### <a id="r-010"></a>R-010 — Failing `bsim doctor` with a hard error when the original install tarball was deleted
- **Seam**: `deployment | distribution`
- **Rejected**: Treating a deleted source `.tgz` path after installation as a hard `doctor` error blocking runtime operation, or mutating the host's installed `node_modules` silently.
- **Why**: Once unpacked into the profile's `node_modules/dsh-bizsim-pack`, the installed pack operates normally; only future upgrades require a new tarball path, so failing hard causes false-alarm outages on working deployments.
- **Instead**: Report missing source tarball clearly as an upgrade-path warning with actionable reinstall/upgrade command guidance while verifying the live installed pack health.
- **Reopen when**: DSH changes plugin loading to require the original tarball to remain present on disk at runtime.
- **Origin**: `2026-12-03-deleted-tarball-upgrade-recovery`, `openspec/specs/platform/deployment/spec.md`

### <a id="r-011"></a>R-011 — Folding profile config into `behaviorDigest` or auto-enabling ambient user/project skill roots
- **Seam**: `distribution | deployment`
- **Rejected**: Folding user profile patches into `state.json#agent_pack.behaviorDigest`, or auto-enabling project/user ambient skill roots without explicit opt-in.
- **Why**: `behaviorDigest` identifies the shipped read-only pack's behavioral surface; mixing mutable profile edits into it causes spurious incompatibility across identical pack versions, while ambient skill roots silently alter governed run behavior without audit visibility.
- **Instead**: Keep `behaviorDigest` strictly pack-scoped and keep house-method customization explicit (`openspec/triggers.md` `T-020` for non-gating `linked_profile`, `T-021` for explicit `customSkillDirs`).
- **Reopen when**: `T-020` or `T-021` fires in `openspec/triggers.md`.
- **Origin**: `2026-10-27-case-compat-and-migration`, `docs/distribution/pack-conformance.md` (Legacy: D77, D78)

### <a id="r-012"></a>R-012 — Re-cutting a tagged release artifact under the same version or unbounded `engines.dsh`
- **Seam**: `distribution`
- **Rejected**: Overwriting `_dist/dsh-bizsim-pack-<version>.tgz` with different bytes after version tag `<version>` exists, declaring unbounded `engines.dsh` (`*` / `>=` with no upper bound), or copying OAuth/sign-in `records` during fresh-home credential inheritance.
- **Why**: Destroys release reproducibility (`one tag = one artifact`), lets untested breaking DSH majors install silently, and leaks interactive sign-in session tokens across isolated homes.
- **Instead**: Bump version before re-cutting any tagged tarball (`checks/gates/release.ts`), keep `engines.dsh` bounded to tested DSH versions, and restrict credential inheritance strictly to unresolved one-way `refs:` without touching sign-in `records`.
- **Reopen when**: never: release integrity and credential containment invariant.
- **Origin**: `2026-10-26-dist-export`, `2026-11-28-credentials-ledger-and-doctor-honesty`, `docs/distribution/release.md` (Legacy: D64, D98, D126, D144)

### <a id="r-013"></a>R-013 — Letting `bsim setup` or `uninstall` edit unrelated host patch rows or export shell API keys for headless dev
- **Seam**: `deployment | host-boundary`
- **Rejected**: Writing/rewriting arbitrary DSH profile patch rows from `bsim setup` (outside `uninstall --legacy-rows` cleanup), or instructing developers to export raw `DEEPSEEK_API_KEY` env vars to work around missing headless credentials.
- **Why**: Profile patch ownership belongs to the host and user; raw env-var keys bypass the local credential store and leak into shell history/logs.
- **Instead**: Let DSH own profile patches (keeping only explicit `uninstall --legacy-rows` migration cleanup) and mount the isolated local credential store via `tools/dev/headless.sh`.
- **Reopen when**: never: host profile-patch ownership and local credential-store containment (note: if DSH's headless bundle natively mounts `credentials-local`, retire only the `tools/dev/headless.sh` wrapper patch in `Instead`; `T-025` resolved via wrapper).
- **Origin**: `2026-11-02-profile-ownership`, `docs/distribution/pack-conformance.md`, `tools/dev/headless.sh` (Legacy: D99, D135)

### <a id="r-059"></a>R-059 — Writing global `~/.dsh`, binding port `3080`, or mutating user profile settings from the pack
- **Seam**: `host-boundary | deployment`
- **Rejected**: Writing `~/.dsh` during dev/tests, binding default global GUI port `3080` in dev tooling, writing `agent-preset-registry` / `locale` / `ui-chat` into user profile patches from `bsim setup`, calling `setLocale` / `setTranscriptView` or mutating `selectedDefault` to overwrite user preferences, replacing `workspace-controller`, or running `setup --from-tarball` / `--profile-mode` profile-owned installers.
- **Why**: Contaminates a developer's or end-user's personal DSH home and profile composition ("impolite guest"), hijacks user overrides, and breaks DSH's native install order (`profile -> plugin add -> launch`).
- **Instead**: Keep dev work isolated under `DSH_HOME=runtime/harness-home` (`tools/dev/env.sh`) on dedicated ports; express pack defaults (`agent-preset-registry.config.default: lead`, `locale.preference: zh`, `ui-chat: compact`) strictly as overridable composition bases in `packages/bizsim-pack/cordis.patch.yml` so user Settings (`selectedDefault`) and profile patches always win; let `dsh plugin add` own installation while `bsim setup` only validates and records `setup.json`.
- **Reopen when**: never: core polite-guest and dev-isolation invariant (`docs/engineering/dev-environment.md`, `openspec/specs/platform/host-boundary/spec.md`).
- **Origin**: `pack-zero-choice-lead-preset` (supersedes `R-005`: preserves polite-guest bans while permitting overridable bundle `agent-preset-registry.config.default: lead`)

## Superseded

| ID | Rejected route | Superseded by |
|---|---|---|
| <a id="r-005"></a>R-005 | Banning bundle-level `agent-preset-registry` default preset alongside global `~/.dsh`, port `3080`, and user profile-patch writes | `pack-zero-choice-lead-preset` (`R-059` keeps all host-home, port, and profile-patch write bans while permitting overridable bundle `default: lead`) |
