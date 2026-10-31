# 80 — Case data card

> Read when: you change where a case or deployment fact lives, add a persisted
> field, or answer "what does uninstall leave?". This is the durable card; the
> runtime expression is `bsim doctor --data`, and the behavior contracts are
> `run-protocol` and `deployment`.

## The promise

A BizSim case is **P2 project content**: one directory that a user can open,
read, copy, audit, and delete. `state.json` is plugin state inside that
directory (the Obsidian `data.json` shape), not a home ledger. Execution
evidence stays in DSH's history home; the case stores a pointer and, when the
host half is mounted, a one-row present receipt.

The deployment record is **P4 configuration**: where the home, profile, case
root, and installed pack are. It is not business state.

## Case facts

| fact | authority | location | scope / key | lifetime | visible | delete | migrate |
|---|---|---|---|---|---|---|---|
| phase, status, iteration, digests | `bsim` | `<case>/state.json` | case dir / `run_id` | until the case is deleted | user + agent (read) | delete the case directory | `run_schema_version`; no in-place rewrite |
| identity (write-once) | `bsim` | `<case>/RUN_RECORD.md` | case dir | same | user | with the case | legacy cases may lack it |
| human decisions / feedback | human + `bsim` append | `<case>/decisions/`, `human/` | case dir | same | user + agent | with the case | append-only |
| gate audit / journal | `bsim` / agents | `<case>/logs/`, `journal.md` | case dir | same | user | with the case | no rotation; user-controlled |
| input BP | user (frozen copy) | `<case>/input/BP.md` + `input/BP.source.json` | `bp_sha256` | with the case | user + agent | with the case | source edits do not follow |
| run scaffolding | pack assets, copied by `bsim init` | `RUN.md`, `README.md`, `AGENTS.md`, `NODES.md`, `method-library.md`, `question-patterns.md`, `reference/` | case dir | with the case | user + agent | with the case | snapshot; drift is warned, never authority |
| deliverables | user | `<case>/deliverables/FINAL.md` | case dir | until the user deletes it | user | with the case | `present` is path-only |
| present receipt | host half (portable declaration) | `<case>/logs/present.jsonl` | session id + case-relative path | with the case | user | delete it to fall back to the log | one row per present |
| compass / trace / index | none (derived) | `CURRENT.md`, `TRACE.md`, `<root>/INDEX.md` | case / root | rebuildable | user | regenerate or delete | none |
| session pointer | `bsim` | `state.json#session_id` | session id | with the case | agent | with the case | re-link; no log copy |
| session log | DSH | `$DSH_HOME/sessions/...` | session | DSH keeps it | model / host | not from `bsim` | DSH format generations |

`RUN_RECORD.md` is the write-once identity authority; `state.json` carries a
copy for machine use, and the structure/record gate fails when they disagree.
`TRACE.md` is a derived projection; it is never a gate input.
`input/BP.source.json` is a provenance label, not an identity: it carries
`schema: 1`, the BP basename, `sha256`, and `captured_at`. It never carries a
machine path, and a case without it stays valid.

The present **declaration** and the session log are two records of one event,
with different jobs. **The readable log is the evidence.** A receipt only
corroborates it: `publish` finds the `deliverables/presented` event at the
receipt's `seq` (and compares `call_id` when both carry one). A receipt that
does not reconcile fails closed and names both paths. When no log is reachable
(absent, unreadable, or an unsupported generation), the receipt is the evidence
that travelled with the case, and the check-log row says `receipt-only`. That is
the deliberate portability trade: a receipt is a declaration, not a signature.

## Phase artifacts

These are the analysis body of a case — the largest part of the directory. The
run protocol owns their shape; the named gate is the authority for "present and
complete". Agents author them. `bsim` writes back only the derived edges:
`calc` rewrites `scenarios/model.json`, `research` writes `research/*` and the
`## Sources` table plus `basis/sources.json`, `brief --write` replaces its marked
region and stores `brief_digest`, and `rerun` moves the old iteration into
`history/`. It never rewrites the authored prose.

