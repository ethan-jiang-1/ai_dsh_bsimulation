# BizSim on DSH

BizSim turns a business plan into a governed what-if simulation, an independent
expert panel, and a decision brief. It runs inside DSH and writes its artifacts
into your project; you keep the business decision.

![BizSim start screen (2026-11-05 historical probe): cockpit, cases, and run-process entries](docs/assets/readme-first-screen.png)

## What you get

- **A governed run**, not a chat answer: BP → Basis → scenarios → panel → FINAL.
- **An independent panel**: Lead, analyst, critic, panelists, and validators.
- **A decision brief** with provenance, dissent, and the open unknowns.
- **Your project stays yours**: everything lands in `<project>/runs/case-<slug>/`.

![Decision brief (2026-11-03 probe, real DSH page): verdict, crux, dissent, unknowns, and options](docs/assets/readme-decision-brief.png)

## Install in five minutes

> **In this checkout:** run `source tools/dev/env.sh` first; the commands below are the
> recipient path. See [dev-environment](docs/engineering/dev-environment.md).

Needs: DSH `>=0.3.0-rc.4 <0.4.0-0`, Node `^24.22.3 || >=26.13.1`, and pnpm. A model
credential is for a simulation, not install (configure it in DSH Settings or the
environment); this is a DSH plugin, not a separate app or runtime.

A **BP** is your business plan; **H0/H1/H2** are the goal, route, and adoption checkpoints; a **governed run** has stages and evidence.

Create the dedicated DSH profile once; if `bizsim` exists, skip step 1:
`--from-default-profile` is a destructive rebuild that discards the profile's patch.

```sh
dsh --profile bizsim --from-default-profile web --dump-config   # 1) once; skip if it exists; rebuilds the patch
dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-0.7.3.tgz   # 2) local tarball
dsh --profile bizsim --port 3132   # 3) start; keep the explicit --port (dsh default: 3080)
```

The tarball is the file you received, or `_dist/` after `pnpm export-dist` from the handoff commit (gitignored). A re-cut of a tagged version is refused and preserves the existing tarball; `0.7.3` is the current cut for DSH `0.3.0-rc.4`; `0.7.2` was the previous release, and `0.6.5` was for DSH `0.2.2-rc.5`; a later re-cut needs a new version.
The manual pins its name and SHA-256; the **Plugins** page (before BizSim hides it on restart) takes the same path.
In a source checkout, `pnpm handoff` prints the four values a receiver must match
(commit, tarball, SHA-256, host range) and fails when the pack moved past the cut.
After a CLI install, restart the profile (stop/start); membership is read at startup. If `3132` is busy, pass another free port.

`dsh plugin add` may warn about peer dependencies; DSH supplies them in-box. A new DSH home inherits missing credential references from `~/.dsh` (or `$BSIM_CREDENTIALS_HOME`) once into `$DSH_HOME/.credentials.yaml` (`0600`); `BSIM_INHERIT_CREDENTIALS=0` turns it off, a launch env key prevents initial copy into an empty store, and once stored in `.credentials.yaml` the file entry outranks `process.env` until cleared in Settings. Start a **new session** in your project workspace and paste the BP; the Lead creates the run.

Installed signs: Start page/right sidebar has
**BizSim** cockpit tab (`Brief`/`简报`, `Process`/`过程`, and `Run settings`/`推演设置` segments), left sidebar has **Cases** (`案件`), and a session has the **Decision** (`决策`) view; a
run's session shows the **BizSim Lead** preset; no `did not activate` on startup stderr. (BizSim hides the **Plugins** sidebar item by default via `ui-plugin-manager: disabled: true` in `cordis.patch.yml`; set `disabled: false` in `<profile>/cordis.patch.yml` to restore it.) Check:

```sh
dsh --profile bizsim --dump-config
```

The dump shows the rows but does not prove they activate; the real start does.

