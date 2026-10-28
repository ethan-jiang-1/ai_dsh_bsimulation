# dsh-bizsim-pack

> Read when: you install the pack, author a preset, or need its limits.

The only publish unit. It contains:

- `cordis.patch.yml` — bundle rows: preset registry default, Agent Teams,
  subagent controls, `tool-present`;
- `presets/<role>/preset.patch.yml` + `skills/` — Lean roster: `lead`,
  `analyst`, `critic`, `panelist`, `validator`;
- `workspace/` — case manual, reference, and run templates;
- `scripts/bsim/` — the product CLI (`setup/doctor/init/status/list/index/digest/calc/check/advance/decide/session/feedback/trace/publish/export/import/archive/restore/purge`);
- `src/` — host half (thin), pure libraries, and the prebuilt cockpit client;
- `LICENSE` — MIT.

## Install

In this repo, always install through the isolated dev home:

```sh
source dev/env.sh
pnpm dsh plugin --profile <p> add link:./packages/bizsim-pack   # dev
pnpm dsh plugin --profile <p> add file:./packages/bizsim-pack   # real copy
```

The handoff directory [`_dist/`](../../_dist/安装手册.md) contains the current
tarball and the generated install manual. A release tarball is the distribution
artifact:

```sh
pnpm --dir packages/bizsim-pack pack
DSH_HOME=<profile-home> dsh plugin --profile <p> add file:./dsh-bizsim-pack-<version>.tgz
bsim doctor --profile <p>
```

Replace `<version>` with the release version; the generated
[`_dist/安装手册.md`](../../_dist/安装手册.md) carries the current one.

Never write the global home by accident; see
[63-dev-environment](../../docs/guides/63-dev-environment.md). Presets mount only
in the **Web** surface; a headless run bypasses preset composition.

**Agent Teams composition is one-of-two.** This pack inserts `agent-team` and
`tool-agent-team` itself. Do not also install
`@deepseek-ai/dsh-experimental-agent-team-profile` in the same profile; that
layer would insert the same rows again. `bsim setup` preflights the conflict and
`bsim doctor --profile <p>` names it.

The bundle is a polite profile guest: it does not set the profile default
preset or locale, and it does not disable host subagent rows. Dedicated setup
adds the Lead default and Chinese locale; shared setup leaves the profile's
existing choices alone.

The pack is source-mode: `exports["."]` points at `src/index.js`. DSH loads it
directly. A `lib/` build and npm publication remain later decisions; the release
artifact is the tarball.

## Standalone

For a copied pack directory and a dedicated home, use:

```sh
bsim setup --home /path/to/bizsim-home --data /path/to/cases
export DSH_HOME=/path/to/bizsim-home
export BSIM_CASES=/path/to/cases
export PATH="$DSH_HOME/profiles/bizsim/node_modules/.bin:$PATH"
dsh --profile bizsim --port 3132 --no-open
```

`bsim setup` creates a `web` profile when needed, installs the pack (the source
directory by default, or a release tarball with `--from-tarball <tgz>`), and
writes `$DSH_HOME/bizsim/setup.json`. It auto-detects a **dedicated** profile
(only base/web/pack, no user patch) or a **shared** profile (another bundle or
user patch); `--profile-mode dedicated|shared` overrides. Dedicated setup
confines DSH's first-use workspace to `$DSH_HOME/workspace-documents` and adds
the Lead default and Chinese locale. Shared setup leaves default preset,
locale, and workspace controller alone; it records `workspaceConfined: false`
and doctor warns unless `--confine-workspace` is passed. Setup never starts a
server and never puts case data inside the pack or profile. `bsim doctor` checks
the home/profile/pack identity, mode, one-of-two, workspace status, case root,
and port. See [66-standalone](../../docs/guides/66-standalone.md).

## Role roster

| Preset | Purpose |
|---|---|
| `lead` | entry/exit, H0/H1/H2, team assembly, synthesis, `present` |
| `analyst` | one domain lens (market/finance/ops) per task |
| `critic` | red team and evidence quality |
| `panelist` | one independent expert verdict |
| `validator` | independent PEV verdict |

`finance` is not a preset in v1; add it only when a calculator tool face is
required (see `docs/decisions.md` D3 and `_backlog/triggers.md` T-001).

## Upgrade and uninstall

```sh
DSH_HOME=<profile-home> dsh plugin --profile <p> add file:<new-tarball>   # upgrade; profile copy wins
bsim doctor --profile <p>
DSH_HOME=<profile-home> dsh plugin --profile <p> remove dsh-bizsim-pack
```

Removing the pack does not delete a case. A case records the pack identity;
`bsim status` names a same-schema drift, and a write command asks for
`bsim accept-pack <case>` (an explicit, logged acceptance) before continuing.
A case whose schema the pack does not support stays fail-closed.
`bsim migrate-case <old> <new>` copies a **supported** case forward under a new
identity; it does not transform an unsupported schema. Install the recorded
version if you do not want the new code to touch the case at all. To remove
the deployment metadata without touching a case:
`bsim clean --home <home> --yes`.

