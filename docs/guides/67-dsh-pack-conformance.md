# 67 — Plugin publish contract: one form, six checks

> Read when: you publish the pack, add a preset/skill/tool, or change what the
> package contains. This page is the **plugin-publish** contract (DSH FAQ 24).
> The delivery promise around it — profile, runtime, app surface, home, lifecycle —
> is [68-distribution](68-distribution.md); when they disagree, 68 owns the
> delivery decision and `openspec/specs/distribution` owns the behavior.

## 1. One publishable form

DSH auto-selects exactly one author-side form into a profile: a **bundle** — an
npm package whose `package.json` declares `dsh.bundle.patch`. A **profile** is
the user's composition, not something we publish. A **preset** is a row in a
bundle patch, not an executable or a directory. A **skill** is a read-only
asset discovered through a provider/root. A **client** is a `dsh.client` module
mounted by an enabled host row.

Our pack therefore ships:

- `dsh.bundle.patch` → `cordis.patch.yml` + five `presets/<role>/preset.patch.yml`;
  the bundle inserts only the Agent Teams host rows and the BizSim HITL row. It
  does not set a global default preset/locale or disable host tools.
- Host half → `src/index.js` (HITL answerer, egress guard, cockpit routes);
- presets → `@deepseek-ai/dsh-agent-preset` rows with complete `plugins` lists;
- skills → bundled `presets/<role>/skills/` via `bundledSkillDir`;
- client → `exports["./client"]` + `dsh.client`;
- display metadata → `icon.svg` + `locale/{en,zh}.json`;
- read-only run assets → `scaffold/`, copied into each run by `bsim init`.

