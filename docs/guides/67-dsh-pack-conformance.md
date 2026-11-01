# 67 — DSH pack conformance: publish, presets, data planes

> Read when: you publish the pack, add a preset/skill/tool, or change where
> state/data lives. This page is the durable summary; the source study is
> `_faq_on_digested/24_plugin-publish-and-agent-data-planes` in the DSH FAQ
> workspace (baseline `dsh-v0.2.1-rc.3`; this repo pins `rc.2`).

## 1. One publishable form

DSH auto-selects exactly one author-side form into a profile: a **bundle** — an
npm package whose `package.json` declares `dsh.bundle.patch`. A **profile** is
the user's composition, not something we publish. A **preset** is a row in a
bundle patch, not an executable or a directory. A **skill** is a read-only
asset discovered through a provider/root. A **client** is a `dsh.client` module
mounted by an enabled Host row.

Our pack therefore ships:

- `dsh.bundle.patch` → `cordis.patch.yml` + five `presets/<role>/preset.patch.yml`;
  the bundle inserts only the Agent Teams host rows and the BizSim HITL row. It
  does not set a global default preset/locale or disable host tools; dedicated
  setup adds defaults, shared setup leaves them alone.
- Host half → `src/index.js` (HITL answerer, egress guard, cockpit routes);
- presets → `@deepseek-ai/dsh-agent-preset` rows with complete `plugins` lists;
- skills → bundled `presets/<role>/skills/` via `bundledSkillDir`;
- client → `exports["./client"]` + `dsh.client`;
- display metadata → `icon.svg` + `locale/{en,zh}.json`;
- read-only run assets → the pack's run scaffold assets (`workspace/`; rename to
  `scaffold/` pending), copied into each run by `bsim init`.

## 2. Six publish checks

| Check | Hard failure? | Our proof |
|---|---|---|
| Entry form (`apply`, no mixed default) | load-time break | `src/index.js` exports `apply`; host row loads it |
| Patch exists/parses; `dsh.bundle.patch` | install skip/reject | `checks/gates/pack.mjs` + `pnpm pack` |
| Self-contained entry/client/patch | post-install break | `pack-artifact` + `pack-install` |
| `engines.dsh` or DSH peers | install/activation reject | `engines.dsh` (a floor, never a ceiling: the plugin market evaluates this exact range) + pack gate |
| Declared `Config` validates | row skipped | no `Config` on the Host half; presets are static rows |
| Display metadata | quality only | `icon.svg` + `locale/*.json` checked by pack gate |

Do not re-derive: `dsh.compatibility` is not read; `agent.cordis.yml` as a
preset directory is retired; our files are **patch files** named
`preset.patch.yml`. `pnpm verify` runs the gates; `pnpm run release:smoke`
runs the keyless install/standalone/uninstall path.

## 3. Data planes (6 + 2)

The layer model is **pack → profile → workspace**: the pack is read-only, the
profile is the user-owned launch composition, and the workspace is the user's
project. The run bundle is inside the workspace, not the workspace itself.

| Plane | What lives there | Our carrier | Written by |
|---|---|---|---|
| D definition | bundle patch, preset rows, Config defaults | `presets/*/preset.patch.yml`, `cordis.patch.yml` | pack author; read-only at runtime |
| C code | host half, client, CLI | `src/`, `scripts/bsim/`, prebuilt `src/client/client.js` | pack author; replaced on upgrade |
| W workspace | run files, state, artifacts, export packages, run-set bookkeeping | `<workspace>/runs/case-<slug>/`, `runs/.bizsim.json`, `runs/INDEX.md`, `runs/.archive/`, `--out` tar | `bsim` (single state writer), agents for artifacts, host half for `logs/present.jsonl`; export/archive are copies/moves |
| U home | profile, user settings/skills, first-use workspace | `$DSH_HOME/profiles/...`, `$DSH_HOME/workspace-documents` | `dsh plugin`, `bsim setup` |
| S session | event log, projections, preset choice | `$DSH_HOME/sessions/...`; the run stores `session_id` and a present receipt | DSH host / host half |
| H host state | workspace records, deployment metadata | profile/workspace documents; per-profile `setup.json` registry (H-plane file, P4 promise) | DSH / `bsim setup` |
| K cache | rebuildable data | none | — |
| X credentials | tokens/keys | DSH credential service; pack contains none | user |

