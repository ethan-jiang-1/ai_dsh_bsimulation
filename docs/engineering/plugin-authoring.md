# Plugin authoring

> Read when: you are adding bundle rows, presets, or skills.

## Package chain

```text
package (code/config) -> bundle (dsh.bundle.patch) -> profile -> Loader
```

An expert plugin does **not** create a new executable. It ships presets and a
bundle patch; install it into a profile.

## Pack layout

```text
packages/bizsim-pack/
  package.json          dsh.bundle.patch / peerDependencies / engines
  cordis.patch.yml      host-shared rows; new rows use `- insert:`
  presets/<role>/       preset.patch.yml + skills/
  scaffold/             run scaffold: manual + templates
  scripts/bsim/         product CLI
  src/                  host half + pure libs
```

Presets are self-contained: every tool row a role needs must be declared in its
`preset.patch.yml`. Teammates inherit the Lead composition; only root sessions
and `subagent(agent_preset=…)` mount a different preset.

## Bundle patch rules

- `- id:` replaces an existing row wholesale; restate the config.
- New rows require `- insert:`.
- Do not edit `vendor/dsh`; use a public row or a new package.
- `dsh.client.inject` is the client composition edge: name the package rows whose
  factories must arrive before this row materializes; Cordis uses the same edges
  to compose entries. React and other baseline modules come from the module table;
  declare only non-baseline runtime imports in `dsh.client.external`. Keep
  `exports["./client"]` and the loader wrapper correct.

## Install shapes

The product path is the host's own three commands; anything else is a development
convenience and says so.

```sh
source tools/dev/env.sh                     # this repo: pinned host, isolated home

# product shape: what a user runs
pnpm dsh --profile <p> --from-default-profile web   # one-time/destructive reset, never an upgrade
pnpm dsh plugin --profile <p> add dsh-bizsim-pack@<version>     # registry
pnpm dsh plugin --profile <p> add file:<tarball>                # release artifact
pnpm dsh --profile <p> --port 3132

# development only: the profile points at this checkout, so edits reload
pnpm dsh plugin --profile <p> add link:./packages/bizsim-pack
```

A release tarball is produced by `pnpm --dir packages/bizsim-pack pack`; it is
the first-class artifact. **A linked install is not evidence for a release**: it
resolves through the checkout, so it sees the pack's own `node_modules` and any
untracked file, while the tarball ships only `files`. Anything you claim about
an install is collected with a tarball (or a registry version), never with
`link:`. The `pack-artifact` and `pack-install` gates and
`checks/release/profile-smoke.ts` are the evidence path.

`bsim doctor --profile <p> --workspace <dir>` checks the installed pack, the
official Agent Teams profile refusal (it disables the fixed role tools), the workspace, and the version before a first run.
`bsim --which` prints which resolver branch you are on; quote it when a dev result
is supposed to stand for a product one (see [tools/dev/README](../../tools/dev/README.md)).

The pack is not published to npm yet, so the package-name form becomes available
with the first release; the in-app **Plugins** page accepts the tarball path
meanwhile. There is no package `bin`: invoke the data CLI as
`node <pack>/scripts/bsim/cli.mjs`, or through the run-local resolver. See
[standalone](../distribution/standalone.md), [contract](../distribution/contract.md) and
[release](../distribution/release.md).

The `source tools/dev/env.sh` prefix is not decorative: a bare `dsh plugin` call can
write the global home, which this repo forbids
([dev-environment](dev-environment.md)).

Validate on the Web surface; headless bypasses preset composition.

## See also

- [pack-conformance](../distribution/pack-conformance.md) — publish checks and the data card
- The pack manifest: [pack README](../../packages/bizsim-pack/README.md)
- Dev loop and isolation: [dev-loop](dev-loop.md), [dev-environment](dev-environment.md)
