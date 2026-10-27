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
(`dsh-v0.2.1-rc.2`), a different project. Never compare it with this repo's
version.

## Current state

- The working tree is `0.1.6` (release candidate, untagged) with the FAQ 26
  data-model landing: a canonical data card, a default case root outside the
  DSH home, `bsim doctor --data`/`clean`, a portable present receipt, a
  per-profile setup registry, schema-based accept/migrate, and a session
  evidence adapter. Both package files agree on `0.1.6`; tag/cut when approved.
- Upgrade note: 0.1.6 changes new setups only for the case root (a sibling
  `BizSim/cases` directory); an existing setup record keeps its root. The setup
  file upgrades to a schema-2 per-profile registry on the next write. A
  same-schema case under a newer pack needs `bsim accept-pack <case>`; a
  different schema stays fail-closed until a pack with a real migration exists.
  `bsim migrate-case <old> <new>` only copies a supported case forward. A case without the new
  behavior digest keeps the full-digest comparison, so 0.1.5 cases are not
  rewritten.
- Previous note: 0.1.5 moved the default preset and Chinese locale from the
  bundle into dedicated setup. A 0.1.2 dedicated profile upgraded with
  `dsh plugin add` needs `bsim setup --profile-mode dedicated` to restore them;
  doctor reports `WARN profile-defaults` until then.
- Tag `0.1.1` is the current annotated release. Tag `0.1.0` is **defective**:
  it predates the distribution artifact (`bin`, `LICENSE`, icon/locale exports).
  Installing from that tag produces no `bsim` command. Do not use it.
- The pack is source-mode and private. npm publication is still a separate
  decision; the tarball is the release artifact.
- The manifest declares `engines.dsh: ">=0.2.1-rc.2 <0.3.0"`, `license`,
  `repository`, and a `bin` entry. `dsh.compatibility.dshReleases` is gone: DSH
  reads `engines.dsh` (or dsh peer ranges), not that field.
- `pnpm verify` includes the `pack-artifact` and `pack-install` gates;
  `pack-install` runs the same script as `pnpm run release:smoke` and also
  exercises `bsim setup`/`doctor` in a second temporary home. When a tag matches
  the current version, the `release` gate also checks that tag's pack manifest.

## Pre-release evidence (simulation first)

A release candidate needs the keyless faces plus two simulations. A simulation
proves the code path, not model behavior; label it as such.

| Behavior | Simulation | What it does not prove |
|---|---|---|
| Host `present` → `logs/present.jsonl` → `publish` | `tests/lib/host-publish.test.mjs` (real host `apply`, fake event bus) | a real model turn chose to call `present` |
| 0.1.5 → current case | `pnpm run release:upgrade-smoke -- --ref 8b58cda` (real historical pack) | a user's live deployment/upgrade |
| Linux | `.github/workflows/release-canary.yml` (`ubuntu-latest`: `pnpm verify` + `pnpm test`) | not run on this macOS host; CI is the evidence |
| Windows paths | optional `release:windows-canary` + non-blocking CI job | anything on Windows; not a release blocker |

Run the historical upgrade with the previous release ref, not a version
override, when the previous artifact is known:

```sh
pnpm run release:upgrade-smoke -- --ref <previous-release-ref>
```

The whole preflight is one command; it refuses a dirty tree and fail-fasts:

```sh
pnpm release:preflight --previous-ref <previous-release-ref>
# optional: --skip-coverage --with-windows --with-dist
```

`upgrade-smoke` now asserts the old case fails closed before `accept-pack`,
continues after it, and forks with `migrate-case`. The default 0.0.9 path is a
fast mechanic check; it is not a historical compatibility claim.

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
   pnpm release:tag-manifest X.Y.Z
   pnpm release:tag-smoke X.Y.Z
   pnpm verify
   ```

   `tag-manifest` catches a tag missing `bin`/client/license/icon/locale/engines;
   `tag-smoke` extracts the tag, packs it, installs it, and proves `bsim --help`
   mounts. The `pnpm verify` `release` gate checks the current-version tag's
   manifest when that tag exists.
7. Push the branch and the tag.
8. Create the GitHub Release from the tag. Notes: archive index +
   `README.md#status`.

## The handoff directory

```sh
pnpm export-dist
```

`_dist/` is the only handoff directory. It contains the current tarball
(ignored) and the generated `安装手册.md` (tracked; the only tracked file under
`_dist/`). The manual pins three rows: version, tarball name, and DSH baseline.
`pnpm verify` fails if any row drifts or if another `_dist/` file is tracked.
The date row is informational and is not gated.

## The artifact

```sh
pnpm --dir packages/bizsim-pack pack
# dsh-bizsim-pack-<version>.tgz
```

The `pack-artifact` gate runs `pnpm pack --dry-run --json` and rejects a missing
client/cockpit/HITL, a case/runtime path, a nested tarball, a stale filename, or
an untracked file under the declared surface. The expected set comes from
`git ls-files`; a dirty working tree cannot produce the release artifact.
`pack-install` / the clean-profile smoke installs the real tarball and then runs
the standalone setup path:

```sh
pnpm run release:smoke
```

It creates a temporary `DSH_HOME`, initializes a `web` profile, installs the
tarball (including `bsim setup --from-tarball`), and asserts the composed BizSim rows. It does not need a model and does
not bind a port. A real model turn is a separate controlled observation; it is
not claimed by the keyless smoke.

## If npm publication is approved later

1. Remove `"private": true`.
2. Add a `lib/` build (or explicitly publish source-mode with that limit in the
   README); the official DSH norm is a built `main`/`exports`.
3. Keep the same version, tag, and tarball contents.
4. Add a release record naming the registry and the exact package version.

Do not publish to npm as a side effect of this guide. The current decision is
tarball-first.

## Tag rules

- **Exact string.** `0.1.0` is correct; `v0.1.0` fails the release gate.
- **Annotated.** A lightweight tag warns.
- **Immutable.** Never move or delete a pushed tag; cut a new patch.
- **One commit.** The tag points at the commit whose two `package.json` files
  carry that version.

## What the gate checks

`checks/gates/release.mjs` (versions/tags) and `checks/gates/pack.mjs`
(manifest metadata, `engines.dsh`, files surface, presets/skills) plus
`checks/release/artifact.mjs` (tarball shape).

## See also

- [64-repo-hygiene.md](64-repo-hygiene.md) — what is tracked
- [66-standalone.md](66-standalone.md) — independent home/profile
- [evaluation.md](../evaluation.md) — L2 install evidence
- [OpenSpec archive index](../../openspec/changes/archive/INDEX.md)