Rules we keep:

- **R1 package is not data.** `bsim init` and `bsim index` refuse a workspace
  inside the pack, the DSH profiles tree, sessions, `bizsim`,
  workspace-documents, and the home root. `bsim init` creates only
  `<workspace>/runs/`; `pack-install` hashes the pack tree before/after
  install/setup/uninstall. The release gate also requires a tracked surface.
- **R2 one fact, one home.** `state.json` is the run authority; the session log
  is execution evidence; a present receipt is a portable declaration that must
  reconcile to the log by `seq`/`call_id` when the log is reachable, and is the
  evidence (`receipt-only`) only when it is not; `TRACE.md` is derived.
  `RUN_RECORD.md` is the write-once identity and the record gate reconciles its
  copy in `state.json`. The behavior digest is **pack-level**: it pins the
  installed pack's files, not the profile or a user skill root (D78). The Lead
  session is created on the project workspace and bound to the run as its
  effective working directory; the run is never a DSH workspace.
- **R3 model-visible ⇒ reconstructable.** We add no session event types.
- **R6 paths explicit.** A workspace resolves from `--workspace`,
  `BSIM_WORKSPACE`, the selected setup record's `workspace.path`, then the
  nearest ancestor whose `runs/` qualifies; the removed `BSIM_CASES`, `--data`,
  and `casesRoot` fail with a migration message and old runs enter only through
  `bsim adopt`. `bin/bsim` resolves `BSIM_PACK`/PATH/repo and skips every
  run-local wrapper. No absolute machine path in the gate/evidence text `bsim`
  writes: `logs/checks.md` rows and `TRACE.md` pass through `portableCaseText`
  and name `.`, `$DSH_HOME`, and `~`, while the operator's stdout keeps the real
  path. User-authored `journal.md` and `human/FEEDBACK.md` text is kept verbatim
  (a path there is the user's). Session lookup is contained under
  `$DSH_HOME/sessions`, and an unknown generation fails loud.
- **R9 lifecycle is explicit.** `bsim export` is a verifiable tar+manifest; `bsim import` creates a new directory; `bsim archive` is a reversible move under `<workspace>/runs/.archive/`; `bsim purge` needs the archived run id, `--yes`, and an audit row. No automatic retention/prune; no session log in any of these.
- **R8 deployment is per profile.** `setup.json` is a schema-2 registry keyed by
  profile; it records the workspace path, not a case root. `bsim clean` removes
  only that record. The canonical fact table is
  [80-case-data](../design/80-case-data.md).
- **R7 experience is not packaged.** Skills/templates are version-bound; a
  user's method belongs in the run snapshot (`AGENTS.md` or the method copy) or
  in a profile-level skill row the deployer adds (D77). The pack never writes a
  user skill root, and the run never records one.

## 4. Deliberate exceptions (do not "fix" without a product decision)

These are documented product-shape choices, not accidental coupling:

1. **`bsim` CLI and `bin`.** It is a domain data/state CLI, not a second agent
   runtime; it never starts a server or copies DSH. FAQ 24's "no new executable
   entry" is a quality line we consciously trade for standalone operability.
2. **Run-local `bin/bsim`.** A generated resolver, not a code copy; a moved
   run needs `BSIM_PACK`, PATH, or the repo fallback.
3. **Copied run manual/reference.** Read-only snapshots of the run contract for
   old/portable runs; `agent_pack` + manual-drift warning prevent them from
   being treated as current authority.
4. **`setup.json`.** A per-profile deployment registry under
   `$DSH_HOME/bizsim/`, not runtime host state and not a workspace or data root;
   it records which project is the workspace. `bsim` is outside the Host service
   tree, so it cannot use `ctx.storageDomain`. `bsim doctor --data` names every
   path and `bsim clean` removes only this record.
5. **Source-mode tarball.** All runtime files are runnable `.js`/`.mjs`; there is
   no `lib/` build, and the manifest stays publish-ready (no `private`, `author`,
   `keywords`, npm-style `bin`, floor-only `engines.dsh`). Publishing is the
   human step described in [65-release](65-release.md); the market index is
   generated from the same manifest by `checks/release/market-index.mjs`.
6. **Four DSH format adapters.** `bsim` runs outside the Host process, so the
   in-process services that would make these facts DSH-native are unreachable:

   | private copy | module | DSH service it stands in for | why unreachable |
   |---|---|---|---|
   | session log layout, generations, zstd framing | `src/lib/session-log.mjs` | `ctx.sessionPersistence` / `ctx.sessionQuery` | `dsh` CLI has no session read |
   | profile `cordis.patch.yml` block rows | `scripts/bsim/profile-patch.mjs` | settings / `Config.volatile()` | `dsh` CLI has no config write |
   | home/profile resolution | `scripts/bsim/env.mjs` | `resolveDshHome()` / `resolveAgentsHome()` | zero-runtime-dependency pack (standalone) |
   | run receipt write | `src/host/receipts.mjs` | `ctx.fs.writeText` | no atomic append; the run is the bound working directory, not the session's header workspace |

   One boundary, four call sites. An unknown session generation fails loud (D72);
   the profile patch refuses an unsupported shape instead of appending a second
   row. The receipt write is the one host-side run write: `ctx.fs` offers
   atomic whole-file `writeText` with version guards, not an append, so a
   read+replace would risk `FS_STALE_VERSION` and lose a best-effort row; the
   run is the session's bound effective working directory, not its `header.cwd`
   workspace. A DSH upgrade that
   changes any of these is a **pack compatibility event**,
   not silent drift. The gap is tracked in
   [`2026-10-28-data-plane-doc-debts`](../../_backlog/_archive/issues/2026-10-28-data-plane-doc-debts.md)
   until DSH offers an out-of-process read/write surface.

7. **User and project skill roots stay closed.** Every preset sets
   `includeDefaultRoots: false` and points `bundledSkillDir` at the pack, so a
   run's procedure is version-bound (D77). A user's own method has exactly two
   extension points: the run's `AGENTS.md` / method snapshot (a per-run
   snapshot, not a library), or a profile-level
   `@deepseek-ai/dsh-skill-filesystem` row with `includeDefaultRoots: true` or
   `customSkillDirs`, added by the deployer. The second is a deployment
   override: it changes behavior without changing the pack digest, and the run
   records neither. Revisit this only when T-021 fires.

