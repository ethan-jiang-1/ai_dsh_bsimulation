# Plugin publish contract: one form, six checks

> Read when: you publish the pack, add a preset/skill/tool, or change what the
> package contains. This page is the **plugin-publish** contract (DSH FAQ 24).
> The delivery promise around it — profile, runtime, app surface, home, lifecycle —
> is [distribution/contract](contract.md); when they disagree, it owns the
> delivery decision and `openspec/specs/platform/distribution` owns the behavior.

## 1. One publishable form

DSH auto-selects exactly one author-side form into a profile: a **bundle** — an
npm package whose `package.json` declares `dsh.bundle.patch`. A **profile** is
the user's composition, not something we publish. A **preset** is a row in a
bundle patch, not an executable or a directory. A **skill** is a read-only
asset discovered through a provider/root. A **client** is a `dsh.client` module
mounted by an enabled host row.

Our pack therefore ships:

- `dsh.bundle.patch` → `cordis.patch.yml` + five `presets/<role>/preset.patch.yml`;
  the bundle inserts only the BizSim HITL row. Full-run roles are fixed
  subagent tools inside the Lead preset, and no host agent tool is disabled. It
  supplies an overridable Lead default preset (`default: lead` on
  `agent-preset-registry`), Chinese locale base (`preference: zh`), compact
  work-details and usage base (`transcriptView: compact`,
  `performanceUsage: compact`), and code-view off base (`enabled: false` on
  `ui-settings`, keeping `ui-open-in-app` enabled), and hides 25 host-only Web
  UI and developer chrome rows (`ui-agent-preset`, `ui-permission`,
  `ui-plugin-manager`, `ui-schedule`, `entry-customization`,
  `ui-sidebar-terminal`, `ui-trajectory`, `ui-goal`, `ui-plan`, `ui-jobs`,
  `ui-cordis`, `ui-workflow-run`, `ui-skill`, `session-log-download`,
  `command-feedback`, `ui-message-feedback`, 8 developer Settings panels, and
  `ui-sidebar-files`) while keeping `permission`, `goal`/`goal-round-driver`,
  `shortcuts`, `ui-deliverables`, `ui-open-in-app`, and
  `ui-sidebar-documentpreview` enabled and letting a profile patch or user
  preference override any row.
- Host half → `src/index.ts` / `lib/index.js` (HITL answerer, egress guard, cockpit routes);
- presets → `@deepseek-ai/dsh-agent-preset` rows with complete `plugins` lists;
- skills → bundled `presets/<role>/skills/` via `bundledSkillDir`;
- client → `exports["./client"]` + `dsh.client`;
- display metadata → `icon.svg` + `locale/{en,zh}.json`;
- read-only run assets → `scaffold/`, copied into each run by `bsim init`.

