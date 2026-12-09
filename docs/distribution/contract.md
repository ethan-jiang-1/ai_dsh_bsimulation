# Distribution: six axes, one delivery

> Read when: you publish the pack, change where it installs, starts, stores data,
> or is uninstalled. This page is the distribution contract. [pack-conformance](pack-conformance.md)
> is the narrower plugin-publish contract; when they disagree, this page owns the
> delivery decision and [openspec/specs/platform/distribution](../../openspec/specs/platform/distribution/spec.md)
> owns the behavior.

A **distribution** (发行版) is a Harness composition delivered to another person:
the bundle, the profile that starts it, the runtime it needs, the app surface it
exposes, the Harness home policy, and its install/upgrade/uninstall lifecycle.
The pack is the only thing we publish; the distribution is the promise around
it. A single plugin is not a distribution, and a profile is not a release
artifact.

## The six axes

Every axis has one owner. **Complete** means all six have an owner; **controllable**
means changing any one of them does not require forking DSH.

| Axis | Owner | What this distribution decides | DSH mechanism | Read-back | Symptom when missing |
|---|---|---|---|---|---|
| Runtime | user | DSH is provided by the user (npm global, Desktop, wheel, or source tree); we declare a **tested range** (floor + ceiling) | `engines.dsh`; install refuses before writing dependencies | `dsh --version`; the `engines.dsh` row in `package.json`; `dsh plugin add` refusal | A user installs a host we never ran, or a newer minor is refused by design |
| Profile | user | a custom named profile `bizsim`, created once from the shipped `web` template; `desktop` is reserved and never touched | `dsh --profile <p> --from-default-profile web`; `dsh.profile.bundles` | `$DSH_HOME/profiles/bizsim/package.json` → `dsh.profile.bundles`; `--dump-config` | The pack is installed into a profile that never starts the Web surface |
| Patch layer | distributor | our bundle patches carry only the rows this product adds; defaults live in the bundle patch; the user's profile/home/CLI layers win | ordered bundle patches → profile patch → home patch → `--patch`; a patch replaces the whole `config` | `dsh --profile bizsim --dump-config`; a bare `- id` that misses shows `entry "…" not found` | New rows silently never mount (`- id` is an override target, not an insert) |
| App surface | distributor | Web only; the client plugin is mounted by the enabled host row; Desktop is out of scope | profile selects `web`; `dsh.client` + `exports["./client"]` | the launcher prints the `dsh web:` URL; startup stderr has no `did not activate` | The package installs but the page has no BizSim surface |
| Harness home and data | distributor | runs live in the user's project (`<workspace>/runs/`); DSH owns sessions, profiles and the home; we own the optional deployment record | `<workspace>/runs/`; `$DSH_HOME/sessions`; `$DSH_HOME/bizsim/setup.json` | the data card ([data-and-storage](../architecture/data-and-storage.md)) and `bsim doctor --data`, row by row | A user uninstalls and expects the data to be gone, or the product writes into DSH-owned roots |
| Lifecycle | user + distributor | install through the in-app Plugins page or `dsh plugin`; restart after a membership change; DSH rolls a rejected add back itself (it restores the manifest and lockfile), we add no rollback of our own; uninstall removes the package, data stays | Plugins page / `plugin_manager` / `dsh plugin`; `dsh plugin remove` | three install states: command exit 0 → dependency written → bundle in `dsh.profile.bundles`; then `--dump-config` has the row and a real start has no activation error | The docs say "installed" when only the dependency was written, or claim a rollback story the host already owns |

## What the distributor owns, and what it does not

| Owns | Does not own |
|---|---|
| the bundle, its patches, its client and presets | the `dsh` runtime or its launcher |
| defaults shipped in the bundle patch | the user's profile patch or settings |
| the install, upgrade and uninstall **documentation** | the install channel (`plugin_manager`, `dsh plugin`) |
| the data it creates, and the statement of what survives uninstall | DSH session history, workspace registration, browser state |
| the optional deployment record `$DSH_HOME/bizsim/setup.json` | a second updater or a second profile writer |