8. **Two experimental DSH plugins are a release dependency.** `agent-team` and
   `tool-agent-team` live under `packages/experimental/`, which 24/26 say to
   reference rather than depend on. They are a product decision (D4): a full
   run's collaboration channel, inserted by the bundle patch and declared as
   peers. Mitigations: `engines.dsh` gates the whole host range; `bsim setup`
   preflights the one-of-two conflict; the pack imports neither at runtime (they
   are rows, not code imports); a DSH release that removes or renames them is a
   **pack compatibility event**. Revisit if they leave `experimental/`, or if a
   team-less profile must be supported.

## 5. Tests that keep this honest

| Claim | Evidence |
|---|---|
| Bundle metadata/patch/icon/locale | `checks/gates/pack.mjs` + `tests/checks/framework.test.mjs` |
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
| setup tarball path | `tests/cli/setup.test.mjs` + install gate |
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

- [ ] `pnpm verify` (13 gates) and `pnpm test` green; `pnpm release:preflight --previous-ref <ref>` green on macOS/Linux.
- [ ] `pnpm run release:smoke` green; `pnpm run release:upgrade-smoke -- --ref <previous-release-ref>` green; `pnpm export-dist` regenerates `_dist/` and only its manual is tracked.
- [ ] `pnpm pack --dry-run` contains icon/locale/preset patches/client/HITL.
- [ ] `bsim doctor --profile <p> --workspace <dir>` clean; one-of-two resolved.
- [ ] `setup --from-tarball` tested when changing install.
- [ ] README Data/Compatibility still matches the code.
- [ ] No run data, secrets, or absolute machine paths in the tarball.

## See also

- Authoring: [62-plugin-authoring](62-plugin-authoring.md)
- Release: [65-release](65-release.md)
- Standalone: [66-standalone](66-standalone.md)
- Pack README: [packages/bizsim-pack/README](../../packages/bizsim-pack/README.md)
