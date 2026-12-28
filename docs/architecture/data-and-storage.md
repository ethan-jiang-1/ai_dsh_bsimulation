# Data card: one row per persistent fact

> Read when: you add a persisted field, move where a fact lives, or answer
> "what does uninstall leave?". This is the single data card. A layer name is not
> a data category: one row is one fact, and its owner, authority, source, scope,
> readers, writers, rebuildability and retention are separate attributes.

The runtime expression of this card is `bsim doctor --data`; the behavior
contracts are `run-protocol` and `deployment`. When a row here and a spec
disagree, the spec wins and this page is a bug.

## Deployment facts

`<p>` is the profile name; `<run>` means `<workspace>/runs/case-<slug>/`.

| Fact | Owner | Authority | Source | Mechanism/path | Scope/key | Readers | Writers | Rebuildability | Retention/deletion |
|---|---|---|---|---|---|---|---|---|---|
| DSH home | user | the directory | user installs DSH | `$DSH_HOME` | device | DSH, user | user, DSH | no; recreate and reinstall | user |
| credentials store | user + DSH (`credentials-local`) | the `0600` YAML file | DSH Settings UI or one-way boot inheritance (`ctx.credentials.set`) | `$DSH_HOME/.credentials.yaml` | home | DSH (`credentials-local`), `bsim doctor` (mode/stat only) | DSH Settings UI, `src/host/credentials.ts` via `ctx.credentials.set` | re-enter in Settings or re-inherit into a fresh home | user; `bsim clean` and `bsim uninstall` never delete it |
| profile | user | profile `package.json` + `dsh.profile.bundles` | `dsh --from-default-profile web`, `dsh plugin add` | `$DSH_HOME/profiles/<p>/` | profile name | DSH, user, `bsim doctor` | DSH, user | yes; template + reinstall | user; `--from-default-profile` resets it |
| profile patch | user | the file | the user (Settings UI or editor); the distributor writes nothing here | `$DSH_HOME/profiles/<p>/cordis.patch.yml` | profile | DSH, user | user, Settings UI | no; it is a user edit | user |
| deployment record | distributor CLI | the file | `bsim setup --profile <p> --workspace <dir>` | `$DSH_HOME/bizsim/setup.json` | profile | `bsim`, `doctor` | `bsim setup`, `bsim clean` | yes; rerun setup | `bsim clean --home <dir> --profile <p> --yes` |
| workspace | user | the project directory | user creates the project; `bsim setup` records it | `<workspace>/` | path | user, model tools, `bsim` | user, permitted model tools | no | user |
| run set | user content; `bsim` maintains the index | the directory | `bsim init` / the new-case route | `<workspace>/runs/` | workspace | user, agent, `bsim` | `bsim`, user | no; the index is derived | user deletes runs; `bsim archive` moves one |
| run-set marker | derived | none | `bsim init` | `<workspace>/runs/.bizsim.json` | run set | `bsim` | `bsim` | delete it; a run child still qualifies | user |
| run-set index | derived | none | `bsim index` | `<workspace>/runs/INDEX.md` | run set | user, agent | `bsim` | `bsim index --workspace <dir>` | delete it |
| run archive | admin, reversible | the archive dir | `bsim archive` | `<workspace>/runs/.archive/<name>__<utc>/` + sidecar | run set | user, `bsim` | `bsim` | restore is a move, not a copy | `bsim restore` / `bsim purge` |
| first-use workspace | DSH / BizSim host bootstrap | DSH workspace registry | Fresh-home `ctx.workspaceRegistry` bootstrap or `POST /bizsim/workspace/default` (leaf name configurable per profile via `bizsim-hitl-answerer` `config.defaultWorkspace.directoryName`, default `default-bsim-workspace`; disable with `BSIM_AUTO_DEFAULT_WORKSPACE=0`) | `<Documents>/deepseek-harness/<directoryName>` (default `default-bsim-workspace`, isolated from DSH's generic `default-workspace`) | home | DSH, client, `bsim` | DSH, user, `bsim` | no; pick again or recreate via `POST /bizsim/workspace/default` | `workspace.delete` removes the registration only |
| installed pack | distributor | the package files | `dsh plugin add` / the Plugins page | `$DSH_HOME/profiles/<p>/node_modules/dsh-bizsim-pack` | profile | DSH, `bsim`, user | package manager | yes; reinstall | `dsh plugin remove`; data stays |
| session log | DSH | the log | every model turn | `$DSH_HOME/sessions/...` | session id | DSH, user, `bsim` (read-only) | DSH | no; execution evidence | DSH has no delete API; never copy it into a run |
| read-only viewer mark | distributor host half | the mark file (authoritative for `R-020` read-only sessions) | `POST /bizsim/session/enter` with `mode: 'view'` (`src/host/workspace.ts`) | `$DSH_HOME/logs/view-sessions/<session-id>.json` | session id | host half (`activeLeadCaseDirOf`, `installSessionLink`), typed-tool registry visibility/guard | host half (mark on view, clear on bind/reset/retire) | no; a lost mark makes a restored viewer writable again (BUG-735) | do not delete while sessions may resume; `bsim clean`/`uninstall` leave `$DSH_HOME/logs/` untouched |
| host diagnostic log | distributor host half | non-authoritative operational telemetry | Cordis `ctx.logger` + `ctx.logger.exporter()` (`src/host/trace-log.ts`) | `$DSH_HOME/logs/bizsim-host.jsonl` (+ single `.1.jsonl` rotation backup) | home | user, probes (read-only) | host half (`0600`, fail-soft, redacted) | delete freely; recreates on next `bizsim:*` or host `warn`/`error` record | user; `bsim clean` and `bsim uninstall` leave `$DSH_HOME/logs/` untouched |
| data CLI | distributor | the pack script | ships with the bundle | `node $DSH_HOME/profiles/<p>/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs` | pack | user, agent | none (it reads the run set) | replaced with the pack | with the pack |

## Run facts

| Fact | Owner | Authority | Source | Mechanism/path | Scope/key | Readers | Writers | Rebuildability | Retention/deletion |
|---|---|---|---|---|---|---|---|---|---|
| phase, status, language, iteration, digests | `bsim` | `state.json` | `bsim` commands and the new-case route | `<run>/state.json` | run dir / `run_id` | user, agent (read) | `bsim` only | no; it is the authority | delete the run directory |
| identity (write-once) | `bsim` | `RUN_RECORD.md` | `bsim init` | `<run>/RUN_RECORD.md` | run dir | user, gate | `bsim` | no | with the run |
| human decisions and feedback | human + `bsim` append | the append-only files | H0/H1/H2 answers | `<run>/decisions/`, `<run>/human/` | run dir | user, agent | human, `bsim` | no; append-only | with the run |
| gate audit and journal | `bsim` / agents | the files | `bsim check`, agent notes | `<run>/logs/`, `<run>/journal.md` | run dir | user, agent | `bsim`, agents | no; user-controlled | with the run |
| input BP | user (frozen copy) | the copied BP | submit / `bsim init` | `<run>/input/BP.md` + `BP.source.json` | `bp_sha256` | user, agent | `bsim` | no; source edits do not follow | with the run |
| run scaffolding | pack assets, copied by `bsim init` | the pack version | `bsim init` | `<run>/RUN.md`, `README.md`, `AGENTS.md`, `NODES.md`, `method-library.md`, `question-patterns.md`, `reference/` | run dir | user, agent | nobody after init | yes; recopy from the pack | with the run |
| phase artifacts | agents; `bsim` writes named edges | the owning gate | agent turn / `bsim calc`, `research`, `brief --write`, `rerun` | `frame/`, `basis/`, `scenarios/`, `assessment/`, `candidates/`, `pev/`, `panel/`, `research/`, `work/`, `history/` | run dir | user, agent, gates | agents, `bsim` | no; a material change is a rerun | with the run |
| deliverables | user | `FINAL.md` | the Lead, after H2 | `<run>/deliverables/FINAL.md` | run dir | user | agent | no | with the run |
| present receipt | host half (portable declaration) | none; the session log is authority when reachable | a `present` event | `<run>/logs/present.jsonl` | session id + run-relative path | user, `publish` | host half | reconcile by `seq`/`call_id`; delete it to fall back to the log | with the run |
| compass and trace | derived | none | `bsim` | `<run>/CURRENT.md`, `<run>/TRACE.md` | run dir | user, agent | `bsim` | `bsim status` / `bsim trace` | delete with the run |
| session pointer | `bsim` | `state.json#session_id` | `POST /bizsim/session/enter` | `<run>/state.json` | session id | `publish`, `trace` | host half via the CLI library | no; re-link by opening the run | with the run |
| export package | user | the tar + manifest | `bsim export` | `--out <file>.tgz` | run | user | `bsim` | deterministic; import verifies hashes | user |
| purge audit | `bsim` | the audit row | `bsim purge` | `<workspace>/runs/.archive/_audit.jsonl` | run set | user | `bsim` | no; delete with the archive | user |

## The rules behind the card

- **One authority.** A fact has exactly one authority row; every other mention is
  a reference (path, id, hash, attachment ref, event seq), never a copy.
  `state.json` is authoritative for a run; `RUN_RECORD.md` is write-once
  identity and `state.json` carries a checked copy; `TRACE.md` is derived and is
  never a gate input; the session log is execution evidence and stays in the DSH
  home.
- **Package is not data.** The installed pack is read-only; `bsim init` and the
  new-case route refuse a workspace inside the pack, the profiles tree, the
  sessions tree, `bizsim`, `workspace-documents`, or the home root.
- **Phase artifacts are authoritative only through their gate.** A chat summary
  or a `work/` note is not evidence; the gate reads the file. `bsim` rewrites
  only the derived edges: `calc` → `scenarios/model.json`; `research` →
  `research/*`, `basis/sources.json` and the Sources table; `brief --write` →
  its marked region and `brief_digest`; `rerun` → `history/` (a move, not a
  copy; no automatic retention).
- **Rebuildable is not authoritative.** The index, the marker, the compass and
  the trace can be regenerated; the card says so in the rebuildability column.
- **Retention is explicit.** There is no automatic retention or prune. A run is
  deleted by the user; `bsim archive` is a reversible move; `bsim purge` needs
  the archived run id, `--yes`, and an audit row.

## Startup resolution

`bsim list` and `bsim index` resolve `--workspace`, then `BSIM_WORKSPACE`, then
the selected setup record's `workspace.path` (when `DSH_HOME` or `BSIM_HOME` is
set), then the nearest ancestor whose `runs/` qualifies, and fail with the next
commands when none resolves. `bsim start` uses the same order to populate
`BSIM_WORKSPACE` when available, and still launches `dsh` when none resolves;
`bsim doctor` checks `--workspace` → `BSIM_WORKSPACE` → `setup.json` without an
ancestor walk (warning when `setup.json` has no workspace, or checking `<dir>`
explicitly when `--workspace <dir>` is given). In the Web client, `Cases` reads
registered project workspaces from DSH's `workspaces` service and offers
`选择项目目录` when none is registered, while Run settings falls back to
`GET /bizsim/workspace` (environment → setup record → `null`) when no session
workspace is active.

