# Issue: Pack runtime alignment — effective session directory and tarball setup

> 立卡: 2026-10-26 | 状态: 已结 | 类型: Task

## 问题与期望结果

Two DSH-alignment gaps remain after the conformance cleanup:

1. The host half reads `session.header.cwd`; DSH's public contract is
   `ctx.workingDirectory.get(session)` for the effective directory.
2. `bsim setup` installs a source directory with `file:`; it cannot consume the
   release tarball that `pack-install` and the distribution contract use.

Expected: the host half prefers the public working-directory service with a
header fallback, and `bsim setup --from-tarball <tgz>` installs the release
artifact, records the installed pack identity, and remains doctor-verifiable.

## 当前情况

- `src/index.js` uses `request.agent.session.header.cwd` and
  `exec.agent.session.header.cwd`.
- `setup` uses `file:<packRoot>` only; `profile-smoke` separately tests the
  tarball install.
- `packIdentity` is only computed from the source pack; an installed tarball
  copy can differ.

## 决策

- Add `sessionDirectoryOf(ctx, agent)` in the host half: use
  `ctx.get('workingDirectory')?.get(session)` when present, fall back to
  `session.header.cwd`, and return null when neither exists.
- Add `--from-tarball <tgz>` to `bsim setup`; it validates the file, refuses
  `--link`, installs `file:<tgz>`, and records the identity of the installed
  package rather than the source tree.
- Keep the source-directory default; no profile-format change.
- Do not alter the CLI, case launcher, copied manual, `setup.json`, or
  source-mode build.

## 方案与取舍

- Use the service only when available: a headless/test context may not mount
  `workingDirectory`; the header fallback keeps existing behavior.
- Record installed identity: a tarball is the release unit; its installed copy
  is the runtime truth.
- Test with a real tarball in `pack-install`, plus fake-dsh setup tests.

## 验收标准

- `sessionDirectoryOf` prefers the service, falls back to header, returns null
  without either; unit tests cover all three.
- `bsim setup --from-tarball` installs a tarball into a temp home, records its
  identity, and `bsim doctor` passes; missing tarball and `--link` combination
  fail.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; `pack-install` uses
  the tarball for the standalone flow.

## Change map

- change_count: 1
- changes: pack-runtime-alignment
- why_this_many: two runtime-boundary alignments with one acceptance path:
  source-independent session directory and source-independent install artifact.
- not_split_because: both answer "the runtime should read the installed/public
  surface, not a private copy or header"; one setup/loader verification covers
  both.
- landing_order: service helper -> setup tarball -> tests/docs.

## 落地关联

- change: `pack-runtime-alignment` (archived 2026-10-26)
