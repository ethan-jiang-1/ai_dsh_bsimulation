# distribution Specification

## Purpose
Define the pack's release artifact, its host compatibility, and the install
surface that lets another person reproduce a DSH profile from one artifact.

## Requirements

### Requirement: The pack manifest declares host compatibility and publish metadata

The pack SHALL declare `engines.dsh` as its only host compatibility range, plus
`license`, `repository`, and a `files` surface that includes the client, cockpit,
HITL host half, presets, scaffold, scripts, and `cordis.patch.yml`. It SHALL NOT
declare `dsh.compatibility.dshReleases` as a second compatibility source.

#### Scenario: A release manifest

- **WHEN** the pack manifest is read
- **THEN** `engines.dsh` includes the pinned `0.2.1-rc.5` release, `license` and
  `repository` are present, and the declared files cover the runtime surface

#### Scenario: A second compatibility source

- **WHEN** the manifest still declares `dsh.compatibility.dshReleases`
- **THEN** `pnpm verify` fails naming the field, because the host does not read it

#### Scenario: A missing metadata field

- **WHEN** `license`, `repository`, or `engines.dsh` is removed
- **THEN** `pnpm verify` fails naming the missing field

### Requirement: The release artifact is reproducible and data-free

`pnpm pack` SHALL produce one tarball whose file list is the declared surface: it SHALL
NOT contain case data, `runs/`, `runtime/`, `node_modules`, another tarball, an undeclared
top-level file, a client build input other than the bundle, a dated `CHANGELOG.md`, or a
packed document naming the repository by a checkout path, and SHALL contain the prebuilt
client, the cockpit/HITL host half, every preset skill, and the run templates.

#### Scenario: A current artifact

- **WHEN** the release checker packs the current tree
- **THEN** it finds `src/client/client.js`, `src/cockpit/routes.mjs`,
  `src/hitl/answers.mjs`, `presets/lead/skills/*`, and
  `scaffold/templates/run/state.json`

#### Scenario: Case residue

- **WHEN** a staged copy contains `runs/case-x/state.json` or a stale `.tgz`
- **THEN** the release checker fails naming the residue

#### Scenario: A missing client

- **WHEN** `src/client/client.js` is removed from the staged tree
- **THEN** the release checker fails instead of reporting a valid artifact

#### Scenario: A client build input

- **WHEN** the pack ships a `src/client/*.mjs` module other than `client.js`, or a
  `CHANGELOG.md`
- **THEN** the release checker fails naming the build input or the dated record

#### Scenario: A packed repository path

- **WHEN** a document inside the tarball names `docs/`, `tests/`, `tools/`, `checks/`,
  `_backlog/`, `packages/`, `runtime/`, `vendor/`, or `snapshots/`
- **THEN** the release checker fails naming the document and the path, because a shipped
  document addresses an installed reader

### Requirement: A clean profile installs the release artifact

A keyless smoke SHALL create a temporary `DSH_HOME`, initialize a `web` profile,
install the tarball with `dsh plugin --profile <p> add file:<tarball>`, and SHALL
assert that `--dump-config` contains the BizSim preset rows and
`bizsim-hitl-answerer`, and does not contain `agent-team` or `tool-agent-team`.
It SHALL NOT write the global home or bind a product port.

#### Scenario: Fresh install

- **WHEN** the smoke runs against a new temporary home and profile
- **THEN** the composed config contains the BizSim rows and the install exits 0

#### Scenario: Missing row

- **WHEN** the pack's patch omits `bizsim-hitl-answerer`
- **THEN** the smoke fails naming the missing row

#### Scenario: A stale team row

- **WHEN** the composed config still contains `agent-team` or `tool-agent-team`
- **THEN** the smoke fails naming the stale row

#### Scenario: Global home

- **WHEN** the smoke would resolve `DSH_HOME` to the user's `~/.dsh`
- **THEN** it refuses before installing

### Requirement: The repository exposes one generated handoff directory

`_dist/` SHALL hold the generated tarball (ignored) and `安装手册.md` (tracked,
the only tracked file). `pnpm export-dist` SHALL generate the manual from the
manifest with the distribution, install surfaces (Plugins page with a local
tarball/path; CLI web-only; package name after publication; setup configures an
installed profile), workspace, run bundle, data card, and upgrade/uninstall. Its
version, package name, and host baseline SHALL match the manifest and vendor pin.

