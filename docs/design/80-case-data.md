# 80 — Run and deployment data card

> Read when: you change where a run or deployment fact lives, add a persisted
> field, or answer "what does uninstall leave?". This is the durable card; the
> runtime expression is `bsim doctor --data`, and the behavior contracts are
> `run-protocol` and `deployment`.

## The promise

The product has six data layers:

| Layer | What it is | Carrier | Owner |
|---|---|---|---|
| pack | read-only presets, skills, run scaffold, `bsim` CLI, host half, cockpit | installed at `$DSH_HOME/profiles/<p>/node_modules/dsh-bizsim-pack` | pack author |
| profile | the user-owned launch composition for `dsh --profile bizsim` | `$DSH_HOME/profiles/<p>/` | user / deployer |
| workspace | the user's project directory; the product creates only `runs/` in it | `<workspace>/` | user |
| run bundle | one case: state plus artifacts | `<workspace>/runs/case-<slug>/` | user content; `bsim` writes state |
| setup record | where one profile's deployment is | `$DSH_HOME/bizsim/setup.json` | `bsim` |
| session log | execution evidence | `$DSH_HOME/sessions/...` | DSH |

A run bundle is **P2 project content**: one directory that a user can open, read,
copy, audit, and delete. `state.json` is plugin state inside that directory (the
Obsidian `data.json` shape), not a home ledger. Execution evidence stays in
DSH's history home; the run stores a pointer and, when the host half is mounted,
a one-row present receipt.

The setup record is **P4 configuration**: where the home, profile, workspace,
and installed pack are. It is a deployment audit, not business state, and not a
second installed-pack authority.

The product creates only `runs/` in a user project. The run-set bookkeeping
under `runs/` — `runs/.bizsim.json`, `runs/INDEX.md`, `runs/.archive/`, and
`runs/.gitignore` — is derived/admin material, not plugin content and not a
second state authority.

## Workspace and run set

| fact | authority | location | lifetime | delete | migrate |
|---|---|---|---|---|---|
| workspace | user | `<workspace>/` (an existing project directory) | user keeps it | the product touches only `runs/`; delete project content yourself | record with `bsim setup --workspace <dir>`; `--create` creates a missing directory |
| run set | user content; `bsim` maintains the index | `<workspace>/runs/` | until the user removes it | delete individual run directories manually; archive is reversible | `bsim init` creates it; `bsim adopt` copies a legacy run into it |
| marker | derived | `<workspace>/runs/.bizsim.json` | rebuildable | delete it; a real run child still qualifies the run set | none |
| index | derived | `<workspace>/runs/INDEX.md` | rebuildable | delete it; `bsim index --workspace <dir>` regenerates it | none |
| gitignore | admin default | `<workspace>/runs/.gitignore` (`*`) | user may remove it to commit audits | delete it | none |
| archive | admin, reversible move | `<workspace>/runs/.archive/<basename>__<utc>/` plus sidecar `.json`; `_audit.jsonl` | until restore or purge | `bsim restore` / `bsim purge` | archive is a move, not a copy |

## Run bundle facts

`<run>` below means `<workspace>/runs/case-<slug>/`.

