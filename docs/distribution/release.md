# Release: one version, one tag, one tarball

> Read when: bumping a version, cutting a tag, or publishing the pack.

A release is one fact carried by four places: the pack version, the root mirror,
the git tag, and the tarball. They must agree.

| Carrier | Role | Rule |
|---|---|---|
| `packages/bizsim-pack/package.json` → `version` | **canonical** | the only version you edit |
| `package.json` → `version` | mirror | must equal the pack version |
| git tag | release name | exactly the same string, **no `v` prefix**, annotated |
| `dsh-bizsim-pack-<version>.tgz` | artifact | produced by `pnpm --dir packages/bizsim-pack pack` from that commit |

`vendor/MANIFEST.json` → `tag` is the pinned **DSH host**
(`dsh-v0.3.0-rc.4`), a different project. Never compare it with this repo's
version.

## Handoff

A handoff is a **four-tuple plus one record**, not a directory: the commit, the
tarball, its SHA-256, the tested host range, and the real-page evidence record.
`pnpm handoff` prints them and refuses a tree whose tracked record no longer
describes the pack:

```sh
pnpm handoff          # human block; exit 1 when blocked
pnpm handoff --json   # the same verdict as data
```

It checks the artifact record, the manual rows, the cut-commit lag, the tarball
hash when the file is present, `engines.dsh`, and the page evidence. The evidence
lives at `runtime/reports/e2e/page-evidence.json` (gitignored, written by
`pnpm test:page:dsh`): schema version, pinned host baseline, the observed `dsh --version`,
the source commit and clean pack-tree state, the UI content digest of the client
sources plus client-imported shared TS, locale, and icon, every probe check, and timestamps. Current records are bound
to that UI digest, so a docs/archive commit that moves HEAD does not expire them
while a changed client UI does; older v2 records without the digest are still read
and keep their source-commit binding. `pnpm release:page-evidence` validates it
standalone; a missing, failed, stale
(older than 14 days), wrong-baseline, wrong-observed-version, changed-UI-digest
(or legacy wrong-source-commit), or dirty-pack record blocks the handoff and names
the collecting command. The tarball is gitignored, so
its absence is a warning, not a failure; a stale record is an error, because
that is the handoff a receiver cannot reproduce. The `release` gate keeps the
tarball half of this verdict on every `pnpm verify`; page evidence is a
release-act input only (it lives under the gitignored `runtime/`). This command
exists so the receiver gets the exact bytes and the two install commands
without reading three files.

## Current state