| fact | writer | location | authority | lifetime |
|---|---|---|---|---|
| H0 frame | Lead | `frame/GOAL.md` | `frame` gate; the BP digest freezes at `framed` | case |
| Baseline ledger and sources | agents; `bsim research` updates the Sources table + `sources.json` | `basis/BASIS.md`, `basis/basis.json`, `basis/sources.json` | `basis` + `sources`; the digest freezes at `authorize` | case; material change is a rerun |
| Scenario model | agents; `bsim calc` rewrites `model.json` | `scenarios/SCENARIOS.md`, `scenarios/model.json` | `scenario` gate; numbers re-derived by `bsim calc` | case |
| Assessment and decision source | agents; `brief --write` adds `brief_digest` | `assessment/ASSESSMENT.md`, `assessment/DECISIONS.md`, `assessment/DECISION.json` | `assessment` + `structure` gates; the D-* register is settled there | case |
| Decision brief | `bsim brief --write` | the marked region of `assessment/ASSESSMENT.md` and `deliverables/FINAL.md`; `brief_digest` in `DECISION.json` | `brief` gate | case |
| Candidates and PEV | agents | `candidates/`, `pev/a/`, `candidates/<id>/pev/c/iter-<n>/` | `plan` + `pev` + `structure` gates | case |
| Panel verdicts | panelists | `panel/PANEL.md`, `panel/RUBRIC.md`, `panel/brief.md`, `panel/verdicts/` | `panel` gate; dissent is preserved, never averaged | case |
| Research batch | `bsim research plan|record|accept` (Lead-triggered) | `research/RESEARCH_PLAN.md`, `research/plan.json`, `research/RESULTS.md`, `research/results.json`; updates `basis/sources.json` + the Sources table | plan → approve → record → accept; captured text is reference-only | case |
| Work notes | analysts / critics | `work/` | none; working evidence, still exported | case; user may prune |
| Iteration history | `bsim rerun` | `history/iter-<n>/` | none; old iterations stay readable | case; no auto-retention |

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
| home | DSH | `$DSH_HOME` | machine/account | until removed | delete the home after copying cases and the pack |
| profile | DSH | `$DSH_HOME/profiles/<p>/` | profile | until removed | `dsh plugin remove dsh-bizsim-pack` |
| profile patch | DSH + `bsim setup` rows | `$DSH_HOME/profiles/<p>/cordis.patch.yml` | profile | until edited | edit the patch or remove the pack |
| setup record | `bsim` (H-plane file, P4 promise) | `$DSH_HOME/bizsim/setup.json` | profile (schema 2 registry) | until cleaned | `bsim clean --home <dir> [--profile <p>] --yes` |
| case root | user | configured path | machine/profile | until changed | delete individual cases manually |
| first-use workspace | DSH | `<home>/workspace-documents` | home | until removed | move files, then remove the directory |
| installed pack | npm/profile | `profiles/<p>/node_modules/dsh-bizsim-pack` | profile | until reinstall | remove the pack from the profile |
| case-local `bin/bsim` | generated | `<case>/bin/` | case | with the case | with the case |

The setup record is a deployment **audit**, not the installed-pack authority:
`profiles/<p>/node_modules/dsh-bizsim-pack` is what runs, and `bsim doctor`
names a version/digest mismatch rather than treating the record as a second
pack identity. `state.json#agent_pack` is a checked copy of the write-once
identity in `RUN_RECORD.md`.

**Plane and promise are two axes.** `setup.json` lives on the H plane (a
schema-checked, model-invisible home file) and makes a P4 (profile configuration)
promise. It records *where the deployment is*, nothing else: any user-tunable
knob belongs in `Config`/`.volatile()` or a preset row, not here, so the file
cannot grow into a settings bag. `bsim setup` also creates the
home and the configured case root (an empty directory) before install; the home
whitelist proof covers the home, and the case root is outside it by design. `bsim` is outside the Host service tree, so
`ctx.storageDomain` is not reachable; the private schema plus `bsim clean` is the
declared cost.

## Export and archive

| fact | authority | location | lifetime | delete | notes |
|---|---|---|---|---|---|
| case export | user (package copy) | `--out` or `<case>.tar` next to the case | user keeps it | delete the file | USTAR + `manifest.json`; hashes; no session log |
| archive | the case root | `<root>/.archive/<basename>__<utc>/` + sidecar `.json` | until restore/purge | `bsim restore` / `bsim purge` | reversible move; list/index ignore dot dirs |
| purge audit | `bsim` | `<root>/.archive/_audit.jsonl` | with the archive root | user deletes the file | one row per purge; no session log |

`bsim export` is a copy, not a second authority; the case directory remains the
source. The manifest records the pack identity and file hashes, so a recipient
can detect corruption, not malicious edits. `bsim import` verifies the manifest
and hashes and creates a new directory with the same `run_id` (the directory
name may differ; `bsim status` warns as for any renamed case). `archive` is a
move, not a delete; `purge` is explicit and audited. Automatic retention/prune
is out of scope; `history/` and `logs/` stay user-controlled.

## Default placement

New deployments record a **workspace** (`setup.json#workspace.path`) instead
of a case root; runs live under `<workspace>/runs/`. A legacy `casesRoot` stays
readable and moves only through `bsim adopt`. See
[workspace-placement](../../openspec/changes/archive/2026-11-01-workspace-placement/proposal.md).

`bsim setup` resolves the case root as `--data`, then `BSIM_CASES`, then the
existing profile record, then a sibling of the home: `<home>/../BizSim/cases`.
For the default `~/.dsh` this is `~/BizSim/cases`, outside the disposable app
home. An explicit root inside `$DSH_HOME` is allowed, and `bsim doctor` warns
that deleting the home deletes the cases.

## Uninstall and deletion

