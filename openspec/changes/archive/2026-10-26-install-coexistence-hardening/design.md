# Design

## Context

DSH is the host. A profile is a stack of bundle patches plus a user patch.
The pack currently treats its bundle patch as if it owned the profile: it sets
the default preset and locale, disables global subagent rows, and inserts
`tool-present`. That is acceptable in a dedicated profile but changes unrelated
sessions when the pack is added to an existing profile.

The `bsim` CLI is a separate Node process outside the Host tree. It can see
`DSH_HOME` and the profile directory, but it must not re-implement DSH's home
rules, and `bsim doctor` must stay read-only. The previous input-validation
fixes were narrow: they covered the reported value, not the whole input class.

## Goals / Non-Goals

- Goal: one host-aligned home resolver (blank, whitespace, `~`, relative,
  symlink, global).
- Goal: setup and doctor agree on the effective deployment record and the
  effective workspace-controller row.
- Goal: dedicated and shared profile installs both work; shared installs do not
  change unrelated defaults or tools.
- Goal: a dirty working tree cannot produce a release artifact; a case cannot be
  written into the pack.
- Goal: durable, keyless tests in `tests/installation/` plus release-only
  real-DSH checks.
- Non-goal: Windows gating, Desktop app install, npm publish, multi-user remote
  hosting, a second runtime, or any vendor edit.
- Non-goal: changing the run-state identity/digest contract. Session containment
  and pack-boundary refusal are defensive validation, not a new identity.

## Decisions

### Home resolution

Mirror `@deepseek-ai/dsh-home-paths` semantics in the pack CLI:

- `--home` wins; `BSIM_HOME`; `DSH_HOME`; then `~/.dsh`.
- A blank or whitespace-only environment value is unset.
- Expand bare `~`, `~/...`, and `~\...` against `os.homedir()`.
- `path.resolve` the result; relative paths resolve against the cwd.
- Setup still refuses the global home without `--allow-global`.

The pack does not import the vendor package; a small local helper with tests is
enough.

### Profile mode

`bsim setup` accepts `--profile-mode auto|dedicated|shared` (default `auto`).
Auto is dedicated only when the profile was created by this run (or has only
base/web), has no non-pack bundle, and has an empty user patch after comments
and `[]`. Anything else is shared.

- Dedicated: setup appends profile rows for `agent-preset-registry.default:
  lead` and `locale.preference: zh` when the user has not already set those ids.
  It requires workspace confinement under `<home>/workspace-documents`.
- Shared: setup leaves existing default/locale/host rows alone. It does not add
  workspace confinement unless `--confine-workspace` is passed; otherwise it
  records `workspaceConfined: false` and doctor emits a WARN.
- Both: setup records `profileMode`, `workspaceConfined`, and the effective
  `workspaceDocuments` path.

The static bundle patch must not decide these. Removing its global rows is what
makes shared mode possible; dedicated mode is a deployment choice.

### Workspace-controller parsing

The profile patch is a small block-YAML entry list. A scanner finds top-level
rows by `- id:`, parses `documentsDirectory` and `disabled` within the row, and
returns the last matching row. It rejects flow-style rows that mention the id,
multiple ambiguous rows, and rows with no usable directory. It never appends a
second row when an id already exists.

`bsim doctor` uses the same scanner against the profile patch and compares it
with `setup.json.workspaceDocuments`; it does not run `--dump-config`, which
would rewrite the profile's `cordis.yml`.

### Doctor integrity

Doctor reads and validates both sides of each fact:

- `setup.home` resolves to the requested home;
- `setup.profile` matches the selected profile;
- `setup.casesRoot` exists and is a directory, outside pack/profile/sessions/
  workspace-documents/bizsim;
- `setup.workspaceDocuments` exists and is a directory; if
  `workspaceConfined`, the profile patch row matches it and is enabled;
- `setup.pack` name/version/digest match the installed `packIdentity`;
- CLI `--port` is an integer in 1..65535 and is probed only when valid;
- `pack-bin` is a regular file.

A mismatch that means the record is stale is an error with a `rerun bsim setup`
remedy; a shared profile without confinement is a warning.

### Release artifact

The artifact gate computes the expected set from `git ls-files` on the declared
surface plus npm's unconditional `package.json`, `README.md`, and `LICENSE`.
Every packed path must be in that set; every declared tracked runtime path must
be packed. A temp git-repo test proves an untracked `src` file is rejected and a
clean pack is accepted. `pnpm export-dist` refuses a dirty tree (or the artifact
gate does before packing); the release is the tarball from the tracked commit.

### Case and session boundaries

- `bsim init` refuses a run directory inside the pack or inside
  `$DSH_HOME/profiles`, using canonical paths.
- `bsim index` refuses a root inside the pack or profiles tree.
- The shell and Node local resolvers skip every case-local wrapper (a marker or
  the known `bin/bsim` shape), not just their own path; two case bins cannot
  cycle.
- `validateState` validates `session_id` as `session-[A-Za-z0-9-]+`;
  `findSessionDir` canonicalizes and requires containment under the sessions
  root.

## Alternatives

- **Two bundle packages (dedicated/shared).** Rejected: doubles the publish unit
  and version surface; DSH selects one bundle per package.
- **Keep global rows and have setup undo them in shared profiles.** Rejected:
  the default preset and locale cannot be restored without knowing the previous
  values, and a duplicate `tool-present` cannot be removed by id.
- **Run `dsh --dump-config` in doctor.** Rejected: it rewrites the profile's
  `cordis.yml`, violating doctor's read-only contract.
- **Add a YAML dependency to the pack.** Rejected: the pack is source-mode and
  dependency-free; the workspace row is a narrow block-YAML shape.
- **Gate Windows now.** Rejected for this change: no runner; docs mark it
  unverified and the existing Windows shim stays best-effort.

## Risks / Trade-offs

- A shared profile without confinement still lets DSH use the OS Documents
  folder for the default workspace. This is explicit (`workspaceConfined:
  false` + WARN), not a silent claim; users can pass `--confine-workspace`.
- Removing global `tool-subagent` disables is safe only if presets mount their
  own trees. The preset registry mounts each preset's declared plugin list in a
  scope; the tests will assert a non-BizSim session still has the host defaults.
- Removing the pack's global `tool-present` leaves the lead preset as the only
  carrier; a future non-lead presenter must add it to its own preset.
- The block-YAML scanner rejects exotic user patches. It fails loud with an
  actionable message instead of silently appending a duplicate.

## Migration Plan

No case migration. Existing `setup.json` records without `profileMode` are
treated as `legacy`/shared and doctor warns to rerun setup. Existing profiles
that relied on the pack's global default/locale keep working but may need the
dedicated setup rerun to restore those conveniences. Existing cases keep their
agent-pack identity; the change does not touch run-state versioning.
