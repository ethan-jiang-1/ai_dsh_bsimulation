# Design

## Context

DSH has no "plugin as app" entry. The supported composition is a profile under
`$DSH_HOME/profiles/<name>` whose bundle list includes the pack. A profile can
be created from the shipped `web` template with
`dsh --profile <p> --from-default-profile web --dump-config`, and the pack can
be added with `dsh plugin --profile <p> add file:<pack>`.

The pack's CLI is pure Node and already runs standalone; the missing piece is
the environment around it. `dev/env.sh` is repository-specific and must not be
copied into the pack.

## Goals / Non-Goals

- Goal: one documented `bsim setup` that creates a dedicated home, web profile,
  pack install, and case root outside the pack.
- Goal: `bsim doctor` that a user can run before trusting the setup.
- Goal: a clean-room smoke that proves the copied pack is self-sufficient.
- Non-goal: a new runtime, a pack-owned web server, or a second launcher binary.
- Non-goal: provider/model credentials or a first case; setup prints the
  commands and leaves the human decision to the user.

## Decisions

- **L2 topology.** Setup creates the environment and stops. It does not start
  `dsh`; the printed command is the start. L3 (create the first case and open
  the Web) is left as a future convenience, not the contract.
- **Use DSH's own commands.** If the profile directory does not exist, run
  `dsh --profile <p> --from-default-profile web --dump-config` to create it;
  then `dsh plugin --profile <p> add file:<packRoot>`. The setup never edits
  `cordis.yml` or the profile manifest by hand.
- **Require an explicit home.** `--home` (or `BSIM_HOME`) is required. The
  command refuses `~/.dsh` unless `--allow-global` is passed, because the dev
  isolation contract treats the global home as read-only and a standalone
  install should be reversible.
- **Data root outside the pack.** Default `<home>/cases`; accept `--data`.
  Refuse a data root inside the pack root. Write `<home>/bizsim/setup.json`
  with `{ pack, profile, casesRoot, port }` so `doctor` and later commands do
  not guess.
- **No second entry.** `bsim setup` and `bsim doctor` are subcommands of the
  existing CLI. They use `child_process` to call `dsh` (or `--dsh`), never a
  private server or a copied host.
- **Doctor is read-only.** It reads setup.json, the profile manifest, the
  installed pack manifest, `BSIM_CASES`, and a port probe. It does not install,
  rewrite, or start anything.
- **Source of the install.** `file:<packRoot>` copies the pack into the profile;
  `link:` is available for development. The standalone default is `file:` so
  the copied pack can be moved after install. The profile copy is the runtime.

## Alternatives

- **Direct `--patch` from the pack directory.** Loses because preset skill
  roots and bundle row resolution assume an installed package; the failure is a
  mounted composition with missing skills or unresolved rows.
- **Reuse `dev/env.sh`.** Loses because it forces `vendor/dsh` and the repo's
  `runtime/`; a copied pack would not carry it and the global home is out of
  bounds.
- **Start the Web inside `bsim setup`.** Loses because it would make the CLI a
  server entry and hide the host lifecycle; setup prints the command instead.
- **Default data inside the pack.** Loses because it recreates the code/data
  coupling this closeout removes.

## Risks / Trade-offs

- [`dsh` is missing or the wrong version] → Setup fails before writing; doctor
  names `--dsh` and the expected range.
- [`file:` install copies a large tree] → The pack is small; the trade is a
  movable source directory for a stable profile copy.
- [A user passes `--home ~/.dsh`] → Refused unless `--allow-global`; the
  condition is recorded in setup.json and doctor.
- [The profile already exists] → Setup does not reset it; it adds the pack and
  reports the existing bundles. A conflict is doctor's job, not a silent reset.
- [A copied pack is later moved] → The profile copy is the runtime; `bsim`
  from the profile still works, while `BSIM_PACK` pointing at the old path
  fails with an instruction.

## Migration Plan

No migration. Existing dev profiles stay as they are. A standalone setup creates
a new home; removing it is a directory delete, and cases under the chosen data
root are untouched.