- Removing the pack removes the profile rows; it does **not** delete a case.
- `bsim clean` removes only deployment metadata; it never touches a case, a
  session, a profile, a workspace document, or the installed pack.
- A case is removed from the active set with `bsim archive <case> --yes`; it
  returns with `bsim restore`, and only an archived case can be destroyed with
  `bsim purge <archived> --id <run_id> --yes`. Manual directory deletion is
  still possible but bypasses the audit.
- `bsim export` is the portable handoff; it never copies a DSH session log and
  skips `.bsim.lock`, `.git/`, `node_modules/`, `manifest.json`, `*.tmp`,
  `*.tar`, and `*.tgz`. The manifest's `excluded` field names the same set.
- `history/` and `logs/` have no automatic retention; the user owns them.
- DSH session logs have no delete API. Do not delete them from `bsim`; an
  orphan scan reports them, it does not remove them.

## Migration and compatibility

- `run_schema_version` is the hard compatibility unit. The pack supports
  `v7..v10`; a case outside the range fails closed.
- A same-schema behavior-digest difference is refused until
  `bsim accept-pack <case>` records the current identity in `state.pack_accept`.
- `bsim migrate-case <old> <new>` copies a **supported** case forward: new run
  id, cleared session, current pack identity, `migrated_from`, and the old
  directory is never rewritten. It does not transform artifacts or raise
  `run_schema_version`; an unsupported schema stays fail-closed until a pack
  with a real migration for it exists.
- `agent_pack` records the full, behavior, and assets digests. `workspace/`
  changes move assets, not behavior; a case's copied manual remains a snapshot.
  The behavior digest covers the installed pack's `package.json`,
  `cordis.patch.yml`, `presets/`, `src/`, and `scripts/` — **it pins the pack,
  not the profile or the resolved composition.** A profile-level `preset-lead`
  override changes behavior without changing the digest or tripping
  `accept-pack`; that is a deployment choice the user owns, and recording it is
  deferred until a real cross-profile incident (D78, T-020).

## Trust model and limits

- `state.json`, the decision rows, and the receipt are editable by the user;
  the gates detect inconsistency, not authorship. A receipt is a portable
  declaration, not a signature. A readable session log is the evidence; a
  receipt must reconcile to it by `seq`/`call_id`, and only an unreachable log
  makes the receipt the evidence (`receipt-only`). Export hashes detect
  accidental corruption, not a malicious editor.
- **A case is the session working directory, or under it.** DSH's file sandbox
  is `workspace-write`: a model turn cannot write a case that lives outside the
  session workspace. Start DSH at the case (or at its root) as
  [66-standalone](../guides/66-standalone.md) shows; creating a case from the
  repository is an operator action through `bsim init`, not a model action.
- The case directory is `0700` when created; sharing it is a user decision.
- `state.json` has one writer at a time: a second `bsim` waits briefly, then
  fails closed without changing state; `revision` advances by exactly one per
  accepted write.
- The preset named by the trace is the **last** `agent-preset/selected` event,
  not the `session` header (the page can switch the seat after creation);
  a log without a selection falls back to the header.
- Evidence text written into a case is portable: `logs/checks.md` rows and
  `TRACE.md` name `.`, `$DSH_HOME`, and `~` instead of machine paths, while the
  operator's stdout keeps the real path.
- The host half and the cockpit read local directories; remote/SSH workspaces
  are not supported.
- No secret belongs in a case. Provider credentials stay in DSH.
- Session-log summaries, timelines, and the present scan stream events: the
  reader keeps a 1 MiB chunk, the current line, and summary counters, not the
  whole transcript. `readSessionText`/`readEvents` still materialize a log and
  are meant for fixtures and tests.
- A run with a `restricted` source denies the web tools and fences `bash` to the
  case CLI (`./bin/bsim …`); shell chaining is denied. A public run is not fenced.

**User extension has exactly two doors** (D77). The first is inside the case:
`AGENTS.md` and the method copy are a snapshot, editable per case and never a
library. The second is the profile: a deployer may add a
`@deepseek-ai/dsh-skill-filesystem` row with `includeDefaultRoots: true` or
`customSkillDirs`. The pack's own presets keep those roots closed so a run's
procedure is version-bound; a profile override changes behavior without changing
the pack digest, and the case records neither. Opening a first-class user root
is deferred until T-021 fires.

## See also

- Runtime contract: [run-protocol](../../openspec/specs/run-protocol/spec.md),
  [deployment](../../openspec/specs/deployment/spec.md),
  [distribution](../../openspec/specs/distribution/spec.md).
- Decisions: [D32](../decisions.md) (case is the directory), D59 (pack identity), D67 (placement),
  D68 (receipt), D69 (schema compatibility), D70 (per-profile record), D71
  (root resolution), D72 (session adapter), D76 (log-first publish evidence),
  D77 (user method doors), D78 (pack-level identity).
- Inventory command: `bsim doctor --data [--json]`.