| fact | authority | location | scope / key | lifetime | visible | delete | migrate |
|---|---|---|---|---|---|---|---|
| phase, status, iteration, digests | `bsim` | `<run>/state.json` | run dir / `run_id` | until the run is deleted | user + agent (read) | delete the run directory | `run_schema_version`; no in-place rewrite |
| identity (write-once) | `bsim` | `<run>/RUN_RECORD.md` | run dir | same | user | with the run | legacy runs may lack it |
| human decisions / feedback | human + `bsim` append | `<run>/decisions/`, `<run>/human/` | run dir | same | user + agent | with the run | append-only |
| gate audit / journal | `bsim` / agents | `<run>/logs/`, `<run>/journal.md` | run dir | same | user | with the run | no rotation; user-controlled |
| input BP | user (frozen copy) | `<run>/input/BP.md` + `<run>/input/BP.source.json` | `bp_sha256` | with the run | user + agent | with the run | source edits do not follow |
| run scaffolding | pack assets, copied by `bsim init` | `<run>/RUN.md`, `README.md`, `AGENTS.md`, `NODES.md`, `method-library.md`, `question-patterns.md`, `reference/` | run dir | with the run | user + agent | with the run | snapshot; drift is warned, never authority |
| deliverables | user | `<run>/deliverables/FINAL.md` | run dir | until the user deletes it | user | with the run | `present` is path-only |
| present receipt | host half (portable declaration) | `<run>/logs/present.jsonl` | session id + run-relative path | with the run | user | delete it to fall back to the log | one row per present |
| run-local `bin/bsim` | generated | `<run>/bin/` | run dir | with the run | user | with the run | resolver, not a code copy |
| compass / trace / index | none (derived) | `<run>/CURRENT.md`, `<run>/TRACE.md`, `<workspace>/runs/INDEX.md` | run / run set | rebuildable | user | regenerate or delete | none |
| session pointer | `bsim` | `<run>/state.json#session_id` | session id | with the run | agent | with the run | re-link; no log copy |
| session log | DSH | `$DSH_HOME/sessions/...` | session | DSH keeps it | model / host | not from `bsim` | DSH format generations |

`RUN_RECORD.md` is the write-once identity authority; `state.json` carries a
copy for machine use, and the structure/record gate fails when they disagree.
`RUN_RECORD.md` is never rewritten by `bsim`.
`TRACE.md` is a derived projection; it is never a gate input.
`input/BP.source.json` is a provenance label, not an identity: it carries
`schema: 1`, the BP basename, `sha256`, and `captured_at`. It never carries a
machine path, and a run without it stays valid.

The present **declaration** and the session log are two records of one event,
with different jobs. **The readable log is the evidence.** A receipt only
corroborates it: `publish` finds the `deliverables/presented` event at the
receipt's `seq` (and compares `call_id` when both carry one). A receipt that
does not reconcile fails closed and names both paths. When no log is reachable
(absent, unreadable, or an unsupported generation), the receipt is the evidence
that travelled with the run, and the check-log row says `receipt-only`. That is
the deliberate portability trade: a receipt is a declaration, not a signature.

## Phase artifacts

These are the analysis body of a run — the largest part of the directory. The
run protocol owns their shape; the named gate is the authority for "present and
complete". Agents author them. `bsim` writes back only the derived edges:
`calc` rewrites `scenarios/model.json`, `research` writes `research/*` and the
`## Sources` table plus `basis/sources.json`, `brief --write` replaces its marked
region and stores `brief_digest`, and `rerun` moves the old iteration into
`history/`. It never rewrites the authored prose.

| fact | writer | location | authority | lifetime |
|---|---|---|---|---|
| H0 frame | Lead | `<run>/frame/GOAL.md` | `frame` gate; the BP digest freezes at `framed` | run |
| Baseline ledger and sources | agents; `bsim research` updates the Sources table + `sources.json` | `<run>/basis/BASIS.md`, `basis/basis.json`, `basis/sources.json` | `basis` + `sources`; the digest freezes at `authorize` | run; material change is a rerun |
| Scenario model | agents; `bsim calc` rewrites `model.json` | `<run>/scenarios/SCENARIOS.md`, `scenarios/model.json` | `scenario` gate; numbers re-derived by `bsim calc` | run |
| Assessment and decision source | agents; `brief --write` adds `brief_digest` | `<run>/assessment/ASSESSMENT.md`, `assessment/DECISIONS.md`, `assessment/DECISION.json` | `assessment` + `structure` gates; the D-* register is settled there | run |
| Decision brief | `bsim brief --write` | the marked region of `assessment/ASSESSMENT.md` and `deliverables/FINAL.md`; `brief_digest` in `DECISION.json` | `brief` gate | run |
| Candidates and PEV | agents | `<run>/candidates/`, `pev/a/`, `candidates/<id>/pev/c/iter-<n>/` | `plan` + `pev` + `structure` gates | run |
| Panel verdicts | panelists | `<run>/panel/PANEL.md`, `panel/RUBRIC.md`, `panel/brief.md`, `panel/verdicts/` | `panel` gate; dissent is preserved, never averaged | run |
| Research batch | `bsim research plan|record|accept` (Lead-triggered) | `<run>/research/RESEARCH_PLAN.md`, `research/plan.json`, `research/RESULTS.md`, `research/results.json`; updates `basis/sources.json` + the Sources table | plan → approve → record → accept; captured text is reference-only | run |
| Work notes | analysts / critics | `<run>/work/` | none; working evidence, still exported | run; user may prune |
| Iteration history | `bsim rerun` | `<run>/history/iter-<n>/` | none; old iterations stay readable | run; no auto-retention |