The product's data CLI (`bsim`) is an **operator tool**, not a launch entry and
not an install channel. It reads and writes the run set under the user's
project; it never starts a server and never installs the pack. Its one
profile-patch write is the documented `bsim uninstall --legacy-rows` cleanup of
the retired 0.3.x rows. It may create the bare web profile when it is missing. `bsim start` is a thin bootstrap: it resolves the workspace, sets
`BSIM_WORKSPACE`, and spawns `dsh --profile bizsim` (forwarding signals and exit status). The only supported launch
is the named profile.

## The supported path

```sh
# 1. profile: once, from the shipped template (it boots; add --dump-config to
#    create it without launching)
dsh --profile bizsim --from-default-profile web --dump-config

# 2. install: the in-app Plugins page (web and Desktop use the same sentence),
#    or the native plugin-add command for a web profile:
#    dsh plugin --profile <p> add <spec>
#    Exact commands: README#install-in-five-minutes (local tarball; registry after publish)

# 3. restart the profile, then verify the row, not just the exit code
dsh --profile bizsim --dump-config        # contains the BizSim rows
dsh --profile bizsim --port 3132           # boot; no `did not activate`

# 4. upgrade: stop, install the new artifact, start; rollback = reinstall the old one
#    (if an old local tarball recorded as `file:` was deleted and `add` hits ENOENT, run `remove` then `add <new.tgz>`)
# 5. uninstall: remove the package; the run data stays
dsh plugin --profile bizsim remove dsh-bizsim-pack
```

The package declares no `bin` field: the data CLI is invoked by its path inside
the installed pack, never as a PATH entry.

`bsim setup --profile bizsim --workspace <project>` is **optional**: it records
which project a profile points at and where the pack is installed, and prints the
launch command. It ensures the profile exists (creating a bare web profile when
missing), refuses to run before the pack is a profile layer, and never installs
the pack or writes a profile row/patch.

The root README carries the shortest user path; the generated
[`_dist/安装手册.md`](../../_dist/安装手册.md) is the complete install and usage
contract; this page owns the six-axis delivery contract.

## Deliberate deviations

These are choices, not drift. Each names the failure it prevents and the
condition that retires it.

| Deviation | Instead of | Why | Retires when |
|---|---|---|---|
| `bsim` data CLI ships in the bundle and runs from the pack directory | a pure bundle with no command | the product's state writer, gates and export must run without a model turn and outside the Host process | the Host exposes the same operations as services/tools |
| `bsim start` thin bootstrap | telling users to type `dsh --profile bizsim` | it resolves the workspace and sets `BSIM_WORKSPACE`; it spawns native `dsh` and writes no state | the client reads the workspace from DSH config without a bootstrap |
| `$DSH_HOME/bizsim/setup.json` | profile config only | the CLI runs outside the Host process, so `ctx.storageDomain` is unreachable; the record must be a plain file | DSH offers an out-of-process state API |
| five private DSH-format adapters ([pack-conformance §4](pack-conformance.md#4-deliberate-exceptions)) | Host services | the CLI has no in-process access to session persistence, profile patch, home resolution, or atomic append, and `credentials-local` exposes no cross-home key enumeration | DSH offers out-of-process read/write surfaces and cross-home credential enumeration |

## Boundaries

- A profile is a composition, not an isolation boundary; the same `$DSH_HOME`
  shares sessions, the workspace registry and credentials across profiles.
- We do not fork, patch, or cherry-pick DSH. A decision that requires editing `vendor/dsh` is a host
  feature request recorded in `_backlog/issues/`, not a distribution decision.
- We do not ship a Desktop app, a second launcher, a second installer, or a
  second updater.
- Distribution behavior is verified against the pinned `dsh-v0.2.2-rc.5` host (`vendor/MANIFEST.json`, including `reviewedUpgradeGuides` checked by `pnpm verify`); any adjustment to `vendor/dsh` requires an explicit, deterministic human instruction (`class: protected`) and may proceed **only** via clean upstream sync.

## See also

- [pack-conformance](pack-conformance.md) — the publish contract (one form, six checks)
- [release](release.md) — version, tag, tarball, preflight
- [standalone](standalone.md) — an own-home deployment of the same distribution
- [plugin-authoring](../engineering/plugin-authoring.md) — bundle, patch and preset rules
- [data-and-storage](../architecture/data-and-storage.md) — the per-fact data card
- [glossary](../glossary.md) — the terminology ledger