The pack is not on npm yet; the local tarball is the only current install path (the manual's registry form is "after publication").

## First simulation

1. Start a **new session** in your project workspace (not its `runs/` directory).
2. Paste the BP and question; choose quick review, stress test, or decision review.
3. Answer H0 (question and goal), then wait for the Basis and scenarios.
4. Review the panel and evidence, then answer H1 (route) and H2 (adopt/revise/reject).
5. Read `deliverables/FINAL.md`, confirm, then `present` and `publish`.

From the CLI, the same run can be created in the project:

```sh
export DSH_HOME="${DSH_HOME:-$HOME/.dsh}"
node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" init --workspace ~/projects/acme --bp ./acme-bp.md --type decision_review --question "East-China DC: build now or phase it?"
node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" list --workspace ~/projects/acme
```

`init` only creates the run bundle; the phase skills drive it, and the run-local
`bsim status` shows the next step. `--bp` is read from your current directory.
The optional setup step records the default project and never installs the
pack; the manual shows the exact command.

## Where the output lands

```text
<project>/runs/case-<slug>/
  state.json             machine state, written only by bsim
  RUN_RECORD.md          write-once identity
  input/                 the BP and its provenance
  basis/                 B-* assumptions and sources
  scenarios/             the driver tree and scenarios
  panel/                 rubric, verdicts, dissent
  deliverables/FINAL.md  the decision brief
```

All paths are relative to the case folder. BizSim creates only `runs/`;
`bsim uninstall` removes the deployment record and `dsh plugin remove` removes
the package; neither removes your run.

## Common problems

`bsim` below means the data CLI at the path above; it is not on PATH.

| Symptom | Fix |
|---|---|
| `bsim: command not found` | The data CLI is not on PATH; use the `node .../scripts/bsim/cli.mjs` path above. |
| No BizSim Lead on the page | Start a new session in the project workspace; the Lead chip appears when the run's session starts. Check the `preset-lead` row, restart the profile, and hard-refresh. Presets mount only in the Web surface. |
| The first page is not my project | The project picker defaults to a DSH workspace under Documents; open the **Cases** page and use **Choose project folder** to pick your project. |
| `no workspace resolved` | Name it to an entrance that takes it: `bsim start --workspace <dir>`, `BSIM_WORKSPACE=<dir>`, or `bsim setup --workspace <dir>`. `bsim status` is run-local and takes no flags. |
| `workspace ... is inside the DSH home` | Choose a project outside `$DSH_HOME`. |

The full troubleshooting table, upgrade, uninstall, security, and limits are in
the [Chinese install manual](_dist/安装手册.md), which ships beside the tarball.
If it does not cover the problem, open an issue in this repository.

## Working on this repo

[AGENTS.md](AGENTS.md) is the agent entry; [dev-loop](docs/engineering/dev-loop.md)
is the human dev loop; [docs/README](docs/README.md) is the architecture backbone. The repo
rules and commands are in those three, not here. On a fresh clone, `pnpm bootstrap` inits the pinned submodule, installs the vendored tree before the root workspace, builds, and ends with `verify:fast` (use `--check` to preview; `lib/` is gitignored). Then `pnpm verify` automatically uses an installed `dsh` for the install gate (or set `DSH_BIN=/path/to/dsh`; see [dev-env](docs/engineering/dev-environment.md)). If `pnpm bootstrap` stops, the only order-sensitive part is the vendored install before the root one — `CI=true pnpm --dir vendor/dsh install --frozen-lockfile --pm-on-fail=ignore` (BUG-715), then `pnpm install`; [dev-environment](docs/engineering/dev-environment.md) owns the rest, and [repo-hygiene](docs/engineering/repo-hygiene.md#local-only-material) lists the local-only directories a clone does not carry.

## Status

<!-- release-status:start -->
`0.7.3` is the tagged release; `0.7.2` was the previous release.
<!-- release-status:end -->

The pack installs from the local tarball through **Plugins** or `dsh plugin`; npm publication is pending. `_dist/` is built from the last re-cut commit named in `checks/release/artifact-manifest.json`; `pnpm export-dist -- --check` reproduces the bytes in a temp directory and compares them with the tag record without writing `_dist/`. `pnpm handoff` prints the four-tuple plus the page-evidence record it requires. The surface is Web-only.
The real page probe writes `runtime/reports/e2e/page-evidence.json` (schema version, pinned host baseline, the observed host version, the source commit and clean pack-tree state, per-check booleans); `pnpm release:page-evidence` validates it and `pnpm handoff` refuses a missing, stale, wrong-commit, or dirty-source record. The 2026-12-19 real-page evidence was collected against the pinned 0.3.0-rc.4 host; the earlier 2026-12-16 evidence recorded the rc.2 host and the 2026-12-15 evidence also records the keyless gates, the client-half boot assertion, and the installed-profile `/bizsim/workspace` route probe. The live model turn remains a controlled observation, not a guarantee, and no human end-to-end walkthrough has been collected (release gate, not R&D). Evidence: [evaluation](docs/engineering/evaluation.md), [release](docs/distribution/release.md). This section is the only current-status copy; evaluation owns the evidence classes and `release.md` owns the release mechanics. The artifact describes its cut commit, not the release tag; a later re-cut needs a new version.

## Non-goals

No forecast, no automatic decision, no Monte Carlo, no audit/legal/tax opinion; no Desktop app, no second launcher, no second installer, no second updater.