#### Scenario: A fresh export

- **WHEN** `pnpm export-dist` runs
- **THEN** `_dist/` holds one tarball and one manual whose first rows match the
  manifest and the pinned host

#### Scenario: A drifted manual

- **WHEN** the manual's version, package name, or baseline disagrees with the
  manifest or the vendor pin
- **THEN** `pnpm verify` fails and names the row to regenerate

#### Scenario: An extra tracked file

- **WHEN** any file other than `安装手册.md` is tracked under `_dist/`
- **THEN** the release gate fails

#### Scenario: Missing manual

- **WHEN** `_dist/安装手册.md` is absent
- **THEN** the release gate fails and asks for `pnpm export-dist`

### Requirement: Pack identity records behavior and assets separately

`packIdentity` SHALL expose the full `digest` plus a `behaviorDigest` over `package.json`,
`cordis.patch.yml`, `presets/`, `src/`, and `scripts/`, and an `assetsDigest` over
`scaffold/`. The digests SHALL cover only files the artifact ships (`package.json#files`,
dot-named entries included); an excluded file SHALL NOT move a digest. A `scaffold/`
change SHALL move the assets and full digests but not the behavior digest; a `presets/`,
`src/`, or `scripts/` change SHALL move the behavior digest.

#### Scenario: A workspace-only change

- **WHEN** a file under `scaffold/` changes
- **THEN** `digest` and `assetsDigest` move and `behaviorDigest` does not

#### Scenario: A behavior change

- **WHEN** a skill under `presets/` changes
- **THEN** `behaviorDigest` and `digest` move

#### Scenario: A build input the artifact excludes

- **WHEN** a file that `files` excludes (a client source module) is added or removed
- **THEN** no digest moves, and installing the tarball yields the same identity as the
  source tree

#### Scenario: A shipped dotfile

- **WHEN** a dot-named file or a file under a dot-named directory that `files` covers is
  added or removed
- **THEN** the digests move (or move back), because `pnpm pack` ships it

#### Scenario: Determinism

- **WHEN** the same tree is hashed twice
- **THEN** every digest is identical

### Requirement: An existing profile installs the pack explicitly

Installing the pack into an existing profile SHALL be explicit: `dsh plugin --profile <p> add file:<tarball>` SHALL install it without a global install, and install, upgrade, and uninstall SHALL be documented. Uninstall SHALL NOT delete a case.

#### Scenario: An existing profile

- **WHEN** the plugin add command runs on a profile with other bundles
- **THEN** only that profile gains the pack and the global home is unchanged

#### Scenario: Uninstall keeps cases

- **WHEN** the pack is removed from the profile
- **THEN** the profile rows disappear and an existing case directory still
  opens read-only with `bsim status`

### Requirement: The generated manual names the artifact digest from one fact source

`pnpm export-dist` SHALL render the package name, version, tarball, `engines.dsh`,
host baseline, SHA-256, profile name, and port from
`tools/release/manual-facts.mjs`, and the tracked manual SHALL repeat them. When
`_dist/<tarball>` exists, its SHA-256 SHALL equal the manual's digest row, and the
template SHALL hardcode none of the profile name or the port.

#### Scenario: The manual repeats every fact

- **WHEN** the manual is generated and read back
- **THEN** it states each rendered fact verbatim and its version row equals the
  manifest version

#### Scenario: A stale digest fails the gate

- **WHEN** the tarball beside the manual hashes to a different value than the
  manual's SHA-256 row
- **THEN** `pnpm verify` fails naming both values

#### Scenario: One fact, one place

- **WHEN** the profile name or the port changes in its source
- **THEN** the manual follows without editing the template, and a template that
  hardcodes either value fails the parity test

### Requirement: A published version yields a valid market index

`node tools/release/market-index.mjs --published-at <seconds>` SHALL build a
format-1 index from the manifest and locale metadata, copy `engines.dsh`
unchanged, and name `name@version` as the install target. It SHALL refuse a
non-integer publish time or a manifest without `engines.dsh`.

#### Scenario: The index validates with the pinned host

- **WHEN** the generated document is passed to the host's `parseMarketIndex`
- **THEN** it parses, and `marketInstallTarget` resolves to `name@version`

#### Scenario: A version without a range is refused

