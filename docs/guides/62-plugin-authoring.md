# 62 — Plugin authoring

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
  package.json          dsh.bundle.patch / peerDependencies / compatibility
  cordis.patch.yml      host-shared rows; new rows use `- insert:`
  presets/<role>/       preset.patch.yml + skills/
  workspace/            run scaffold: manual + templates (rename to scaffold/ pending)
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
- `dsh.client.inject` is informational; the client bundle still needs the right
  exports and loader wrapper.

## Install shapes

```sh
source dev/env.sh
pnpm dsh plugin --profile <p> add link:./packages/bizsim-pack   # dev
pnpm dsh plugin --profile <p> add file:./packages/bizsim-pack   # real copy
pnpm dsh plugin --profile <p> add file:<tarball>                # release
```

A release tarball is produced by `pnpm --dir packages/bizsim-pack pack`; it is
the first-class artifact. `bsim doctor --profile <p> --workspace <dir>` checks
the installed pack, the one-of-two Agent Teams layer, the workspace, and the
version before a first run.

Install the pack through the in-app **Plugins** page (local tarball or unpacked
absolute path) or, for web automation, `dsh plugin --profile <p> add <spec>`.
Then `bsim setup --profile bizsim --workspace <project>` records the project
whose `runs/` will hold every run bundle; it does not install again when the
pack is already a profile layer. The pack is not published to npm yet, but the
Plugins page accepts the local tarball/path. See
[66-standalone](66-standalone.md).

The `source dev/env.sh` prefix is not decorative: a bare `dsh plugin` call can
write the global home, which this repo forbids
([63-dev-environment](63-dev-environment.md)).

Validate on the Web surface; headless bypasses preset composition.

## See also

- [67-dsh-pack-conformance](67-dsh-pack-conformance.md) — publish checks and data planes

- The pack manifest: [pack README](../../packages/bizsim-pack/README.md)
- Dev loop and isolation: [60-dev-loop](60-dev-loop.md), [63-dev-environment](63-dev-environment.md)
