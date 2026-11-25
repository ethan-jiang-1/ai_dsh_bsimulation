# 65 — Release: one version, one tag, one tarball

> Read when: bumping a version, cutting a tag, or publishing the pack.

A release is one fact carried by four places: the pack version, the root mirror,
the git tag, and the tarball. They must agree.

| Carrier | Role | Rule |
|---|---|---|
| `packages/bizsim-pack/package.json` → `version` | **canonical** | the only version you edit |
| `package.json` → `version` | mirror | must equal the pack version |
| git tag | release name | exactly the same string, **no `v` prefix**, annotated |
| `dsh-bizsim-pack-<version>.tgz` | artifact | produced by `pnpm pack` from that commit |

`vendor/MANIFEST.json` → `tag` is the pinned **DSH host**
(`dsh-v0.2.1-rc.5`), a different project. Never compare it with this repo's
version.

## Handoff

A handoff is a **four-tuple**, not a directory: the commit, the tarball, its
SHA-256, and the tested host range. `pnpm handoff` prints it and refuses a tree
whose tracked record no longer describes the pack:

```sh
pnpm handoff          # human block; exit 1 when blocked
pnpm handoff --json   # the same verdict as data
```

It checks the artifact record, the manual rows, the cut-commit lag, the tarball
hash when the file is present, and `engines.dsh`. The tarball is gitignored, so
its absence is a warning, not a failure; a stale record is an error, because
that is the handoff a receiver cannot reproduce. The `release` gate keeps the
same verdict on every `pnpm verify`; this command exists so the receiver gets
the exact bytes and the two install commands without reading three files.

## Current state