- **WHEN** the manifest declares no `engines.dsh`
- **THEN** generation exits non-zero and names the missing declaration

#### Scenario: The card text comes from the locale metadata

- **WHEN** the pack's `locale/en.json` and `locale/zh.json` carry `meta.title` and
  `meta.description`
- **THEN** the index carries both languages for the plugin and both parse

### Requirement: The install surface is the host's own

The pack README and the generated manual SHALL open with three host commands —
profile from the shipped `web` template, `dsh plugin --profile <p> add <spec>`,
`dsh --profile <p>` — and SHALL present `bsim setup` as optional and record-only.
They SHALL invoke the data CLI by its pack path, never as an installed bin, and
SHALL name the market index as available only after a published release.

#### Scenario: Three commands, no product CLI

- **WHEN** a reader opens the README's install section
- **THEN** the first code block is the profile, install, and start triplet, and
  no `bsim` command appears before them

#### Scenario: Setup is optional

- **WHEN** the README or manual describes `bsim setup`
- **THEN** it states that starting the product does not require it, and that it
  refuses before writing when the pack is not a profile layer

#### Scenario: The data CLI is not a bin

- **WHEN** a document shows a `bsim` invocation
- **THEN** it names the pack-script path or the run-local resolver, not
  `node_modules/.bin/bsim`

#### Scenario: Discovery is spelled out

- **WHEN** a reader wants the graphical install
- **THEN** both documents either name the steps (enable the custom-market
  bundle, add this repository's `market-index.json` as an index source, then
  install) or say the index appears with the first published release

### Requirement: A repository market index matches the manifest or is absent

When `market-index.json` exists, `pnpm verify` SHALL require `format: 1`, an
entry for the pack, and the manifest's current version with the same
`engines.dsh`. Absent, it SHALL be accepted: an index appears with the release
that publishes the version it lists.

#### Scenario: A published release lists itself

- **WHEN** the generator writes the index for the published version
- **THEN** the gate accepts it and the pinned host parser resolves
  `name@version`

#### Scenario: A stale index is refused

- **WHEN** the committed index lists a different version or engine range than
  the manifest
- **THEN** `pnpm verify` fails naming both values

#### Scenario: Before the first publish

- **WHEN** no index file exists
- **THEN** the gate passes, and the release guide's step generates it

### Requirement: The repository states the distribution contract

The repository SHALL keep one page that names the six decisions of a Harness
distribution — runtime, profile, patch layer, app surface, Harness home and data,
lifecycle — and for each axis its owner, the DSH mechanism, the read-back, and
the symptom of a missing axis. The page SHALL name the distributor and the
release artifact as distinct from the distribution, and SHALL state that a
profile is a composition, not a release artifact.

#### Scenario: A reader asks who owns an axis

- **WHEN** a reader opens the distribution contract page
- **THEN** six rows name the axis, the owner, the mechanism, the read-back, and
  the missing-axis symptom

#### Scenario: An axis loses its owner

- **WHEN** a row is removed or its owner cell is empty
- **THEN** the contract-shape test fails naming the axis

### Requirement: The pack manifest is publishable and its engine range is a bounded tested range

The pack manifest SHALL declare no `private`, an `author`, `keywords`, a
description, and `CHANGELOG.md`, and SHALL NOT declare `bin` (the data CLI is a
pack script, not a launch entry). `engines.dsh` SHALL be a bounded tested range
(`>=0.2.1-rc.5 <0.3.0`): the pinned host as the floor, an upper bound below the
next untested host minor. The pack gate SHALL fail a range missing either end,
and the same string SHALL appear here, in the manifest, and in
`docs/distribution/pack-conformance.md`.

#### Scenario: The publish sees no corrections

- **WHEN** `npm publish --dry-run` runs in `packages/bizsim-pack`
- **THEN** npm reports no auto-corrected field and no `private` refusal

#### Scenario: A bounded range admits the tested host

- **WHEN** the manifest is read by the pack gate and by the plugin market
- **THEN** `engines.dsh` includes the pinned host and names an upper bound, so an
  untested host minor is refused instead of silently loaded

#### Scenario: A range without an upper bound is refused

- **WHEN** `engines.dsh` omits the upper bound
- **THEN** `pnpm verify` fails naming the range, because an unbounded floor
  admits a host the pack never ran

#### Scenario: The spec and the manifest cannot disagree