The package has **no `bin` field**. The data CLI is a script inside the pack and
is invoked by path (`node <pack>/scripts/bsim/cli.mjs`), or through the
generated run-local resolver; it is not an install or launch entry
([68 §Deliberate deviations](68-distribution.md#deliberate-deviations)).

## 2. Six publish checks

| Check | Hard failure? | Our proof |
|---|---|---|
| Entry form (`apply`, no mixed default) | load-time break | `src/index.js` exports `apply`; host row loads it |
| Patch exists/parses; `dsh.bundle.patch` | install skip/reject | `checks/gates/pack.mjs` + `pnpm pack` |
| Self-contained entry/client/patch | post-install break | `pack-artifact` + `pack-install` |
| `engines.dsh` or DSH peers | install/activation reject | `engines.dsh` has a floor and a tested upper bound; `pack.mjs` requires the bound and the pinned host |
| Declared `Config` validates | row skipped | no `Config` on the Host half; presets are static rows |
| Display metadata | quality only | `icon.svg` + `locale/*.json` checked by pack gate |

Do not re-derive: `dsh.compatibility` is not read; `agent.cordis.yml` as a
preset directory is retired; our files are **patch files** named
`preset.patch.yml`. `pnpm verify` runs the gates; `pnpm run release:smoke`
runs the keyless install/standalone/uninstall path.

## 3. Data

The pack contributes no data category of its own. Every persistent fact — its
owner, authority, source, path, scope, readers, writers, rebuildability and
retention — is one row in the [data card](../design/80-case-data.md). Do not
add a second classification table here.

## 4. Deliberate exceptions

Do not "fix" these without a product decision.

The delivery-level choices (data CLI, thin bootstrap, deployment record) are
registered with their exit conditions in
[68 §Deliberate deviations](68-distribution.md#deliberate-deviations). The
implementation-level ones are:

1. **Run-local resolver.** `bin/bsim` in a run is a generated resolver, not a
   code copy and not an install entry; it tries `BSIM_PACK`, then the installed
   pack under `$DSH_HOME/profiles/*/node_modules/dsh-bizsim-pack`, then the
   repository fallback. A moved run needs one of the three.
2. **Copied run manual/reference.** Read-only snapshots of the run contract for
   old/portable runs; `agent_pack` + the manual-drift warning prevent them from
   being treated as current authority.
3. **Source-mode tarball.** All runtime files are runnable `.js`/`.mjs`; there is
   no `lib/` build, and the manifest stays publish-ready (no `private`, with
   `author`, `keywords`, a bounded `engines.dsh`). Publishing is the human
   step in [65-release](65-release.md); the market index is generated from the
   same manifest by `checks/release/market-index.mjs`.
4. **Four DSH format adapters.** `bsim` runs outside the Host process, so the
   in-process services that would make these facts DSH-native are unreachable:

   | private copy | module | DSH service it stands in for | why unreachable |
   |---|---|---|---|
   | session log layout, generations, zstd framing | `src/lib/session-log.mjs` | `ctx.sessionPersistence` / `ctx.sessionQuery` | `dsh` CLI has no session read |
   | profile `cordis.patch.yml` block rows | `scripts/bsim/profile-patch.mjs` | settings / `Config.volatile()` | `dsh` CLI has no config write |
   | home/profile resolution | `scripts/bsim/env.mjs` | `resolveDshHome()` / `resolveAgentsHome()` | zero-runtime-dependency pack (standalone) |
   | run receipt write | `src/host/receipts.mjs` | `ctx.fs.writeText` | no atomic append; the run is the bound working directory, not the session's header workspace |

   One boundary, four call sites. An unknown session generation fails loud (D72);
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
   run's procedure is version-bound (D77). A user's own method has exactly two
   extension points: the run's `AGENTS.md` / method snapshot, or a profile-level
   `@deepseek-ai/dsh-skill-filesystem` row with `includeDefaultRoots: true` or
   `customSkillDirs`, added by the deployer. Revisit when T-021 fires.

6. **Two experimental DSH plugins are a release dependency.** `agent-team` and
   `tool-agent-team` live under `packages/experimental/`. They are a product
   decision (D4): a full run's collaboration channel, inserted by the bundle
   patch and declared as peers. Mitigations: `engines.dsh` gates the whole host
   range; the pack imports neither at runtime (they are rows, not code imports);
   a DSH release that removes or renames them is a **pack compatibility event**.

   **Owner: this pack, and the two owners do not coexist (D100).** The official
   `@deepseek-ai/dsh-experimental-agent-team-profile` bundle inserts the same two
   row ids, and the layers are *not* interchangeable: it also disables
   `tool-subagent*`, which this pack's presets declare to reach panelists and
   validators. Depending on the official bundle would turn a one-tarball install
   into a two-package dance and take away a tool face the product needs; a
   conditional yield would need a runtime condition inside a patch layer, which is
   neither visible nor verifiable. So the pack keeps the rows and **refuses the
   combination on every path it controls** — `bsim setup`, `bsim doctor`, and
   `bsim start` share one predicate (`env.mjs:agentTeamOwnerConflict`). The one
   path it cannot hook is the host's own install moment; a profile built that way
   is refused at the next launch instead of running half-configured.

## 5. Tests that keep this honest

| Claim | Evidence |
|---|---|
| Bundle metadata/patch/icon/locale; no `bin`; bounded engine | `checks/gates/pack.mjs` + `tests/checks/framework.test.mjs` |
| Tarball contents / tracked surface | `checks/release/artifact.mjs` + `tests/checks/release-artifact.test.mjs` + `tests/installation/artifact-clean.test.mjs` |
| Clean install + standalone + uninstall + no pack writes | `checks/release/profile-smoke.mjs` + `tests/checks/install-gate.test.mjs` |
| Market index is a valid format-1 document | `tests/checks/market-index.test.mjs` (pinned host `parseMarketIndex`) |
| Generated manual repeats the release facts | `tests/checks/manual-facts.test.mjs` + `checks/gates/release.mjs` digest row |
| Real activation (boot, port accepts, no activation error) | `checks/release/profile-smoke.mjs` (boot) + `tests/checks/install-gate.test.mjs` |
| Preset layout / bundled skill root resolves (keyless) | `tests/contracts/presets.test.mjs` :: every preset bundledSkillDir resolves to a real skill root |
| Pack identity / mismatch / moved run | `tests/lib/gates/agent-pack.test.mjs`, `tests/lib/case/portability.test.mjs` |
| closed vs published | `tests/lib/gates/publish.test.mjs` |
| run isolation | `tests/lib/core/isolation.test.mjs` |
| Concurrent single writer (fail closed, exactly once) | `tests/cli/concurrency.test.mjs` |
| Model-visible request rebuilds from a fixture log | `tests/lib/evidence/replay.test.mjs` |
| Effective preset = last seat selection | `tests/lib/evidence/replay.test.mjs`, `tests/lib/evidence/trace.test.mjs` |
| Restricted run fences the shell to the run CLI | `tests/lib/evidence/egress.test.mjs` |
| Setup home roots (whitelist diff) | `tests/cli/setup-data.test.mjs` |
| host effective directory | `tests/lib/host/host-directory.test.mjs` |
| Home/data/doctor boundaries | `tests/installation/home-resolution.test.mjs`, `setup-doctor-boundaries.test.mjs` |
| Profile coexistence (dedicated/shared) | `checks/release/profile-smoke.mjs` shared smoke + `tests/installation/setup-doctor-boundaries.test.mjs` |
| Workspace/run resolver/session containment | `tests/installation/case-boundaries.test.mjs` |
| Run/deployment data card / doctor inventory / clean | `tests/cli/setup-data.test.mjs` + `tests/contracts/doc-contract.test.mjs` |
| Setup record per profile | `tests/cli/setup-data.test.mjs` + `tests/installation/setup-doctor-boundaries.test.mjs` |
| Portable present receipt (log-first, `receipt-only` fallback) | `tests/lib/gates/present-receipt.test.mjs`, `tests/lib/host/host-receipt.test.mjs`, `tests/lib/gates/publish.test.mjs` |
| BP provenance note (basename, digest, no machine path) | `tests/lib/core/bp-source.test.mjs` |
| Schema compatibility / accept / migrate | `tests/lib/case/compat.test.mjs`, `tests/lib/case/pack-id.test.mjs`, `tests/lib/gates/agent-pack.test.mjs` |
| Session-log adapter / canonical path | `tests/lib/evidence/session-adapter.test.mjs`, `tests/lib/evidence/session-log.test.mjs` |
| Workspace resolution / DSH-owned guards | `tests/cli/setup-data.test.mjs`, `tests/lib/case/portability.test.mjs` |
| Export/import tar and manifest | `tests/lib/case/case-tar.test.mjs`, `tests/cli/export.test.mjs` |
| Archive/restore/purge | `tests/cli/archive.test.mjs` |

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

- Delivery contract: [68-distribution](68-distribution.md)
- Authoring: [62-plugin-authoring](62-plugin-authoring.md)
- Release: [65-release](65-release.md)
- Standalone: [66-standalone](66-standalone.md)
- Pack README: [packages/bizsim-pack/README](../../packages/bizsim-pack/README.md)