Current status lives in [README#status](../../README.md#status); this section
records only the release facts that must agree with the tag and tarball.
Current install and lifecycle facts are owned by
[README#install](../../README.md#install-in-five-minutes) and
[distribution/contract](contract.md).

- **Tag vs previous:** the generated block below; both `package.json` files
  declare the current version, and `_dist/` is built from the cut commit named by
  `checks/release/artifact-manifest.json`; the release tag carries that cut, and a
  later re-cut needs a new version.

<!-- release-status:start -->
`0.7.5` is the tagged release; `0.7.4` was the previous release.
<!-- release-status:end --> `pnpm release:tag-manifest <ver> --at-head`
  enforces that a release tag sits at HEAD at cut time (without `--at-head`, an
  ancestor tag passes after release).
- **Compatibility:** `BSIM_CASES`, `--data`, and `casesRoot` were removed in
  `0.3.0`; migrate old runs with `bsim adopt <old-case> --workspace <project>`.
  A cwd-is-run session fails the trace gate (open a session on the project and
  bind the run). A same-schema run under a newer pack needs
  `bsim accept-pack <run>`; different schemas stay fail-closed until a real
  migration exists.
- **Install & publish:** install goes through the in-app **Plugins** page (local
  tarball path) or `dsh plugin --profile <p> add <spec>`; npm publication is
  pending. `bsim setup` only records the deployment after the pack is already a
  profile layer. The manifest declares `engines.dsh: ">=0.3.0-rc.4 <0.4.0-0"`,
  `license`, `repository`, and no `bin`.
- **Gates:** `pnpm verify` runs `pack-artifact` and `pack-install` (`profile-smoke.ts`
  + standalone setup/doctor). On a fresh clone without the vendored Web build,
  `pack-install` auto-discovers an installed `dsh` on `PATH` (or set `DSH_BIN=/path/to/dsh`); run `pnpm vendor:build` for typecheck/lint/tests and `pnpm build:pack` for the pack gates.

## Pre-release evidence (simulation first)

A release candidate needs the keyless faces plus two simulations. A simulation
proves the code path, not model behavior; label it as such.

| Behavior | Simulation | What it does not prove |
|---|---|---|
| Host `present` → `logs/present.jsonl` → `publish` | `tests/lib/host/host-publish.spec.ts` (real host `apply`, fake event bus) | a real model turn chose to call `present` |
| previous release → current run | `pnpm run release:upgrade-smoke -- --ref <previous-release-ref>` (real historical pack) | a user's live deployment/upgrade |
| CI (macOS) | `.github/workflows/release-canary.yml` (`macos-latest`: `pnpm verify` + `pnpm test`) | the Windows canary stays optional; no Linux runner is provisioned |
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

The whole preflight is one command; it refuses a dirty tree and fail-fasts,
starting with the page-evidence verdict. It runs the release facts only —
page-evidence, verify --strict-warnings --strict-release, export-dist -- --check,
openspec:audit, release:home-canary and the two upgrade-smoke runs. The full
matrix (test, client:whole, mutants, dsh-page) is CI's job on the same tree:

```sh
pnpm release:preflight --previous-ref <previous-release-ref>
# optional: --with-windows
```

`upgrade-smoke` asserts the old run fails closed before `accept-pack`,
continues after it, and forks with `migrate-case`. A default ref is a fast
mechanic check; it is not a historical compatibility claim.

## Cutting a release

1. Pick the number (semver; the pack is the publish unit).
2. Bump **both** `package.json` versions to the same string in one commit, with
   the CHANGELOG section, the snapshot expectations, and the `release:status`
   block (`pnpm release:status` regenerates README.md, README.en.md and this
   file).
3. `pnpm export-dist` cuts the artifact from the clean tree (it rebuilds the
   pack with a clean declaration program) and records
   `checks/release/artifact-manifest.json` + `_dist/安装手册.md`; commit them
   as `Release X.Y.Z: cut the artifact`.
4. If the pack digest changed, re-record the mutation baseline
   (`pnpm test:mutants --record-baseline`) and commit it.
5. Tag the release commit: `git tag -a X.Y.Z -m "BizSim on DSH X.Y.Z"`.
6. Run the release facts — they do not re-run CI's full matrix:

   ```sh
   pnpm release:preflight --previous-ref <previous-release-ref>
   pnpm release:tag-manifest X.Y.Z --at-head
   pnpm release:tag-smoke X.Y.Z
   pnpm verify
   ```

   `tag-manifest --at-head` catches a tag whose manifest drifts (version,
   absence of `bin`, `dsh.bundle.patch`, `./client`, license, icon, locale,
   engines), the artifact digest the tag records, and refuses a current-version
   tag that is not HEAD; `tag-smoke` extracts the tag, packs it, installs it,
   and proves `bsim --help` mounts.
7. Push the branch and the tag. The tag push runs the release-canary CI
   (verify --strict-warnings, test, client:whole, mutants, dsh-page,
   export-dist --check), which is the full proof for the same tree.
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
`tools/release/manual-facts.ts`: the package name, version, tarball, engine
range, baseline, digest, profile name, and port. Prose stays in the template;
changing a fact is one edit, and `tests/checks/release/manual-facts.test.ts` fails when
the tracked manual stops repeating it. The artifact manifest is generated from
the same pack by `checks/release/artifact-manifest.ts`.

## The artifact

```sh
pnpm --dir packages/bizsim-pack pack
# dsh-bizsim-pack-<version>.tgz
pnpm export-dist -- --check   # reproduce the cut bytes in a temp dir; writes nothing tracked
```

`--check` builds the pack, packs to a temporary directory, and compares the
result field by field with the tag's recorded artifact (name, version, tarball,
bytes, SHA-256, host baseline). It never rewrites `_dist/` or
`checks/release/artifact-manifest.json`, so it is safe on a clean checkout and
runs in CI after `pnpm build:pack`. An untagged version has no tag record: the
check then prints a warning and compares only the tracked record, so a version
bump stays green until the tag exists.

The `pack-artifact` gate runs `pnpm pack --dry-run --json` and rejects a missing
client/cockpit/HITL, a run/runtime path, a nested tarball, a stale filename, or
an untracked file under the declared surface. The tarball also carries
`CHANGELOG.md` lives in the repository, not in the tarball: the release gate refuses a
dated record as a runtime carrier, so the upgrade notes are read from the repo (or this
manual's version section) before reinstalling. The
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
named human ([R-054](../../openspec/rejected/repo.md#r-054)). R&D acceptance is L0-L3 and does not require a per-evaluation
signature; an operator or agent cannot sign the release gate.

The manifest is publish-clean: no `private`, an `author`, `keywords`, a
user-facing `description`, **no `bin`** (the data CLI is invoked by its path), and `engines.dsh` stating a
**tested range** (`>=0.3.0-rc.4 <0.4.0-0`): rc.5 already enforces engines, and a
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
   category/labels/sort keys. `tests/checks/release/market-index.test.ts` runs the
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

`checks/gates/release.ts` (versions/tags/manual) and `checks/gates/pack.ts`
(manifest metadata, `engines.dsh`, files surface, presets/skills) plus
`checks/release/artifact.ts` (tarball shape),
`checks/release/artifact-manifest.ts` (manual/manifest/tarball agreement),
`checks/release/tag-artifact.ts` (the current version's tag and the working tree
record the same artifact), and
`tools/release/dirty-guard.ts` (the `export-dist` preflight).

## See also

- [repo-hygiene](../engineering/repo-hygiene.md) — what is tracked
- [standalone](standalone.md) — independent home/profile
- [evaluation](../engineering/evaluation.md) — L2 install evidence
- [OpenSpec archive index](../../openspec/changes/archive/INDEX.md)