## Known limits

- Source-mode: no `lib/` build and no npm publish yet.
- No automatic case retention/prune; `history/` and `logs/` remain user-controlled.
- Presets mount only in Web; headless bypasses role composition.
- The run template carries `FINAL.template.md`; FINAL may be written from
  `reviewed` onward after the H2 `candidate_disposition` row. `advance --to
  closed` writes `closed_unpublished`; only `publish` writes
  `accepted_working_view`.
- Gates are structural and fail-closed; they do not replace human H1/H2
  judgment. Face-by-face limits: [evaluation](../../docs/evaluation.md).

## Data

The canonical promise, authority, lifetime, deletion, and migration table is
[docs/design/80-case-data.md](../../docs/design/80-case-data.md). The runtime
inventory is `bsim doctor --data [--json]`.

- **Case data**: one self-contained directory. New setups default the root to
  `<home>/../BizSim/cases` (`~/.dsh` gives `~/BizSim/cases`), outside the
  disposable DSH home; `--data` and `BSIM_CASES` override it. `bsim init`/`index`
  refuse the pack, the profiles tree, sessions, `bizsim`, workspace-documents,
  and the home itself. A root inside the home is allowed but `bsim doctor`
  warns that removing the home deletes the cases.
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
  `$DSH_HOME/bizsim/setup.json` as deployment metadata. Dedicated setup also
  writes a `workspace-controller` row to keep DSH's first-use workspace under
  the home; shared setup leaves an existing row alone. `bsim clean --home <dir>
  [--profile <p>] --yes` removes only this record.
- **Session**: `state.json#session_id` links the case to the DSH session. The
  raw log stays under `$DSH_HOME/sessions`; it is never copied into the case.
  A mounted host half writes a one-row `logs/present.jsonl` receipt; `publish`
  treats a readable log as the evidence and requires the receipt to reconcile to
  it, falling back to `receipt-only` only when no log is reachable. `TRACE.md`
  is derived and not authority.
- **Export / archive**: `bsim export` writes one USTAR tar with a schema-1
  manifest, pack identity, and file hashes; `bsim import` verifies it and
  creates a new directory with the same `run_id`. `bsim archive` moves a case
  under `<root>/.archive`; `restore` returns it; `purge --id <run_id> --yes`
  removes only an archived case and writes an audit row. No automatic retention;
  no session log in any of these.
- **Case scaffolding**: `bin/bsim` is a generated launcher that resolves an
  installed pack; it is not a copy of the CLI. `AGENTS.md` and `reference/` are
  read-only snapshots of the run manual/templates; drift is warned, not used as
  authority.
- **Cache**: none.
- **Secrets**: none; provider credentials are DSH's concern. Web fetches are
  denied by the host half when a run has a `restricted` or `secret` source.
- **Configuration**: no row `Config`; the rows are static and constants (for
  example the receipt walk-up depth of 8) live in code. Add `Config` only
  when a value is genuinely user-tunable.

Upgrade/uninstall replaces the installed pack but leaves the case, its agent
identity, and its artifacts. A case without `agent_pack` is reported as
unpinned, not migrated. Removing the pack does not delete a case or the setup
record; `bsim clean` removes the record and nothing else.

## Compatibility

- **DSH**: `engines.dsh: ">=0.2.1-rc.2 <0.3.0"`; keyless install/doctor has been
  exercised against the pinned `dsh-v0.2.1-rc.2` source and npm `0.2.1-rc.3`.
  A real page/model turn is separate evidence.
- **Node**: `^22.19.0 || >=24.0.0`.
- **Artifact**: tarball from `pnpm pack`. The pack is source-mode (`.js`/`.mjs`;
  no `lib/` build) and is not published to npm yet.
- **Surface**: presets mount in Web; headless bypasses preset composition.
  Agent Teams is one-of-two and depends on two experimental DSH plugins (see
  [67 §4](../../docs/guides/67-dsh-pack-conformance.md)); `bsim doctor --profile
  <p>` names conflicts.
- **Dependencies**: shared DSH packages are peer dependencies; the pack imports
  no DSH package at runtime.

## Feedback and trace

```sh
bsim session <run> --id session-…   # link the run to the DSH session log
bsim feedback <run> --text "…"      # append a curated feedback row
bsim trace <run> [--write] [--json] [--events] [--orphans] # summary, symptoms, timeline, unlinked sessions
bsim check <run> --gate trace       # session link + feedback file present
```

What each artifact is, and which one is authority:
[70-feedback-and-traces](../../docs/design/70-feedback-and-traces.md). The raw
trace is the DSH session log; it is local execution evidence and is never copied
into the run bundle.

## See also

- Acceptance faces: [evaluation](../../docs/evaluation.md)
- The run manual: [workspace/AGENTS](workspace/AGENTS.md)
- Standalone: [66-standalone](../../docs/guides/66-standalone.md)
