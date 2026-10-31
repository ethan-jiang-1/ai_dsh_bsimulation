# 66 — Standalone: run the pack directory in its own environment

> Read when: you copy `packages/bizsim-pack` to another machine and do not want
> to use this repository's dev environment.

The standalone topology is **L2**: the pack orchestrates a dedicated DSH home,
a `web` profile, and a case root outside the pack. It is not a second runtime;
it calls the native `dsh` profile and plugin commands.

## Layout

```text
<bizsim-home>/                 DSH_HOME for this install
  profiles/bizsim/             generated web profile + installed pack
  bizsim/setup.json            per-profile registry: profile, pack identity, cases root, port
<home>/../BizSim/cases/        default case root, never inside the DSH home
  case-<slug>/                 one business question
<somewhere>/dsh-bizsim-pack/   the copied pack (read-only during setup)
```

## Bootstrap

```sh
cd /path/to/dsh-bizsim-pack
node scripts/bsim/cli.mjs setup \
  --home /path/to/bizsim-home \
  [--data /path/to/cases] \
  [--from-tarball /path/to/dsh-bizsim-pack-<version>.tgz]
```

`<version>` is the release version; the generated
[`_dist/安装手册.md`](../../_dist/安装手册.md) carries the current one.

`bsim setup`:

1. refuses the global DSH home unless `--allow-global` is explicit;
2. refuses a home or case root inside the pack, and a case root inside the
   profile, sessions, workspace-documents, or bizsim metadata;
3. resolves the home with DSH's rules (blank env is unset, `~` expands);
4. initializes a `web` profile if it does not exist;
4b. records `--workspace <dir>` when given: the project whose `runs/` holds every
    run bundle (a legacy `--data` root stays readable and warns, T-022);
5. detects a **dedicated** or **shared** profile (`--profile-mode` overrides);
6. installs the pack with `file:` (a profile-owned copy) unless `--link`;
   `--from-tarball` installs the release tarball instead of the source directory;
7. for dedicated setup, adds a `workspace-controller` row confining DSH's
   first-use workspace to `<home>/workspace-documents`, plus the Lead default
   and Chinese locale; shared setup leaves existing defaults and workspace rows
   alone and records `workspaceConfined: false` unless `--confine-workspace`;
8. writes the per-profile `<home>/bizsim/setup.json` registry and prints the start command. Without `--data` or `BSIM_CASES`, the case root is a sibling of the home: `<home>/../BizSim/cases` (for `~/.dsh`, `~/BizSim/cases`).

It does not start a server, bind a port, copy credentials, or write the pack.

## Start and inspect

```sh
export DSH_HOME=/path/to/bizsim-home
export BSIM_CASES=/path/to/cases
export PATH="$DSH_HOME/profiles/bizsim/node_modules/.bin:$PATH"
dsh --profile bizsim --port 3132 --no-open
bsim doctor --home "$DSH_HOME" --profile bizsim
```

`bsim doctor` checks the `dsh` binary, home/profile identity, mode, pack
version/digest, the one-of-two Agent Teams composition, workspace confinement,
case-root type/boundary, and port. It is read-only and exits non-zero on an
error; a shared profile without confinement is a WARN. `bsim doctor --data`
prints every deployment path with its owner and deletion command; `bsim clean
--home <dir> [--profile <p>] --yes` removes only the setup record.

## First case

```sh
bsim init "$BSIM_CASES/case-<slug>" --bp /path/to/bp.md --type quick_review
cd "$BSIM_CASES/case-<slug>"
./bin/bsim status .
```

The case must be the session's working directory, or live under it. DSH's file
sandbox is `workspace-write`: a model turn cannot write a case outside the
session workspace, so `bsim init` from the repository is an **operator** action
and the session that drives the case starts at the case directory (or at
`$BSIM_CASES`).

A dedicated profile's first page opens DSH's default workspace under
`<home>/workspace-documents/deepseek-harness/default-workspace`, not the case.
A shared profile may keep DSH's OS Documents default unless
`--confine-workspace` was passed; doctor reports a WARN. Use the page's
`选择工作区`/`Choose workspace` control to add the case directory. A case is the
directory; `bsim list`/`index` resolve an explicit root, then `BSIM_CASES`, then
the setup record, then `./runs` with a warning.

## Limits

- **Single-user Web.** The launch URL is a process credential; do not share a
  running server as a multi-user service. Shared Web/tenant access is a
  non-goal; use a reverse proxy with its own authentication if you need one.
- **Local execution evidence.** The DSH session log lives under `$DSH_HOME`.
  Moving a case to another home lets you read, check, and continue it with a
  compatible pack, but `publish` cannot re-prove the original present record.
- **Pack version.** A v10 case records the pack identity. A mismatch is a
  warning for reads and a fail-closed write; install the recorded pack or start
  a new case.
- **Profile mode.** Dedicated setup adds Lead/Chinese and workspace
  confinement. Shared setup intentionally leaves existing defaults and host
  tools alone; choose the BizSim Lead preset explicitly and use
  `--confine-workspace` if you want the home workspace rule.
- **0.1.2 → 0.1.3 upgrade.** The dedicated defaults moved from the bundle to
  setup. After a direct `dsh plugin add`, rerun
  `bsim setup --profile-mode dedicated`; doctor reports `WARN profile-defaults`
  until then. Old setup records are auto-detected as dedicated on rerun.
- **No provider credentials in the pack.** Configure the model/provider through
  DSH settings or the environment as usual.
- **No `--patch` direct start.** Preset skill roots and bundle rows assume an
  installed package; use the profile path above.

## See also

- Install and tarball: [65-release](65-release.md)
- Dev isolation: [63-dev-environment](63-dev-environment.md)
- Pack README: [packages/bizsim-pack/README](../../packages/bizsim-pack/README.md)
- Run manual: [workspace/AGENTS](../../packages/bizsim-pack/workspace/AGENTS.md)