- **WHEN** this requirement names a literal range that differs from
  `packages/bizsim-pack/package.json#engines.dsh`
- **THEN** a test fails, so the authority and the shipped artifact cannot drift
  apart again

#### Scenario: A package bin is declared

- **WHEN** the manifest declares `bin`
- **THEN** the pack gate fails, because the supported launch is the named profile
  and the host does not put a package bin on `PATH`

#### Scenario: The changelog travels with the artifact

- **WHEN** `pnpm pack --dry-run` lists the tarball
- **THEN** `CHANGELOG.md` is in it and the upgrade notes are readable without the
  repository

### Requirement: Hand-edited release carriers state the current version

The README install path, the CHANGELOG section heading, and the release guide's
current-state prose SHALL name the canonical pack version
(`packages/bizsim-pack/package.json`). These carriers are hand-edited, so the
release gate (`checks/gates/release.mjs`) SHALL fail with a file-named error
when any of them lags a version bump. The generated manual keeps its own
detector and is not re-checked by this row.

#### Scenario: A README install path left on the previous version

- **WHEN** the pack version is bumped and README.md still names
  `dsh-bizsim-pack-<previous>.tgz`
- **THEN** `pnpm verify` fails with an error naming README.md, the stale
  version, and the publish-unit version

#### Scenario: A cut without its CHANGELOG section or release-guide mention

- **WHEN** CHANGELOG.md has no `## <version>` section heading, or
  `docs/distribution/release.md` does not mention the current version
- **THEN** `pnpm verify` fails with an error naming the file that lags

#### Scenario: Carriers that match the pack version

- **WHEN** the pack version is X and README, CHANGELOG, and the release guide
  all name X
- **THEN** the release-fact row passes without errors or warnings

### Requirement: Install troubleshooting rows name only entrances the CLI accepts

A README troubleshooting row for a CLI symptom SHALL name only commands, flags,
or environment that the CLI actually accepts. When the failing command is
run-local and takes no flags (for example `bsim status`), the row SHALL say so.
The doc-contract suite SHALL fail when the row regresses to a bare flag
suggestion that the named command refuses.

#### Scenario: The no-workspace row

- **WHEN** README.md documents the `no workspace resolved` symptom
- **THEN** the row names `bsim start --workspace`, `BSIM_WORKSPACE`, or
  `bsim setup --workspace`, and states that `bsim status` is run-local with no
  flags

#### Scenario: A regression to a bare flag

- **WHEN** the row again suggests passing `--workspace` bare
- **THEN** the doc-contract assertion fails and names the row

### Requirement: The shipped surface has one owner

The pack's shipped file list SHALL be computed by one helper (`shippedFiles` in
`packages/bizsim-pack/src/lib/pack-id.mjs`) shared by `packIdentity` and the repository
`terms` gate. It SHALL match `pnpm pack --dry-run --json` for bare directory entries,
`./` prefixes, dot-named files, and ordered `!` exclusions/re-inclusions, and no second
copy of the glob/walk logic SHALL exist.

#### Scenario: One walk, two consumers

- **WHEN** `packIdentity` and the `terms` gate each need the shipped `.md` surface
- **THEN** both read the same `shippedFiles` helper and neither re-implements the
  glob or walk

#### Scenario: The shipped set matches the packager

- **WHEN** the current manifest is hashed with `shippedFiles`
- **THEN** its file list equals `pnpm pack --dry-run --json` for the same tree

#### Scenario: Bare directories, dotfiles, and exclusions

- **WHEN** a manifest names a bare directory, a `./`-prefixed entry, and a `!`
  exclusion followed by a re-inclusion over a dot-named file
- **THEN** the helper ships the directory recursively, normalises the prefix, and
  honours the exclusion order identically to the packager

### Requirement: Shipped carriers name the phase and gate contract

Every non-terminal phase transition in the machine `TRANSITIONS` table SHALL be reachable
through an `advance --to <phase>` instruction in the shipped Lead skills, and every gate
template's headings SHALL match the gate's required-section constants (`FINAL`, candidate
plan, frame, panel) so a scaffolded document does not start already failing its gate.

#### Scenario: Every phase is reachable from a shipped skill

- **WHEN** the shipped Lead skills are scanned for `advance --to <phase>`
- **THEN** every phase named as a transition target appears at least once, including
  `basis`

#### Scenario: A scaffolded document satisfies its gate's headings