`bsim setup --workspace <dir>` requires an existing project directory unless
`--create` is passed, and records it as `workspace.path` for the selected
profile. Without `--workspace`, `BSIM_WORKSPACE`, or a prior record it records
no workspace and creates no data directory; it never creates a default case
root. Setup records an **already installed** pack; it never installs into a
profile and never writes a row or patch, though it **may** create the bare web
profile when missing. It refuses before writing when the pack is not a profile
layer.

**The old path is removed.** `BSIM_CASES`, `--data`, and `casesRoot` were
removed in 0.3.0; commands fail with a migration message instead of discovering
an old case root. Old data enters a workspace only through `bsim adopt
<caseDir> --workspace <dir>`: a one-way, verified copy that leaves the source
unchanged by default, writes `logs/migration.json` in the copied run, and removes
the source only with explicit `--move`. The old directory is never rewritten.

## Export, archive and uninstall

- `bsim export` is a copy, not a second authority: USTAR + `manifest.json` with
  the pack identity and file hashes; no session log, and `.bsim.lock`, `.git/`,
  `node_modules/`, `manifest.json`, `*.tmp`, `*.tar`, `*.tgz` are excluded.
  `bsim import` verifies paths and hashes and creates a new directory.
- `archive` is a move, not a delete; `purge` is explicit and audited.
  Automatic retention/prune is out of scope; `history/` and `logs/` stay
  user-controlled.