Rules:

- **A phase artifact is authoritative only through its gate.** A chat summary or
  a `work/` note is not evidence; the gate reads the file.
- **`bsim` writes back only the derived edges named above.** `calc` rewrites
  `model.json`; `research` writes the plan/results files and updates
  `basis/sources.json` plus the Sources table; `brief --write` replaces its
  marked region in `ASSESSMENT.md` (and `FINAL.md` when present) and stores
  `brief_digest` in `DECISION.json`, validating before writing anything; `rerun`
  moves `history/`.
- **`history/` is a move, not a copy.** A rerun keeps the old iteration readable
  and exported unless `--no-history`; there is no automatic retention.
- **`work/` and `research/` have no gate.** They are working evidence: user-owned,
  exported, and never an authority.

## Deployment facts

| fact | authority | location | scope | lifetime | delete |
|---|---|---|---|---|---|
| home | DSH | `$DSH_HOME` | machine/account | until removed | delete the home after copying runs and the pack |
| profile | DSH | `$DSH_HOME/profiles/<p>/` | profile | until removed | `dsh plugin remove dsh-bizsim-pack` |
| profile patch | DSH + `bsim setup` rows | `$DSH_HOME/profiles/<p>/cordis.patch.yml` | profile | until edited | edit the patch or remove the pack |
| setup record | `bsim` (H-plane file, P4 promise) | `$DSH_HOME/bizsim/setup.json` | profile (schema-2 registry) | until cleaned | `bsim clean --home <dir> [--profile <p>] --yes` |
| workspace | user | `<workspace>/`, recorded at `setup.json#profiles.<p>.workspace.path` | project/profile | until the user changes it | change it with `bsim setup --workspace`; the product deletes nothing outside `runs/` |
| run set | user content; `bsim` maintains derived bookkeeping | `<workspace>/runs/` | workspace | until the user removes it | delete runs individually or use `bsim archive`/`restore`/`purge` |
| first-use workspace | DSH | `<home>/workspace-documents` | home | until removed | move files, then remove the directory |
| installed pack | profile install | `profiles/<p>/node_modules/dsh-bizsim-pack` | profile | until reinstall | remove the pack from the profile |
| session log | DSH | `$DSH_HOME/sessions/...` | session | DSH keeps it | not from `bsim` |
| run-local `bin/bsim` | generated | `<run>/bin/` | run | with the run | with the run |

The setup record is a deployment **audit**, not the installed-pack authority:
`profiles/<p>/node_modules/dsh-bizsim-pack` is what runs, and `bsim doctor`
names a version/digest mismatch rather than treating the record as a second
pack identity. `state.json#agent_pack` is a checked copy of the write-once
identity in `RUN_RECORD.md`.

`bsim setup --workspace <dir>` requires an existing project directory unless
`--create` is passed, and records it as `workspace.path` for the selected
profile. Without `--workspace`, `BSIM_WORKSPACE`, or a prior record it records
no workspace and creates no data directory; it never creates a default case
root. `setup` records the workspace and profile defaults for an already installed
pack; if the pack is not yet a profile layer it can install the release tarball
or a pack directory as a developer/automation path. It prints the start command
and does not start a server, bind a port, or write the project.

**Startup resolution.** Run discovery (`bsim list`, `bsim index`, `bsim doctor`,
`bsim start`) resolves `--workspace`, then `BSIM_WORKSPACE`, then the selected
setup record's `workspace.path`, then the nearest ancestor whose `runs/`
qualifies, and fails with the next commands when none resolves. The page reads
`GET /bizsim/workspace` (environment → setup record → `null`) and asks the user
when it is empty. `bsim doctor --workspace <dir>` checks that project explicitly
when given.