Current status lives in [README#status](../../README.md#status); this section
records only the release facts that must agree with the tag and tarball.
Current install and lifecycle facts are owned by
[README#install](../../README.md#install-in-five-minutes) and
[68-distribution](68-distribution.md).

- The last tagged release is `0.5.5`; its tag points at the release commit and
  that release's artifact record is frozen. The working cut is `0.5.6`
  (untagged): both package files agree on `0.5.6`, `_dist/` is rebuilt from the
  re-cut commit named by `checks/release/artifact-manifest.json`, and the
  tag/manifest identity check runs only when a tag names the current version. An untagged cut is not a release; it becomes one only
  through "Cutting a release". `0.5.4` is the previous release: its
  artifact record is the one recorded at that tag and is never re-cut. `0.5.2`,
  `0.5.1`, and `0.5.0` are historical tags; `0.5.2` predates the v9+ handoff fix,
  `0.5.1` predates the upgrade-smoke fix, and `0.5.0` predates the docs/tag
  correction; none is the current release.
  `pnpm release:tag-manifest 0.5.5 --at-head` refuses a current-version tag
  that is not HEAD. After the push that rule has done its job; without
  `--at-head` the same check accepts a released tag that is an ancestor of
  HEAD, because later commits are normal. `0.4.0` is superseded before publication:
  31 commits landed after that tag, including a new `run-protocol` requirement,
  so publishing it as `0.4.0` would have made the npm version and the git tag
  describe different trees. This is the distribution correction: one pack, one
  named `bizsim` profile, and the user's project as the workspace; runs live at
  `<workspace>/runs/case-<slug>/`. A Lead session is created on the project
  workspace (`header.cwd`) and bound to the run as its effective working
  directory. Both package files agree on `0.5.6`; the last tag is `0.5.5`, and
  the next release tags `0.5.6` in the same commit as its artifact record.
- Compatibility: `BSIM_CASES`, the setup/data-root `--data`, and `casesRoot` are
  removed. A legacy setup record fails with a migration message; an old case root
  is not discovered. Rerun `bsim setup --workspace <project>` and copy each old
  run in with `bsim adopt <old-case> --workspace <project>` (copy by default;
  `--move` is explicit). A cwd-is-run session no longer passes the trace gate:
  open a new session on the project and bind the run. A same-schema run under a
  newer pack needs `bsim accept-pack <run>`; a different schema stays fail-closed
  until a pack with a real migration exists. `bsim setup` no longer installs or
  writes profile rows; a 0.3.x profile is cleaned once with
  `bsim uninstall --legacy-rows`.
- Install goes through the in-app **Plugins** page (local tarball/absolute path)
  or CLI `dsh plugin --profile <p> add <spec>` (web automation). The pack is not
  published to npm yet, so the package-name form is not available; the local
  tarball path is. `bsim setup --profile bizsim --workspace <project>` records
  only the deployment (workspace, port, pack identity, start command). It never
  installs the pack and never writes a profile row or patch; it **may** create the
  bare web profile when missing, and it refuses before writing when the pack is
  not a profile layer.
- The pack is source-mode and publish-clean: no `private`, no `bin`, an `author`,
  `keywords`, and a bounded engine range. npm publication is still a separate
  decision; the tarball is the release artifact. The distribution around it is
  described in [68-distribution](68-distribution.md).
- Historical notes (pre-0.4.0): 0.1.5 moved the default preset and Chinese
  locale from the bundle into dedicated setup; 0.4.0 removes those writes again
  and leaves the settings to the user. Tag `0.1.1` was the latest annotated
  release then; tag `0.1.0` is **defective** (it predates the release artifact,
  so a tag install produces no `bsim` command). Do not use it.
- The manifest declares `engines.dsh: ">=0.2.1-rc.5 <0.3.0"` (tested range),
  `license`, `repository`, and no `bin`. `dsh.compatibility.dshReleases` is gone:
  DSH reads `engines.dsh` (or dsh peer ranges), not that field.
- `pnpm verify` includes the `pack-artifact` and `pack-install` gates;
  `pack-install` runs `profile-smoke.mjs` (the first half of `pnpm run
  release:smoke`) and also
  exercises `bsim setup`/`doctor` in a second temporary home. When a tag matches
  the current version, the `release` gate also checks that tag's pack manifest
  and the artifact digest recorded at that tag.
  On a fresh clone without the vendored Web build, set
  `DSH_BIN="$(type -P dsh)"` for `pnpm verify`; the boot uses that installed
  pinned host, or run `pnpm vendor:build` first.

## Pre-release evidence (simulation first)

A release candidate needs the keyless faces plus two simulations. A simulation
proves the code path, not model behavior; label it as such.

| Behavior | Simulation | What it does not prove |
|---|---|---|
| Host `present` → `logs/present.jsonl` → `publish` | `tests/lib/host/host-publish.spec.mjs` (real host `apply`, fake event bus) | a real model turn chose to call `present` |
| previous release → current run | `pnpm run release:upgrade-smoke -- --ref <previous-release-ref>` (real historical pack) | a user's live deployment/upgrade |
| Linux | `.github/workflows/release-canary.yml` (`ubuntu-latest`: `pnpm verify` + `pnpm test`) | not run on this macOS host; CI is the evidence |
| Windows paths | optional `release:windows-canary` + non-blocking CI job | anything on Windows; not a release blocker |

A pre-workspace release (`0.1.x`) puts its cases directly under `cases/`, which the
current contract classifies as a run **set** and refuses as a workspace. The
upgrade smoke therefore points `doctor` and `init` at a project directory for that
branch: asserting PASS on the old run set would be asserting that the refusal does
not work. A real 0.1.x user migrates with `bsim adopt <old case> --workspace
<project>`.

Run the historical upgrade with the previous release ref, not a version
override, when the previous artifact is known:

```sh
pnpm run release:upgrade-smoke -- --ref <previous-release-ref>
```

The whole preflight is one command; it refuses a dirty tree and fail-fasts. It
runs `test:coverage` by default (the same suite plus the floors); with
`--skip-coverage` it runs `test` instead:

```sh
pnpm release:preflight --previous-ref <previous-release-ref>
# optional: --skip-coverage --with-windows --with-dist
```

`upgrade-smoke` asserts the old run fails closed before `accept-pack`,
continues after it, and forks with `migrate-case`. A default ref is a fast
mechanic check; it is not a historical compatibility claim.

## Cutting a release

1. Pick the number (semver; the pack is the publish unit).
2. Bump **both** `package.json` versions to the same string in one commit.
3. Run `pnpm release:preflight --previous-ref <previous-release-ref>`. The
   optional Windows canary is non-blocking (`--with-windows`); Linux is the
   `ubuntu-latest` CI job.
4. Commit as `Release X.Y.Z`.
5. Tag the release commit: `git tag -a X.Y.Z -m "BizSim on DSH X.Y.Z"`.
6. **Before pushing**, verify the tag is an installable artifact, not just a
   version string:

   ```sh
   pnpm release:tag-manifest X.Y.Z --at-head
   pnpm release:tag-smoke X.Y.Z
   pnpm verify
   ```

   `tag-manifest --at-head` catches a tag whose manifest drifts (version,
   absence of `bin`, `dsh.bundle.patch`, `./client`, license, icon, locale,
   engines), the artifact digest the tag records, and refuses a current-version
   tag that is not HEAD; `tag-smoke`
   extracts the tag, packs it, installs it, and proves `bsim --help` mounts. The
   `pnpm verify` `release` gate checks the current-version tag's manifest when
   that tag exists; it does not require the tag to be HEAD.
7. Push the branch and the tag.
8. Create the GitHub Release from the tag. Notes: archive index +
   `README.md#status`.

## The handoff directory

```sh
pnpm export-dist
```

`_dist/` is the only handoff directory. It contains the current tarball
(ignored) and the generated `安装手册.md` (tracked; the only tracked file under
`_dist/`). The manual pins four rows: version, tarball name, the tarball's
SHA-256, and the DSH baseline. `pnpm verify` fails if any row drifts, if the
digest does not describe the tarball beside it, or if another `_dist/` file is
tracked. The date row is informational and is not gated.

`pnpm export-dist` refuses a dirty working tree so a same-version tarball cannot
silently describe an uncommitted tree; `--allow-dirty` exists only for a local
probe and is not a release path. It also refuses to re-cut a version whose tag
already records a different digest — a released version is not a moving target,
so bump the version and cut a new tag instead. The tag check runs before
`_dist/` is touched, so a refused re-cut leaves the existing tarball in place
instead of deleting the only handoff artifact. It writes the tracked
`checks/release/artifact-manifest.json` (name, version, tarball, bytes, SHA-256,
baseline, and the HEAD commit the artifact was cut from). The manifest is a
check, not a fourth release carrier: it lets a
clean clone verify the manual's digest without the gitignored tarball, while a
checkout that has the tarball still hashes it against the same manifest. The
commit row is the clean-clone lag gate: the tarball is gitignored, so a clone
cannot hash anything — instead the `release` gate diffs the pack source against
the recorded cut commit and fails a record whose pack source has moved past it,
because the tracked SHA-256 then describes a stale tree. Re-run
`pnpm export-dist` to re-cut the record; records from before the commit field
are skipped, not failed.

Every value a release can change is rendered from
`tools/release/manual-facts.mjs`: the package name, version, tarball, engine
range, baseline, digest, profile name, and port. Prose stays in the template;
changing a fact is one edit, and `tests/checks/release/manual-facts.test.mjs` fails when
the tracked manual stops repeating it. The artifact manifest is generated from
the same pack by `checks/release/artifact-manifest.mjs`.

## The artifact

```sh
pnpm --dir packages/bizsim-pack pack
# dsh-bizsim-pack-<version>.tgz
```

The `pack-artifact` gate runs `pnpm pack --dry-run --json` and rejects a missing
client/cockpit/HITL, a run/runtime path, a nested tarball, a stale filename, or
an untracked file under the declared surface. The tarball also carries
`CHANGELOG.md`: the upgrade notes a person reads before reinstalling. The
expected set comes from `git ls-files`; a modified tracked file still counts as
tracked, so the clean-tree rule is enforced by `export-dist`'s separate dirty
check, not by `pack-artifact` alone.
`pack-install` / the clean-profile smoke installs the real tarball and then runs
the standalone setup path:

```sh
pnpm run release:smoke
```

It creates a temporary `DSH_HOME` and `bizsim` profile, installs the tarball
through the native plugin-add path (`file:<tarball>`), then runs the plain
`bsim setup --workspace <project>` record path and asserts the composed BizSim
rows. It also runs two writers against one installed run with a dead lock and
asserts exactly one owner; `tag-smoke` repeats that against the extracted tag. It does not need a model and does not bind a port. A real
model turn is a separate controlled observation; it is not claimed by the
keyless smoke.

## Publishing (the artifact is ready; the publish is a human step)

Release/GA acceptance requires the L4 human walkthrough (T-023) signed by a
named human (D114). R&D acceptance is L0-L3 and does not require a per-evaluation
signature; an operator or agent cannot sign the release gate.

The manifest is publish-clean: no `private`, an `author`, `keywords`, a
user-facing `description`, **no `bin`** (the data CLI is invoked by its path), and `engines.dsh` stating a
**tested range** (`>=0.2.1-rc.5 <0.3.0`): rc.5 already enforces engines, and a
floor-only range would admit 0.3+ hosts the pack never ran. A vendor bump is a
pack compatibility event; widen the ceiling only after the new host is tested.

1. Publish the reviewed tarball: `npm publish _dist/<tarball>` (needs registry
   credentials; nothing else in this repo does it).
2. Generate the market index for that exact version and commit it with the
   release:

   ```sh
   pnpm market:index --published-at <unix-seconds>   # writes ./market-index.json
   ```

   The generator copies `engines.dsh` unchanged, emits `name@version` as the
   install target, and carries the inline icon plus the declared
   category/labels/sort keys. `tests/checks/release/market-index.test.mjs` runs the
   pinned host's own `parseMarketIndex` over the generated document, and
   `pnpm verify` refuses a committed index whose version or engine range no
   longer matches the manifest (an absent file is accepted until the first
   publish).
3. Host the JSON as a static file and point DSH at it (Discover → index URL, or
   `pluginMarket.setIndexes`). The index is metadata only; DSH installs
   `name@version` from the registry.

Keep the version, tag, and tarball identical across all three. `_dist/` stays the
offline channel after publication; the registry becomes the main path.

## Tag rules

- **Exact string.** `X.Y.Z` is correct; `vX.Y.Z` fails the release gate (the tag
  is always the current `packages/bizsim-pack/package.json` version, no `v`).
- **Annotated.** A lightweight tag warns.
- **Immutable.** Never move or delete a pushed tag; cut a new patch.
- **One commit.** The tag points at the commit whose two `package.json` files
  carry that version.

## What the gate checks

`checks/gates/release.mjs` (versions/tags/manual) and `checks/gates/pack.mjs`
(manifest metadata, `engines.dsh`, files surface, presets/skills) plus
`checks/release/artifact.mjs` (tarball shape),
`checks/release/artifact-manifest.mjs` (manual/manifest/tarball agreement),
`checks/release/tag-artifact.mjs` (the current version's tag and the working tree
record the same artifact), and
`tools/release/dirty-guard.mjs` (the `export-dist` preflight).

## See also

- [64-repo-hygiene.md](64-repo-hygiene.md) — what is tracked
- [66-standalone.md](66-standalone.md) — independent home/profile
- [evaluation.md](../evaluation.md) — L2 install evidence
- [OpenSpec archive index](../../openspec/changes/archive/INDEX.md)
