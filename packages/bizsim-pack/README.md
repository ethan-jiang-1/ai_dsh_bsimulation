# dsh-bizsim-pack

> Read when: you install the pack, author a preset, or need its limits.

**What it is.** A DSH plugin bundle for governed business-plan simulation: a BP
goes in; a Basis, scenarios, a calculator pass, an expert panel, a decision
brief, and a `present` receipt come out. It does not price, fund, hire, or
decide for you, and it is Web-only — the Desktop `desktop` profile belongs to
the Electron application.

## Plugin card

| Question | Answer |
|---|---|
| Is this a plugin or a dependency? | A **bundle**: `package.json` declares `dsh.bundle.patch`, so it contributes one configuration layer. Installing it inserts the `bizsim-hitl-answerer` host row plus the `preset-lead`/`analyst`/`critic`/`panelist`/`validator` rows. Full-run roles are fixed subagent tools inside the Lead preset; the pack inserts no Agent Teams rows. |
| Which profile? | Its own **`bizsim`** profile (the manual's dedicated flow), or any Web profile you already run. The bundle supplies overridable base defaults (`agent-preset-registry` `default: lead`, `locale` `preference: zh`, `ui-chat` `transcriptView: compact` + `performanceUsage: compact`, `ui-settings` `enabled: false` while keeping `ui-open-in-app`) and hides 26 non-business UI/developer/host chrome rows (`ui-agent-preset`, `ui-agent-team`, `ui-brand-official`, `skill-office`, `ui-permission`, `ui-goal`, `ui-skill`, `ui-sidebar-files`, developer Settings panels, etc.) so a profile patch or user Settings always wins; it never writes user profile files or sets a workspace row. |
| Prerequisites | DSH `>=0.3.0-rc.4 <0.4.0-0` (declared as `engines.dsh`), Node `^24.22.3 || >=26.13.1`, pnpm available to DSH. |
| How do I know it works? | `dsh --profile <p> --dump-config` contains the rows above; `bsim doctor --profile <p> --workspace <project> --no-port` exits 0; the Start page and right sidebar have **BizSim** cockpit tab (`Brief` / `Process` / `Run settings` segments), the left sidebar has **Cases**, a session has the **Decision** view, and a run's session shows the BizSim Lead preset. |
| Where does configuration live? | Defaults that ship with the bundle live in `cordis.patch.yml`; user changes live in the profile's `cordis.patch.yml`; `bsim setup` may create the bare web profile when it is missing, but it never installs the pack or writes a profile row. There is no second settings store. |
| Upgrade and rollback? | Reinstall the newer artifact and restart the profile. DSH has no command-level rollback: rollback is reinstalling the older version; record the current version first. |
| Uninstall removes what? | `bsim uninstall` deletes the deployment record; `--legacy-rows` also removes the four rows 0.3.x wrote. `dsh plugin remove` removes the package and its layer. Runs, sessions, and your project files are never removed. |

The only publish unit. It contains:

- `cordis.patch.yml` — bundle rows: the BizSim HITL answerer, the Lead default
  preset base (`default: lead`, `ui-agent-preset` hidden; profile/Settings wins),
  the Chinese locale base (`preference: zh`; a profile/user setting wins), the
  compact work-details and usage base (`ui-chat` `transcriptView: compact`,
  `performanceUsage: compact`), developer code-view off (`ui-settings`
  `enabled: false`, `ui-permission` hidden while keeping `ui-open-in-app`), and
  26 declaratively hidden non-business UI/developer/host chrome rows (Settings/profile
  always wins). It inserts no `tool-present`;
- `presets/<role>/preset.patch.yml` + `skills/` — Lean roster: `lead`,
  `analyst`, `critic`, `panelist`, `validator`;
- `scaffold/` — run manual, reference, and run templates (pack assets, not a workspace);
- `scripts/bsim/` — the product CLI (`setup/doctor/init/status/list/index/digest/calc/check/advance/decide/block/session/feedback/trace/publish/brief/pack/rerun/research/export/import/archive/restore/purge/accept-pack/migrate-case/adopt/start/clean/uninstall`; `bsim --help` is the canonical list);
- `lib/` — prebuilt host half, data CLI bundle, and cockpit client;
- `LICENSE` — MIT.

## Install (DSH-native, three commands)

The pack is a normal DSH bundle: one profile, `dsh plugin add`, `dsh --profile`.
Nothing else is required to open the product.

```sh
# 1) profile from the shipped web template (creates, does not boot)
dsh --profile bizsim --from-default-profile web --dump-config

# 2) install (registry once published; a local tarball works today)
dsh plugin --profile bizsim add dsh-bizsim-pack@<version>                 # registry
dsh plugin --profile bizsim add /path/to/dsh-bizsim-pack-<version>.tgz    # local

# 3) restart, verify the row, then start
dsh --profile bizsim --dump-config
dsh --profile bizsim --port 3132
```

The generated install manual carries the current version and the same three
steps; it is tracked in the repository's
[handoff directory](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/tree/master/_dist),
where a release publishes it beside the tarball.
Working from a checkout has its own form; see the Development section below.

Open the printed `http://127.0.0.1:3132/?token=…`; the first screen asks for your
project folder. That is the whole install. Restart the profile after step 2 —
bundle membership changes apply at startup.

### From the plugin market (Discover)

Once a `market-index.json` exists for a published release, a market is an
**index source** you add once:

1. Sidebar **Plugins** → enable **custom plugin market** (experimental bundle),
   then reopen the page: a **Discover** tab appears.
2. **Discover** → **Add index source** → paste this repository's
   `market-index.json` raw URL (jsDelivr or `raw.githubusercontent.com`).
3. Search `BizSim` → install; the index pins the version and the registry.

The index is generated from this manifest when a release publishes it; it
lists only versions that exist in the registry, so it appears with the release
that publishes them. Until then the repository has no index file and the manual
says so.

### Optional: record the workspace once

`bsim setup` is **not required to start**. It writes one per-profile record
(`$DSH_HOME/bizsim/setup.json`) so later `bsim` commands and a fresh page resolve
the same project without asking. It may create the bare web profile when it is
missing, but it never installs the pack or writes a profile row; it refuses the
record when the pack is not a profile layer:

```sh
node "$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" setup --profile bizsim --workspace ~/projects/acme
```

There is no package `bin`: invoke the data CLI by that path, or through the
run-local `./bin/bsim` resolver.

Upgrade/uninstall: reinstall the newer artifact and restart; remove with
`dsh plugin --profile bizsim remove dsh-bizsim-pack`. `bsim uninstall` deletes
only the deployment record; a 0.3.x profile is cleaned once with
`bsim uninstall --legacy-rows`. Deleting the pack never deletes a run. See
[standalone](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/distribution/standalone.md) for the standalone home and
the data boundaries.

## Agent Teams and profile limits

**The official Agent Teams profile is still refused.** The pack no longer
inserts `agent-team`/`tool-agent-team`; full-run roles are fixed `tool-subagent`
tools. Do not also install
`@deepseek-ai/dsh-experimental-agent-team-profile`: that layer disables
`tool-subagent*`, which the fixed role tools need. `bsim setup` preflights the
conflict and `bsim doctor --profile <p>` names it.


The bundle is a polite profile guest: it supplies overridable composition
defaults (`agent-preset-registry` `default: lead`, `locale` `preference: zh`,
`ui-chat` `transcriptView: compact`) without touching host subagent rows,
writing user profile files, or overriding explicit user Settings/profile
patches. `bsim setup` may create the bare web profile when it is missing, then
requires the pack to be a profile layer; it never installs the pack or writes
a preset/locale row.


Presets mount only in the **Web** surface; a headless run bypasses preset composition.

## Development

Only inside a checkout of this repository. An installed user runs the `dsh` form
above; these commands use the pinned host and an isolated DSH home.

```sh
source tools/dev/env.sh          # pinned host + isolated DSH_HOME

pnpm dsh --profile bizsim --from-default-profile web --dump-config   # 1) profile
pnpm dsh plugin --profile bizsim add link:./packages/bizsim-pack       # 2) dev link
pnpm dsh plugin --profile bizsim add file:./packages/bizsim-pack       #    real copy
pnpm dsh --profile bizsim --dump-config                              # 3) verify
pnpm dsh --profile bizsim --port 3132                                #    start
```

The handoff directory holds the generated install manual and, after
`pnpm export-dist`, the current tarball (gitignored) beside the tracked
`artifact-manifest.json`; a clone can verify the manual digest without it:
[handoff directory](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/tree/master/_dist).
The release artifact is the tarball; the distribution is the pack plus the
profile, runtime, surface and lifecycle around it
([distribution/contract](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/distribution/contract.md)).

```sh
pnpm --dir packages/bizsim-pack pack
DSH_HOME=<profile-home> dsh plugin --profile <p> add file:./dsh-bizsim-pack-<version>.tgz
bsim doctor --profile <p>
```

Replace `<version>` with the release version; the generated manual carries the
current one. Never write the global home by accident; see
[dev-environment](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/engineering/dev-environment.md).


## Verify

```sh
dsh --profile bizsim --dump-config   # expects bizsim-hitl-answerer and the preset rows; no team rows
bsim doctor --profile bizsim --workspace ~/projects/acme --no-port
```

`--dump-config` composes the patch stack; it does not prove a row activated.
A real launch is the proof: the startup stderr has no `did not activate` or
`skipping profile bundle`.

## Configure

Defaults live in the bundle patch. User changes live in the profile patch (the
DSH Settings UI writes the same file); the product writes no rows there. The
Lead preset is selected by the client when it creates a session
(`agentPreset: 'lead'`), and locale/Trajectory are user settings. The optional
deployment record (`$DSH_HOME/bizsim/setup.json`) records where the deployment
is, not what the UI should prefer.

## Troubleshooting

| Symptom | Fix |
|---|---|
| `bsim: command not found` | invoke `node <pack>/scripts/bsim/cli.mjs`, or the run-local `./bin/bsim` |
| page has no BizSim Lead | check `preset-lead` in `--dump-config`, restart the profile, hard-refresh |
| `pack is not a profile layer` from `bsim setup` | install through the Plugins page or `dsh plugin --profile bizsim add <spec>` first |

## Role roster

| Preset | Purpose |
|---|---|
| `lead` | entry/exit, H0/H1/H2, team assembly, synthesis, `present` |
| `analyst` | one domain lens (market/finance/ops) per task |
| `critic` | red team and evidence quality |
| `panelist` | one independent expert verdict |
| `validator` | independent PEV verdict |

`finance` is not a preset in v1; add it only when a calculator tool face is
required (see [presets](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/openspec/specs/agent/orchestration/spec.md) and [openspec/triggers.md](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/openspec/triggers.md) T-001).
Resident context stays bounded: each role patch carries only its core persona
boundary and skill catalog summaries (`lead` patch `<= 6,200 B`, total patches
`<= 16,500 B`, total catalog `<= 2,200 B`), while detailed phase procedures and
case manuals load on demand from `presets/<role>/skills/` and `scaffold/`.

## Upgrade and uninstall

```sh
DSH_HOME=<profile-home> dsh plugin --profile <p> add file:<new-tarball>   # upgrade; profile copy wins
bsim doctor --profile <p>
node "$DSH_HOME/profiles/<p>/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" uninstall --profile <p>
DSH_HOME=<profile-home> dsh plugin --profile <p> remove dsh-bizsim-pack
```

If the previously installed local `.tgz` (`file:...`) was deleted from disk and
`dsh plugin add` fails with `ENOENT` (or `bsim doctor` warns `pack-source`), run
`dsh plugin --profile <p> remove dsh-bizsim-pack` first (cases, sessions, and
profile patches stay intact), then `dsh plugin --profile <p> add file:<new-tarball>`.

`bsim uninstall` deletes the deployment record only; it does not edit a profile
patch and touches no case, run, or session file. A 0.3.x profile needs
`--legacy-rows` once to remove the four rows 0.3.x wrote; an edited row is named
and kept. Run it before the package removal so the CLI exists.

Removing the pack does not delete a case. A case records the pack identity;
`bsim status` names a same-schema drift, and a write command asks for
`bsim accept-pack <case>` (an explicit, logged acceptance) before continuing.
A case whose schema the pack does not support stays fail-closed.
`bsim migrate-case <old> <new>` copies a **supported** case forward under a new
identity; it does not transform an unsupported schema. Install the recorded
version if you do not want the new code to touch the case at all. To remove
the deployment record without touching a case:
`bsim clean --home <home> --yes`.

## Known Limitations and Deferred Work

Deferred work:

- Shipped artifact: prebuilt `lib/` bundles + declarations; npm publish is pending.
- Web-only: the `desktop` profile belongs to the Electron application, so both
  the install documentation and `bsim setup` refuse it.
- No automatic case retention/prune; `history/` and `logs/` remain user-controlled.
- Presets mount only in Web; headless bypasses role composition.
- The run template carries `FINAL.template.md`; FINAL may be written from
  `reviewed` onward after the H2 `candidate_disposition` row. `advance --to
  closed` writes `closed_unpublished`; only `publish` writes
  `accepted_working_view`.
- Gates are structural and fail-closed; they do not replace human H1/H2
  judgment. Face-by-face limits: [evaluation](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/engineering/evaluation.md).

What the test assets cannot prove:

- The host-seam suite registers scripted `bash` and `web_search` tools; it proves
  the pre-execute guard hook, not that the shipped `bsim` CLI works from an agent
  turn. That path needs a recorded tool-call scenario.
- The recorded replay proves today's assembly reaches the model and that the
  recorded stream still completes; it does not prove the current model would
  choose the same tools or wording.
- The clean-profile install gate proves the rows compose and the tree boots; it
  runs no model turn and observes no host-plugin durable state.
- The model-free DOM replay proves the pack's client renders; it does not prove
  DSH chrome, slots owned upstream, or layout under a real session.
- The lifecycle suite hand-mounts the slot tree; its host slot declarations live
  in this repository, so an upstream slot rename is caught only when that table
  is refreshed.
- Skill and preset edits are pinned by the assembled-surface snapshot, not by a
  model: a wording change that photographs the surface can still fail to reach a
  live turn's request until the recorded scenario is refreshed.

## Data

The canonical promise, authority, lifetime, deletion, and migration table is
[data-and-storage](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/architecture/data-and-storage.md). The runtime
inventory is `bsim doctor --data [--json]`.

- **Run data**: one self-contained run at `<workspace>/runs/case-<slug>/`. The
  workspace is the user's project; the product creates only `runs/` there and
  never edits the rest of the project. `bsim init`/`index` refuse the pack, the
  profiles tree, sessions, `bizsim`, workspace-documents, and the home itself.
  A workspace inside the home is allowed but `bsim doctor` warns that removing
  the home deletes the runs. The legacy `BSIM_CASES`/`--data`/`casesRoot` path
  was removed in 0.3.0; `bsim adopt` is a one-way copy tool for old cases.
- **Pack identity**: a case records `agent_pack {name, version, digest,
  behaviorDigest, assetsDigest}` in `state.json` and `RUN_RECORD.md`.
  `run_schema_version` is the hard compatibility gate; a same-schema digest
  difference names `bsim accept-pack <case>`, and `bsim migrate-case <old>
  <new>` copies a case forward without rewriting the old directory. The digest
  pins the installed pack, not the profile: a profile-level preset override
  changes behavior without changing it.
- **BP provenance**: `bsim init` writes `input/BP.source.json` (schema 1) beside
  the frozen `input/BP.md`: the BP basename, `bp_sha256`, and `captured_at`. It
  never records a machine path, and a case without it stays valid.
- **Analysis artifacts**: `frame/`, `basis/`, `scenarios/`, `assessment/`,
  `candidates/`, `panel/`, `pev/`, `research/`, `work/`, and `history/` are the
  case body; the owning gate and the writer for each are in the data card. `bsim`
  writes back only the derived edges (`calc`, `research`, `brief --write`, and
  the `history/` move on a rerun).
- **Host state**: `bsim setup` writes a per-profile registry at
  `$DSH_HOME/bizsim/setup.json` as deployment metadata. It creates the bare web
  profile when it is missing, but writes no profile row and leaves an existing
  profile patch byte-identical. `bsim clean --home <dir> [--profile <p>] --yes`
  removes only this record.
- **Agent write boundary**: the host tool guard refuses protected case writes
  through shell syntax and resolves output flags of read-only commands
  (`sort`, `tree`, `git`, `xxd`, `base64`, `uniq`, `less`, `more`, `sed`)
  uniformly across heads. Node/Python/Perl/Ruby/PHP/Deno script files and
  inline, heredoc, stdin, piped, preload, or auto-discovery invocations
  (`node -e`/`-p`, `python3 -c`, `perl -e`, `ruby -e`, `php -r`, `deno eval`,
  `node --test`, `python3 -m unittest`) are refused as a class because their
  targets can be built at runtime. Python `-m` module loading (direct or through
  common carriers) is also refused as code loading (a module, `pydoc`, or
  `PYTHONPATH`/sitecustomize can execute user code); only the governed `bsim`
  CLI (without disallowed flags) stays allowed. Use `bsim` or the direct file
  tools for governed reads and writes. Shell scripts keep the parser; awk
  script files use their read-only-aware write predicate.
- **Session**: `state.json#session_id` links the case to the DSH session. The
  raw log stays under `$DSH_HOME/sessions`; it is never copied into the case.
  A mounted host half writes a one-row `logs/present.jsonl` receipt; `publish`
  treats a readable log as the evidence and requires the receipt to reconcile to
  it, falling back to `receipt-only` only when no log is reachable. `TRACE.md`
  is derived and not authority.
- **Export / archive**: `bsim export` writes one USTAR tar with a schema-1
  manifest, pack identity, and file hashes; `bsim import` verifies it and
  creates a new directory with the same `run_id`. `bsim archive` moves a run
  under `<workspace>/runs/.archive`; `restore` returns it; `purge --id <run_id> --yes`
  removes only an archived case and writes an audit row. No automatic retention;
  no session log in any of these.
- **Case scaffolding**: `bin/bsim` is a generated launcher that resolves an
  installed pack; it is not a copy of the CLI. `AGENTS.md` and `reference/` are
  read-only snapshots of the run manual/templates; drift is warned, not used as
  authority.
- **Cache**: none.
- **Secrets**: the pack ships none. A fresh DSH home inherits missing credential
  references from `~/.dsh/.credentials.yaml` (or `$BSIM_CREDENTIALS_HOME`) once at
  boot into `$DSH_HOME/.credentials.yaml` (`0600` owner-only; checked by `bsim doctor`),
  never overwriting a reference already resolved by the store, launch environment,
  or `.env`; once written into `.credentials.yaml`, DSH `credentials-local` resolves
  that `file` entry ahead of `process.env` until cleared in Settings. Sign-in
  records are not copied and no value is logged; `BSIM_INHERIT_CREDENTIALS=0`
  switches inheritance off, and `bsim clean`/`uninstall` never delete credentials. Web
  fetches are denied by the host half when a run has a `restricted` or `secret`
  source.
- **Configuration**: the `bizsim-hitl-answerer` host row declares a
  standard-schema `Config` and validates three optional blocks plus
  `headlessAnswerFile`: `hostLog`
  (`logDir`, `home`, `enabled`, `maxBytes`), `credentials` (`enabled`, `inherit`,
  `home`, `sourceHome`), and `defaultWorkspace` (`enabled`, `home`, `env`,
  `documentsDir`, `directoryName`). `headlessAnswerFile` is an optional absolute
  host path to a schema-1 operator answer batch for H0-only headless runs; it must
  stay outside the case workspace. Set them under the row's `config` in a
  profile patch. Unknown keys and wrong leaf types fail the row at load and name
  the key; every other row value is static, and behavior constants (for example
  the receipt walk-up depth of 8) live in code.

Upgrade/uninstall replaces the installed pack but leaves the case, its agent
identity, and its artifacts. A case without `agent_pack` is reported as
unpinned, not migrated. Removing the pack does not delete a case or the setup
record; `bsim clean` removes the record and nothing else.

## Compatibility

- **DSH**: `engines.dsh: ">=0.3.0-rc.4 <0.4.0-0"` (a tested range); keyless
  install/doctor has been exercised against the pinned `dsh-v0.3.0-rc.4` source.
  The FAQ baseline is `dsh-v0.3.0-rc.4`; a real page/model turn is separate
  evidence and is not claimed by this pack.
- **Node**: `^24.22.3 || >=26.13.1`.
- **Artifact**: tarball from `pnpm pack`. The pack ships prebuilt ESM bundles and declarations (`lib/index.js`, `lib/bsim-cli.js`, `lib/client.js`, `lib/types/`) plus static presets/scaffold/locale assets (not published to npm yet; the Plugins page accepts a local tarball/absolute path, and the package name becomes usable after publication).
- **Surface**: presets mount in Web; headless bypasses preset composition.
  Full-run roles are fixed subagent tools; the pack has no Agent Teams
  dependency. The official Agent Teams profile is still refused because it
  disables `tool-subagent*` (see [pack-conformance §4](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/distribution/pack-conformance.md));
  `bsim doctor --profile <p>` names the conflict.
- **Dependencies**: the DSH packages the pack mounts or consumes are declared as
  peers. The host and data CLI bundles import only Node built-ins; the Web client
  uses DSH's module table, with its composition edges declared in
  `dsh.client.inject`.

## Feedback and trace

```sh
bsim session <run> --id session-…   # link the run to the DSH session log
bsim feedback <run> --text "…"      # append a curated feedback row
bsim trace <run> [--write] [--json] [--events] [--orphans] # summary, symptoms, timeline, unlinked sessions
bsim check <run> --gate trace       # session link + feedback file present
```

What each artifact is, and which one is authority:
[traces-and-feedback](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/architecture/traces-and-feedback.md). The raw
trace is the DSH session log; it is local execution evidence and is never copied
into the run bundle.

## See also

- Acceptance faces: [evaluation](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/engineering/evaluation.md)
- The run manual: [scaffold/AGENTS](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/packages/bizsim-pack/scaffold/AGENTS.md)
- Standalone: [standalone](https://github.com/ethan-jiang-1/ai_dsh_bsimulation/blob/master/docs/distribution/standalone.md)

The pack ships compiled runtime artifacts under `lib/` (`exports["."]` points
at `./lib/index.js` with TypeScript declarations at `./lib/types/src/index.d.ts`,
and `exports["./client"]` points at `./lib/client.js`). DSH loads it directly;
the release artifact is the tarball.