**The old path is removed.** `BSIM_CASES`, `--data` (the setup/data-root flag),
and `casesRoot` were removed in 0.3.0; commands fail with a migration message
instead of discovering an old case root. `bsim doctor --data` remains the
read-only deployment inventory. Old data enters a workspace only through
`bsim adopt <caseDir> --workspace <dir>`: a one-way, verified copy that leaves
the source unchanged by default, writes `logs/migration.json` in the copied run,
and removes the source only with explicit `--move`. The old case root is never
read again, and the old directory is never rewritten.

**Plane and promise are two axes.** `setup.json` lives on the H plane (a
schema-checked, model-invisible home file) and makes a P4 (profile configuration)
promise. It records *where the deployment is*, nothing else: any user-tunable
knob belongs in `Config`/`.volatile()` or a preset row, not here, so the file
cannot grow into a settings bag. `bsim` is outside the Host service tree, so
`ctx.storageDomain` is not reachable; the private schema plus `bsim clean` is the
declared cost.

## Export and archive

| fact | authority | location | lifetime | delete | notes |
|---|---|---|---|---|---|
| run export | user (package copy) | `--out` or `<run>.tar` next to the run | user keeps it | delete the file | USTAR + `manifest.json`; hashes; no session log |
| archive | the run set | `<workspace>/runs/.archive/<basename>__<utc>/` + sidecar `.json` | until restore/purge | `bsim restore` / `bsim purge` | reversible move; list/index ignore dot dirs |
| purge audit | `bsim` | `<workspace>/runs/.archive/_audit.jsonl` | with the archive root | user deletes the file | one row per purge; no session log |

`bsim export` is a copy, not a second authority; the run directory remains the
source. The manifest records the pack identity and file hashes, so a recipient
can detect corruption, not malicious edits. `bsim import` verifies the manifest
and hashes and creates a new directory with the same `run_id` (the directory
name may differ; `bsim status` warns as for any renamed run). `archive` is a
move, not a delete; `purge` is explicit and audited. Automatic retention/prune
is out of scope; `history/` and `logs/` stay user-controlled.

## Uninstall and deletion

- Removing the pack removes the profile rows; it does **not** delete a run.
- `bsim clean` removes only deployment metadata; it never touches a run, a
  session, a profile, a workspace, or the installed pack.
- A run leaves the active set with `bsim archive <run> --yes`; it returns with
  `bsim restore`, and only an archived run can be destroyed with
  `bsim purge <archived> --id <run_id> --yes`. Manual directory deletion is
  still possible but bypasses the audit.
- `bsim export` is the portable handoff; it never copies a DSH session log and
  skips `.bsim.lock`, `.git/`, `node_modules/`, `manifest.json`, `*.tmp`,
  `*.tar`, and `*.tgz`. The manifest's `excluded` field names the same set.
- `runs/.bizsim.json`, `runs/INDEX.md`, and `runs/.gitignore` are bookkeeping:
  deleting them does not delete a run; regenerate the index with
  `bsim index --workspace <dir>`.
- `history/` and `logs/` have no automatic retention; the user owns them.
- DSH session logs have no delete API. Do not delete them from `bsim`; an
  orphan scan reports them, it does not remove them.

## Migration and compatibility

- `run_schema_version` is the hard compatibility unit. The pack supports
  `v7..v10`; a run outside the range fails closed.
- A same-schema behavior-digest difference is refused until
  `bsim accept-pack <run>` records the current identity in `state.pack_accept`.
- `bsim migrate-case <old> <new>` copies a **supported** run forward: new run
  id, cleared session, current pack identity, `migrated_from`, and the old
  directory is never rewritten. It does not transform artifacts or raise
  `run_schema_version`; an unsupported schema stays fail-closed until a pack
  with a real migration for it exists.