The package has **no `bin` field**. The data CLI is a script inside the pack and
is invoked by path (`node <pack>/scripts/bsim/cli.mjs`), or through the
generated run-local resolver; it is not an install or launch entry
([contract §Deliberate deviations](contract.md#deliberate-deviations)).

## 2. Six publish checks

| Check | Hard failure? | Our proof |
|---|---|---|
| Entry form (`apply`, no mixed default) | load-time break | `src/index.ts` (built to `lib/index.js`) exports `apply`; host row loads it |
| Patch exists/parses; `dsh.bundle.patch` | install skip/reject | `checks/gates/pack.mjs` + `pnpm pack` |
| Self-contained entry/client/patch | post-install break | `pack-artifact` + `pack-install` |
| `engines.dsh` or DSH peers | install/activation reject | `engines.dsh` has a floor and a tested upper bound; `pack.mjs` requires the bound, the pinned host, exact patch-to-`peerDependencies` parity, and root `devDependencies` workspace mirroring |
| Declared `Config` validates | row skipped | Host half exports standard-schema `Config` (`src/index.ts` / `lib/index.js`: `hostLog`, `credentials`, `defaultWorkspace`, validated by `dsh-loader-composition.spec.mjs`); presets are static rows |
| Display metadata | quality only | `icon.svg` + `locale/*.json` checked by pack gate |

Do not re-derive: `dsh.compatibility` is not read; `agent.cordis.yml` as a
preset directory is retired; our files are **patch files** named
`preset.patch.yml`. `pnpm verify` runs the gates; `pnpm run release:smoke`
runs the keyless install/standalone/uninstall path.

## 3. Data

The pack contributes no data category of its own. Every persistent fact — its
owner, authority, source, path, scope, readers, writers, rebuildability and
retention — is one row in the [data card](../architecture/data-and-storage.md). Do not
add a second classification table here.

## 4. Deliberate exceptions

Do not "fix" these without a product decision.

The delivery-level choices (data CLI, thin bootstrap, deployment record) are
registered with their exit conditions in
[contract §Deliberate deviations](contract.md#deliberate-deviations). The
implementation-level ones are:

1. **Run-local resolver.** `bin/bsim` in a run is a generated resolver, not a
   code copy and not an install entry; it tries `BSIM_PACK`, then the installed
   pack under `$DSH_HOME/profiles/*/node_modules/dsh-bizsim-pack` matching the
   case's `created_with` version (failing closed on a version mismatch), then
   `bsim` on `PATH`. A moved run needs one of those three installed or explicit
   locations; it never walks out to a source checkout.
2. **Copied run manual/reference.** Read-only snapshots of the run contract for
   old/portable runs; `agent_pack` + the manual-drift warning prevent them from
   being treated as current authority.
3. **Source-mode tarball.** All runtime files are runnable `.js`/`.mjs`; there is
   no `lib/` build, and the manifest stays publish-ready (no `private`, with
   `author`, `keywords`, a bounded `engines.dsh`). Publishing is the human
   step in [release](release.md); the market index is generated from the
   same manifest by `tools/release/market-index.mjs`.
4. **Five DSH format adapters.** Most run outside the Host process where
   in-process services are unreachable, plus one detached source-store reader
   during boot:

   | private copy | module | DSH service it stands in for | why unreachable |
   |---|---|---|---|
   | session log layout, generations, zstd framing | `src/lib/session-log.mjs` | `ctx.sessionPersistence` / `ctx.sessionQuery` | `dsh` CLI has no session read |
   | profile `cordis.patch.yml` block rows | `scripts/bsim/profile-patch.mjs` | settings / `Config.volatile()` | `dsh` CLI has no config write |
   | home/profile resolution | `scripts/bsim/env.mjs` | `resolveDshHome()` / `resolveAgentsHome()` | zero-runtime-dependency pack (standalone) |
   | run receipt write | `src/host/receipts.mjs` | `ctx.fs.writeText` | no atomic append; the run is the bound working directory, not the session's header workspace |
   | `.credentials.yaml` `refs:` scan + detached `LocalCredentialProvider` mount | `src/host/credentials.mjs` | cross-home `ctx.credentials` enumeration | `credentials-local` exposes `describe(name)`/`resolve(name)` on the active home only, with no key-list API |

   One boundary, five call sites. An unknown session generation fails loud ([R-021](../../openspec/rejected/run.md#r-021));
   the credential adapter validates the host `Context`/`Provider` constructors
   and degrades cleanly to `unreadable-source` if the host changes shape;
   the profile patch refuses an unsupported shape instead of appending a second
   row. A DSH upgrade that changes any of these is a **pack compatibility
   event**, not silent drift.

   **The profile-patch adapter is the only one that writes, and it is one write.**
   `bsim uninstall --legacy-rows` removes the four rows 0.3.x `setup --install`
   wrote into the user's `<profile>/cordis.patch.yml`. DSH has no mechanism for
   this: its own writer only ever adds `{id, disabled}` overrides, and removal is
   `pnpm remove` plus `reconcileProfilePlugins`, which drops a *bundle's* layer
   but cannot delete a row someone inserted directly. That repair path is the sole
   exception to "the host owns the profile patch", and it is fenced: opt-in
   (`--legacy-rows`), exact block-text match only, a row the user edited is kept
   and named, `--allow-global` is required for a global home, and it never adds a
   row. Anything wider — a new row, a rewritten row, an unedited-user row — is a
   conformance break, not a convenience.

5. **User and project skill roots stay closed.** Every preset sets
   `includeDefaultRoots: false` and points `bundledSkillDir` at the pack, so a
   run's procedure is version-bound ([R-011](../../openspec/rejected/platform.md#r-011)). The expression is anchored at the
   profile root: the bundle layer mounts at `<profile>/`, so the installed pack
   is `<profile>/node_modules/<pack>` and the path is deliberately relative to
   it, not to the patch file. `tests/contracts/presets.spec.mjs` resolves the
   same expression under that layout. A user's own method has exactly two
   extension points: the run's `AGENTS.md` / method snapshot, or a profile-level
   `@deepseek-ai/dsh-skill-filesystem` row with `includeDefaultRoots: true` or
   `customSkillDirs`, added by the deployer. Revisit when T-021 fires.

6. **The official Agent Teams profile is refused for a tool-face reason.** The
   pack no longer inserts `agent-team`/`tool-agent-team`; full-run roles are
   fixed `tool-subagent` instances. The official
   `@deepseek-ai/dsh-experimental-agent-team-profile` still conflicts because it
   disables `tool-subagent*`, which those role tools need. `bsim setup`, `bsim
   doctor`, and `bsim start` share one predicate (`env.mjs:agentTeamOwnerConflict`)
   and refuse the combination on every path they control ([R-004](../../openspec/rejected/platform.md#r-004)); the refusal
   stays as an incompatible tool face rather than Agent Teams row ownership. The
   one path it cannot hook is the host's own install moment; a profile built that way
   is refused at the next launch instead of running half-configured.

## 5. Tests that keep this honest

| Claim | Evidence |
|---|---|
| Bundle metadata/patch/icon/locale; no `bin`; bounded engine | `checks/gates/pack.mjs` + `tests/checks/gates/framework.test.mjs` |
| Tarball contents / tracked surface | `checks/release/artifact.mjs` + `tests/checks/release/release-artifact.test.mjs` + `tests/checks/release/artifact-clean.test.mjs` |
| Clean install + standalone + uninstall + no pack writes | `checks/release/profile-smoke.mjs` + `pack-install` |
| Market index is a valid format-1 document | `tests/checks/release/market-index.test.mjs` (pinned host `parseMarketIndex`) |
| Generated manual repeats the release facts | `tests/checks/release/manual-facts.test.mjs` + `checks/gates/release.mjs` digest row |
| Real activation (boot, port accepts, no activation error) | `checks/release/profile-smoke.mjs` (boot) + `pack-install` |
| Preset layout / bundled skill root resolves (keyless) | `tests/contracts/presets.spec.mjs` :: every preset bundledSkillDir resolves to a real skill root |
| Pack identity / mismatch / moved run | `tests/lib/gates/agent-pack.e2e.mjs`, `tests/lib/case/portability.e2e.mjs` |
| closed vs published | `tests/lib/delivery/publish.spec.mjs` |
| run isolation | `tests/lib/run/isolation.e2e.mjs` |
| Concurrent single writer (fail closed, exactly once) | `tests/cli/concurrency.e2e.mjs`; installed artifact: `checks/release/profile-smoke.mjs` + `tag-smoke.mjs` |
| Model-visible request rebuilds from a fixture log | `tests/lib/evidence/replay.spec.mjs` |
| Effective preset = last seat selection | `tests/lib/evidence/replay.spec.mjs`, `tests/lib/evidence/trace.spec.mjs` |
| Restricted run fences the shell to the run CLI | `tests/hitl/egress.spec.mjs` |
| Setup home roots (whitelist diff) | `tests/cli/setup-data.e2e.mjs` |
| host effective directory | `tests/lib/host/host-directory.spec.mjs` |
| Home/data/doctor boundaries | `tests/installation/home-resolution.spec.mjs`, `setup-doctor-boundaries.e2e.mjs` |
| Profile coexistence (dedicated/shared) | `checks/release/profile-smoke.mjs` shared smoke + `tests/installation/setup-doctor-boundaries.e2e.mjs` |
| Workspace/run resolver/session containment | `tests/installation/case-boundaries.e2e.mjs` |
| Run/deployment data card / doctor inventory / clean | `tests/cli/setup-data.e2e.mjs` + `tests/contracts/doc-contract.spec.mjs` |
| Setup record per profile | `tests/cli/setup-data.e2e.mjs` + `tests/installation/setup-doctor-boundaries.e2e.mjs` |
| Portable present receipt (log-first, `receipt-only` fallback) | `tests/lib/evidence/present-receipt.spec.mjs`, `tests/lib/host/host-receipt.spec.mjs`, `tests/lib/delivery/publish.spec.mjs` |
| BP provenance note (basename, digest, no machine path) | `tests/lib/run/bp-source.spec.mjs` |
| Schema compatibility / accept / migrate | `tests/lib/case/compat.e2e.mjs`, `tests/lib/case/pack-id.spec.mjs`, `tests/lib/gates/agent-pack.e2e.mjs` |
| Session-log adapter / canonical path | `tests/lib/evidence/session-adapter.e2e.mjs`, `tests/lib/evidence/session-log.spec.mjs` |
| Workspace resolution / DSH-owned guards | `tests/cli/setup-data.e2e.mjs`, `tests/lib/case/portability.e2e.mjs` |
| Export/import tar and manifest | `tests/lib/case/case-tar.spec.mjs`, `tests/cli/export.e2e.mjs` |
| Archive/restore/purge | `tests/cli/archive.e2e.mjs` |

Live page/model turns are **controlled observations**, not CI gates. `pnpm
verify` includes `pack-install` (keyless); a real model turn is separate.

**Why not `--dump-config-schema`.** On this host version it exits 1 for any
profile that carries preset rows, with `unrecognized Loader tree carrier` at the
preset entries (reproduced on a clean temp profile). The schema proxy walks the
nested `plugins` lists inside a preset config and loses the EntryGroup identity.
The pack therefore proves activation with a real boot instead: start the
installed profile, wait for the port to accept, assert no activation error, stop
it. Revisit the schema route if the host fixes the proxy.

## 6. Publishing checklist

- [ ] `pnpm verify` (it prints the gate count) and `pnpm test` green; `pnpm release:preflight --previous-ref <ref>` green on macOS/Linux.
- [ ] `pnpm run release:smoke` green; `pnpm run release:upgrade-smoke -- --ref <previous-release-ref>` green; `pnpm export-dist` regenerates `_dist/` and only its manual is tracked.
- [ ] `pnpm pack --dry-run` contains icon/locale/preset patches/client/HITL.
- [ ] `bsim doctor --profile <p> --workspace <dir>` clean; one-of-two resolved.
- [ ] README Data/Compatibility still matches the code; `engines.dsh` is bounded to the tested host line.
- [ ] No run data, secrets, or absolute machine paths in the tarball.

## See also

- Delivery contract: [contract](contract.md)
- Authoring: [plugin-authoring](../engineering/plugin-authoring.md)
- Release: [release](release.md)
- Standalone: [standalone](standalone.md)
- Pack README: [packages/bizsim-pack/README](../../packages/bizsim-pack/README.md)
