# dsh-bizsim-pack

> Read when: you install the pack, author a preset, or need its limits.

The only publish unit. It contains:

- `cordis.patch.yml` — bundle rows: preset registry default, Agent Teams,
  subagent controls, `tool-present`;
- `presets/<role>/agent.cordis.yml` + `skills/` — Lean roster: `lead`,
  `analyst`, `critic`, `panelist`, `validator`;
- `workspace/` — case manual, reference, and run templates;
- `scripts/bsim/` — the product CLI (`setup/doctor/init/status/list/index/digest/calc/check/advance/decide/session/feedback/trace/publish`);
- `src/` — host half (thin), pure libraries, and the prebuilt cockpit client;
- `LICENSE` — MIT.

## Install

In this repo, always install through the isolated dev home:

```sh
source dev/env.sh
pnpm dsh plugin --profile <p> add link:./packages/bizsim-pack   # dev
pnpm dsh plugin --profile <p> add file:./packages/bizsim-pack   # real copy
```

Outside this repo, point `DSH_HOME` at the profile you mean to change. A release
tarball is the distribution artifact:

```sh
pnpm --dir packages/bizsim-pack pack
DSH_HOME=<profile-home> dsh plugin --profile <p> add file:./dsh-bizsim-pack-0.1.0.tgz
bsim doctor --profile <p>
```

Never write the global home by accident; see
[63-dev-environment](../../docs/guides/63-dev-environment.md). Presets mount only
in the **Web** surface; a headless run bypasses preset composition.

**Agent Teams composition is one-of-two.** This pack inserts `agent-team` and
`tool-agent-team` itself and disables the global `tool-subagent*` rows. Do not
also install `@deepseek-ai/dsh-experimental-agent-team-profile` in the same
profile; that layer would insert the same rows again. `bsim doctor --profile <p>`
names the conflict.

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

`bsim setup` creates a `web` profile, installs the pack, confines DSH's
first-use workspace to `$DSH_HOME/workspace-documents`, and writes
`$DSH_HOME/bizsim/setup.json`. It never starts a server and never puts case data
inside the pack. `bsim doctor` checks the home, profile, one-of-two, pack
version, workspace-documents, case root, and port. See
[66-standalone](../../docs/guides/66-standalone.md).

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

Removing the pack does not delete a case. A v10 case records the pack identity;
`bsim status` warns and write commands fail on a mismatch, so install the
recorded version before continuing it.

## Known limits

- Source-mode: no `lib/` build and no npm publish yet.
- Presets mount only in Web; headless bypasses role composition.
- The run template carries `FINAL.template.md`; FINAL may be written from
  `reviewed` onward after the H2 `candidate_disposition` row. `advance --to
  closed` writes `closed_unpublished`; only `publish` writes
  `accepted_working_view`.
- Gates are structural and fail-closed; they do not replace human H1/H2
  judgment. Face-by-face limits: [evaluation](../../docs/evaluation.md).

## Feedback and trace

```sh
bsim session <run> --id session-…   # link the run to the DSH session log
bsim feedback <run> --text "…"      # append a curated feedback row
bsim trace <run> [--write] [--json] [--events] # summary, symptoms, timeline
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