- `agent_pack` records the full, behavior, and assets digests. The pack's run
  scaffold assets (`packages/bizsim-pack/scaffold/`; a rename to `scaffold/` is
  pending) change assets, not behavior; a run's copied manual remains a
  snapshot. The behavior digest covers the installed pack's `package.json`,
  `cordis.patch.yml`, `presets/`, `src/`, and `scripts/` — **it pins the pack,
  not the profile or the resolved composition.** A profile-level `preset-lead`
  override changes behavior without changing the digest or tripping
  `accept-pack`; that is a deployment choice the user owns, and recording it is
  deferred until a real cross-profile incident (D78, T-020).
- The data-plane move to `<workspace>/runs/` and the session identity are the
  0.3.0 break. There is no legacy discovery or cwd-is-run compatibility; an old
  run is imported once with `bsim adopt` and old cwd-is-run sessions are
  rejected. There is no automatic conversion of an old case root.

## Trust model and limits

- `state.json`, the decision rows, and the receipt are editable by the user;
  the gates detect inconsistency, not authorship. A receipt is a portable
  declaration, not a signature. A readable session log is the evidence; a
  receipt must reconcile to it by `seq`/`call_id`, and only an unreachable log
  makes the receipt the evidence (`receipt-only`). Export hashes detect
  accidental corruption, not a malicious editor.
- **The project workspace is the session's `header.cwd`; the run is its bound
  effective working directory** through `POST /bizsim/session/enter`. DSH's file
  sandbox is `workspace-write`: a model turn can write the project and the run
  beneath it. A session whose cwd is the run is legacy and rejected. Creating or adopting a run is an operator
  CLI action (`bsim init`, `bsim adopt`) or the page's host create route; it is
  not a model turn writing outside the session workspace. See
  [66-standalone](../guides/66-standalone.md).
- The run directory is `0700` when created; sharing it is a user decision.
- `state.json` has one writer at a time: a second `bsim` waits briefly, then
  fails closed without changing state; `revision` advances by exactly one per
  accepted write.
- The preset named by the trace is the **last** `agent-preset/selected` event,
  not the `session` header (the page can switch the seat after creation);
  a log without a selection falls back to the header.
- Evidence text written into a run is portable: `logs/checks.md` rows and
  `TRACE.md` name `.`, `$DSH_HOME`, and `~` instead of machine paths, while the
  operator's stdout keeps the real path.
- The host half and the cockpit read local directories; remote/SSH workspaces
  are not supported.
- No secret belongs in a run. Provider credentials stay in DSH.
- Session-log summaries, timelines, and the present scan stream events: the
  reader keeps a 1 MiB chunk, the current line, and summary counters, not the
  whole transcript. `readSessionText`/`readEvents` still materialize a log and
  are meant for fixtures and tests.
- A run with a `restricted` source denies the web tools and fences `bash` to the
  run CLI (`./bin/bsim …`); shell chaining is denied. A public run is not fenced.

**User extension has exactly two doors** (D77). The first is inside the run:
`AGENTS.md` and the method copy are a snapshot, editable per run and never a
library. The second is the profile: a deployer may add a
`@deepseek-ai/dsh-skill-filesystem` row with `includeDefaultRoots: true` or
`customSkillDirs`. The pack's own presets keep those roots closed so a run's
procedure is version-bound; a profile override changes behavior without changing
the pack digest, and the run records neither. Opening a first-class user root
is deferred until T-021 fires.

## See also

- Runtime contract: [run-protocol](../../openspec/specs/run-protocol/spec.md),
  [deployment](../../openspec/specs/deployment/spec.md),
  [distribution](../../openspec/specs/distribution/spec.md).
- The session-identity change:
  [workspace-session-identity (archive)](../../openspec/changes/archive/2026-11-01-workspace-session-identity/proposal.md);
  the path/provenance change:
  [workspace-path-provenance](../../openspec/changes/archive/2026-11-01-workspace-path-provenance/proposal.md).
- Decisions: [D32](../decisions.md) (case is the directory), D59 (pack identity),
  D68 (receipt), D69 (schema compatibility), D70 (per-profile record), D72
  (session adapter), D76 (log-first publish evidence), D77 (user method doors),
  D78 (pack-level identity), D89 (workspace-as-product), D90 (session identity;
  closes the cwd-is-run model and removes the legacy path).
- Inventory command: `bsim doctor --data [--json]`.
