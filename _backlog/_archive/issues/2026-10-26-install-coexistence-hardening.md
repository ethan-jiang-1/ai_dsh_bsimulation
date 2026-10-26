# Issue: Harden the install surface and make BizSim a polite profile guest

> 立卡: 2026-10-26 | 状态: 已结 | 类型: Task

## 问题与期望结果

The pack installs and its keyless smoke is green, but exploratory probes found
the install surface still has false-green boundaries. `bsim setup` can write a
home into the current directory when `DSH_HOME` is empty, can record a
workspace-documents path that DSH never uses, and can accept case roots inside
the profile. `bsim doctor` passes a copied home, a tampered installed pack, a
file-shaped cases root, and port 0. `bsim init` can write a case inside the
pack, and the release artifact gate accepts untracked files under `src/`.

Expected, macOS/Linux first:

- one host-aligned home resolver, no cwd fallback, no silent global-home write;
- setup refuses data roots that a profile operation can delete or that mix
  profile and case data; `bsim init`/`index` cannot write into the pack;
- doctor checks the effective deployment record, not just patch text, and never
  reports PASS for a missing/file/tampered deployment;
- a release tarball contains only the tracked declared surface;
- the bundle is polite when installed into an existing profile: it does not
  change the default preset, locale, or host tool rows for unrelated sessions;
- setup supports a dedicated profile (BizSim defaults) and a shared profile
  (leave existing defaults alone), and records which mode it used;
- doctor, setup output, and the generated manual tell the truth about mode,
  confinement, and the CLI needed after uninstall.

## 当前情况

- [env.mjs](../../packages/bizsim-pack/scripts/bsim/env.mjs) resolves an empty
  `DSH_HOME` to the current directory and does not expand `~`; DSH's
  `resolveDshHome()` treats blank as unset and expands `~`.
- [setup.mjs](../../packages/bizsim-pack/scripts/bsim/commands/setup.mjs)
  detects the workspace-controller row with a regex. A row without
  `documentsDirectory`, a disabled row, and a quoted row each produce a false
  setup record; a quoted row also gets a duplicate appended.
- [doctor.mjs](../../packages/bizsim-pack/scripts/bsim/commands/doctor.mjs)
  checks only part of the recorded state and accepts a missing cases root, a
  file-shaped root, port 0, a copied home, and a same-version tampered pack.
- [init.mjs](../../packages/bizsim-pack/src/lib/init.mjs) has no pack boundary;
  [runs.mjs](../../packages/bizsim-pack/scripts/bsim/commands/runs.mjs) `index`
  has no root boundary.
- [artifact.mjs](../../checks/release/artifact.mjs) checks a file list but not
  git tracking; an untracked `src/.canary` is packed and the gate stays green.
- [cordis.patch.yml](../../packages/bizsim-pack/cordis.patch.yml) sets the
  profile default preset to `lead`, forces locale `zh`, disables global
  subagent rows, and inserts `tool-present`; these change an existing profile's
  unrelated sessions.
- [templates/run/bin/bsim.mjs](../../packages/bizsim-pack/workspace/templates/run/bin/bsim.mjs)
  skips only its own `bin`; two case bins on PATH can exec each other in a loop.
- The existing BUG-002/005/006/008/009/010 cards fixed the first instance of
  each input class; the probes above are the uncovered second layer.

## 方案与取舍

- **One host resolver.** Mirror DSH: blank/whitespace is unset, `~` expands,
  relative resolves against cwd, and the default is `~/.dsh`. Setup still
  refuses `~/.dsh` without `--allow-global`.
- **Two profile modes.** `bsim setup` detects a dedicated profile (only base,
  web, and the pack; no user patch content) and a shared profile (any other
  bundle or user patch), and accepts `--profile-mode dedicated|shared` to
  override. Auto-detection is the default; the record is `profileMode`.
- **Static bundle is polite.** Remove the global default preset, locale, and
  subagent disables, and the global `tool-present` insert. The lead preset
  already carries `tool-present` and its own subagent row. Dedicated setup adds
  the default-preset/locale rows to the profile patch; shared setup leaves them
  alone.
- **Workspace policy is mode-dependent.** Dedicated setup requires an effective
  `documentsDirectory` under `<home>/workspace-documents`; shared setup leaves
  an existing user row alone and records `workspaceConfined: false` with a
  warning. A shared profile may opt into confinement with `--confine-workspace`.
- **Read the actual row, not a regex over prose.** Parse the profile patch as a
  small block YAML row scanner; reject unsupported shapes (flow rows, duplicate
  ambiguous rows) instead of silently appending. Doctor verifies the recorded
  path against the same parser.
- **One release oracle.** The artifact gate compares the tarball file list with
  `git ls-files` on the declared surface plus npm-required files; a dirty tree
  is a release failure, not a warning.
- **macOS/Linux first.** Windows stays best-effort and un-gated until a runner
  exists; docs name it as unverified. No Windows CI work in this change.

## 验收标准

- `DSH_HOME=''`, `'   '`, and `'~/x'` resolve exactly like DSH; setup with no
  explicit home refuses the global home and never writes the cwd.
- Setup refuses case roots inside the pack, profile, `home/sessions`,
  `home/workspace-documents`, and `home/bizsim`; a case root inside the profile
  cannot be created, and `bsim init`/`index` refuse the pack tree.
- Workspace-controller tests cover clean, unquoted, quoted, no-config,
  disabled, other-row, and unsupported-shape patches; doctor matches the
  effective recorded row, not the presence of a substring.
- Doctor fails a copied home, a tampered same-version pack, a file cases root, a
  missing setup-owned root, and an invalid port, without throwing a raw Node
  error.
- Tarball gate fails when a tracked-surface file is untracked; `pnpm pack` from
  a dirty tree cannot be the release artifact.
- Dedicated setup adds lead/zh defaults; shared setup leaves an existing
  profile's default/locale/subagent/tool-present behavior unchanged, and both
  pass `--dump-config` plus doctor.
- Two case bins on PATH terminate and resolve to the external/global `bsim`,
  not each other; a hand-edited `session_id` cannot read outside
  `$DSH_HOME/sessions`.
- `pnpm verify`, `pnpm test`, `pnpm run release:smoke` (source and
  `DSH_BIN=$(command -v dsh)`), `release:home-canary`, and
  `release:upgrade-smoke` pass; docs/spec-trace/manual are updated.

## Change map

- change_count: 1
- changes: `2026-10-26-install-coexistence-hardening`
- why_this_many: one install-surface contract: host resolution, profile mode,
  workspace policy, release artifact, and the tests that prove them share the
  same deployment seam.
- not_split_because: splitting the profile patch from setup would leave either
  a shared profile that still changes defaults or a dedicated setup that cannot
  add them; the artifact and case boundaries are the same "package is not data"
  seam.
- landing_order: 1 (single change; test lab first, then deployment boundaries,
  then bundle/profile, then release/case guards)

## 落地关联

- change: `2026-10-26-install-coexistence-hardening` (archived 2026-10-26)
- evidence: `tests/installation/` and `checks/release/installation-matrix.mjs`
  will carry the red/green matrix; bug cards BUG-011/012/013 track the
  confirmed defects.