- **WHEN** the shipped `FINAL.template.md` and the candidate/frame/panel templates are
  compared against the gate section constants they scaffold
- **THEN** each required heading matches the gate's exact section name (e.g.
  `## Key judgments`, `## Expert panel`, `## Red team`), not a parenthetical or
  commentary variant

### Requirement: A case's agent identity is the whole tuple

A case SHALL match the running pack only when the recorded and current `name`, `version`, selected digest, and `assetsDigest` are all equal. A differing name or asset digest SHALL be reported as a mismatch unless an explicit `bsim accept-pack` covers the current identity.

#### Scenario: A renamed pack

- **WHEN** the case records a different `agent_pack.name`
- **THEN** the agent-pack gate reports a mismatch

### Requirement: The decision page never renders a case scalar as structure

`bsim pack` SHALL fold line breaks and strip a leading block marker from every case scalar it renders, and SHALL report `degraded: true` naming `assessment/DECISION.json` when the authored brief carries a multi-line scalar.

#### Scenario: A folded confidence reason

- **WHEN** the brief's `call.confidence_reason` carries a newline and a heading
- **THEN** the page is degraded, names the brief, and contains no injected heading

#### Scenario: A legal brief

- **WHEN** every scalar is a single line
- **THEN** the page bytes are unchanged

### Requirement: BizSim presets declare non-interleaving order and localized jargon-free descriptions

The five `presets/*/preset.patch.yml` manifests SHALL assign `lead` `order: 0` and contiguous trailing orders `91..94` to `analyst`, `critic`, `panelist`, and `validator`, SHALL carry bilingual English and Chinese `description` copy without internal workflow jargon, and SHALL label the four worker presets as internal subagents in both languages.

#### Scenario: Composer preset picker renders BizSim presets in zh and en locales

- **WHEN** `presets/*/preset.patch.yml` are validated by `presets.spec.mjs` and assembled into `snapshots/surface/assembled.json`
- **THEN** `lead` has `order: 0`, `analyst`/`critic`/`panelist`/`validator` have contiguous `order` `91..94`, all five descriptions contain English and Chinese without banned internal terms, and all four workers clearly declare internal-subagent framing

### Requirement: Pack peerDependencies and root devDependencies mirror declared host packages

`packages/bizsim-pack/package.json#peerDependencies` SHALL equal the exact set of `@deepseek-ai/*` root packages mounted in `dsh.bundle.patch` (normalizing subpaths to `@scope/pkg`), each including the pinned host version. Root `package.json#devDependencies` SHALL mirror all `peerDependencies` and `dsh.client.inject` packages via `workspace:*`, exclude retired `experimental-*agent-team*` packages, and `checks/gates/pack.mjs` SHALL fail on any mismatch.

#### Scenario: Exact match between patches, peers, and root workspace devDependencies
- **WHEN** `checkPack` inspects the repository root
- **THEN** `peerDependencies` matches the `@deepseek-ai/*` packages mounted by `dsh.bundle.patch`, root `devDependencies` mirrors every peer and `dsh.client.inject` package as `workspace:*`, and no retired `agent-team` package is present

#### Scenario: Missing or unmounted peer dependency fails the pack gate
- **WHEN** a patch mounts a `@deepseek-ai/*` package absent from `peerDependencies`, or `peerDependencies` retains a `@deepseek-ai/*` package mounted by no patch, or root `devDependencies` retains an `experimental-*agent-team*` package
- **THEN** `checkPack` fails naming the offending package

### Requirement: Shipped preset patches and skill catalogs stay within resident context byte ceilings

The assembled resident model surface (`surfaceOf` in `tools/evidence/surface.mjs`) SHALL stay within hard byte ceilings enforced by `tests/contracts/presets.spec.mjs` and `checks/release/profile-smoke.mjs`: `sizes.presets.lead.patchBytes <= 6200`, `sizes.totals.patchBytes <= 16500`, and `sizes.totals.skillCatalogBytes <= 2200`.

#### Scenario: Assembled resident surface stays under budget
- **WHEN** `surfaceOf` measures the shipped `presets/` patches and skill catalogs
- **THEN** `sizes.presets.lead.patchBytes` is at most `6200`, `sizes.totals.patchBytes` is at most `16500`, and `sizes.totals.skillCatalogBytes` is at most `2200`
