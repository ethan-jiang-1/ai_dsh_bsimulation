# Design

## Context

- Owner: `packages/bizsim-pack/scripts/bsim/commands/doctor.mjs` plus distribution manuals (`_dist/安装手册.md`, `docs/distribution/contract.md`, `packages/bizsim-pack/README.md`).
- Host constraint: `vendor/dsh` is read-only; pnpm reads `profiles/<profile>/package.json`'s `file:<old.tgz>` dependency during `dsh plugin add`, failing with `ENOENT` if `<old.tgz>` was deleted.

## Goals / Non-Goals

- Goal: Warn proactively in `bsim doctor` (`pack-source` warning) when a `file:`/`link:` dependency source is gone, and document `remove` → `add` recovery in the manual, contract, and pack README.
- Non-Goal: Do not edit `vendor/dsh` or fail healthy runtime installations as `error`.

## Decisions

- Parse `manifest.dependencies['dsh-bizsim-pack']` in `doctor.mjs`: when it starts with `file:` or `link:`, resolve relative paths from `profileDir(home, profile)` (or `fileURLToPath` for `file://`), test `fs.existsSync(target)`, and record `pack-source` (`true` if present, `'warning'` if missing naming `dsh plugin --profile ${profile} remove dsh-bizsim-pack`).

## Alternatives

- Fail `doctor` with `error` when the source tarball is deleted: rejected because the installed `node_modules/dsh-bizsim-pack` copy is already unpacked/linked and works at runtime; only future upgrades are affected.

## Risks / Trade-offs

- Registry specs (`^0.5.6`, `latest`) do not trigger `pack-source`, keeping normal registry installs clean.

## Migration Plan

- none