- `dsh plugin remove` removes the package and its profile layer only. It does
  **not** delete a run, a session, a profile, a workspace, `$DSH_HOME/.credentials.yaml`, or the deployment
  record. `bsim clean` and `bsim uninstall` remove only the deployment record (never credentials). A profile patch is the user's
  file; the distributor writes no rows into it and removes none.
- DSH session logs have no delete API. An orphan scan reports them; it does not
  remove them.

## Migration and compatibility

`run_schema_version` is the hard compatibility unit: the pack supports `v11..v14`
(current `RUN_SCHEMA_VERSION = 14`, `SUPPORTED_SCHEMA_MIN = 11`), and a run
outside the range fails closed. A same-schema behavior-digest difference is
refused until `bsim accept-pack <run>` records the current identity in
`state.pack_accept`. `bsim migrate-case <old> <new>` copies a supported run
forward (new run id, cleared session, current pack identity, `migrated_from`)
and never rewrites the old directory; it does not transform artifacts, raise
`run_schema_version`, or fabricate missing semantic evidence (such as v13
cross-check links or v14 verdict `basis_refs`/receipts) — substantive upgrades
start a fresh run from the original BP ([R-028](../../openspec/rejected/run.md#r-028)).

Asset tiers and version layers:

- **Bundled read-only specimens** (`packages/bizsim-pack/specimens/*`): MUST track
  the current `RUN_SCHEMA_VERSION` (`14`), keep `session_id: null`, and pass all
  14 `SPECIMEN_GATES` (enforced by the existing `pack` gate).
- **Compatibility test fixtures** (`tests/fixtures/legacy-homes/v7-case`,
  `tests/fixtures/schema-corpus`, `tests/fixtures/consistency-known-bad`):
  deliberately frozen (`v7` retired pre-floor proving `< SUPPORTED_SCHEMA_MIN`
  fail-closed rejection; `v11` proving the supported floor and `R-028`).
- **Recorded session snapshots** (`snapshots/session/lead-bsim-init`): evolve
  with the current `RUN_SCHEMA_VERSION`.
- **Local `runtime/` runs and real historical user cases**: never silently
  auto-migrated in place (`R-028`; retirement gated by `T-028`).
- **Three version layers**: `run_schema_version` (`v11..v14`) governs hard run
  compatibility; structured sub-schemas (`decision-brief/1`, `bizsim-studio/1`,
  `method_version: 1`) evolve additively in place and bump `run_schema_version`
  only on breaking changes; `agent_pack` (`version`, `behaviorDigest`,
  `assetsDigest`) stays orthogonal via `bsim accept-pack`.

`agent_pack` records the full, behavior and assets digests. The behavior digest
covers the installed pack's `package.json`, `cordis.patch.yml`, `client/`, `presets/`,
`src/` and `scripts/` — it pins the pack, not the profile or the resolved
composition. A profile-level `preset-lead` override changes behavior without
changing the digest or tripping `accept-pack`; that is a deployment choice the
user owns ([R-011](../../openspec/rejected/platform.md#r-011), `T-020`).

The move to `<workspace>/runs/` and the session identity are the 0.3.0 break.
There is no legacy discovery or cwd-is-run compatibility; an old run is
imported once with `bsim adopt`, and a cwd-is-run session is rejected.

## Trust model and limits

- `state.json`, the decision rows and the receipt are editable by the user; the
  gates detect inconsistency, not authorship. A receipt is a declaration, not a
  signature. A readable session log is the evidence; a receipt must reconcile to
  it by `seq`/`call_id`, and only an unreachable log makes the receipt the
  evidence (`receipt-only`). Export hashes detect accidental corruption, not a
  malicious editor.
- The project workspace is the session's `header.cwd`; the run is its bound
  effective working directory through `POST /bizsim/session/enter`. DSH's file
  sandbox is `workspace-write`: a model turn can write the project and the run
  beneath it. A session whose cwd is the run is legacy and rejected.
- The run directory is `0700` when created. `state.json` has one writer at a
  time: a second `bsim` waits briefly, then fails closed; `revision` advances by
  exactly one per accepted write.
- The preset named by the trace is the **last** `agent-preset/selected` event,
  not the `session` header; a log without a selection falls back to the header.
- Evidence text is portable: `logs/checks.md` rows and `TRACE.md` name `.`,
  `$DSH_HOME` and `~` rather than machine paths; the operator's stdout keeps the
  real path.
- The host half and the cockpit read local directories; remote/SSH workspaces
  are not supported. No secret belongs in a run; provider credentials stay in
  DSH.
- A run with a `restricted` source denies web tools and fences `bash` to the run
  CLI; shell chaining is denied. A public run is not fenced.

**User extension has exactly two doors** ([R-011](../../openspec/rejected/platform.md#r-011)): a per-run snapshot (`AGENTS.md`
or the method copy), or a deployer-added profile row with
`@deepseek-ai/dsh-skill-filesystem` and `includeDefaultRoots: true` or
`customSkillDirs`. The pack's presets keep those roots closed so a run's
procedure is version-bound; a profile override changes behavior without changing
the pack digest.

## See also

- The behavior contracts: [run/protocol](../../openspec/specs/run/protocol/spec.md), [run/lifecycle](../../openspec/specs/run/lifecycle/spec.md), [platform/deployment](../../openspec/specs/platform/deployment/spec.md)
- The delivery contract: [distribution/contract](../distribution/contract.md)
- Phases and state: [run-state](run-state.md)
- The runtime inventory: `bsim doctor --data [--json]`
