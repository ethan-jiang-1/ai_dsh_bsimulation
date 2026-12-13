# Design

## Context

- Touched plane: deterministic software plane only (repo maintenance tools, read-only probes, repository gates, and OpenSpec process config/docs; zero edits to `packages/bizsim-pack/**`, `openspec/specs/**`, or `vendor/dsh/`).
- Checked rejected: R-047 (no parallel decision ledger or `notes/`; `ledger.json` stores purely machine-readable epoch/tombstone/redirect/change metadata and `STATUS.md` shrinks by ~92%), R-048 (`openspec/specs/` stays 100% pure product behavior), R-049 (one atomic change `openspec-archive-metabolism` ordered across Slices 1–3), R-050 (never rewrite archived conclusions in place; keep intact in Git parent commits), R-051 (judge in `checks/gates/`, operate in `tools/openspec/gc.ts`, show in `probes/analyze/openspec-history.ts`), R-053 (deterministic sealed metadata and monotonic guards, never stale cache reuse), R-056 (`INDEX.md` remains generated solely by `pnpm openspec:index`).
- Active triggers: completes the OpenSpec half of `T-033` in `openspec/triggers.md`, retiring `T-033` once both Backlog and OpenSpec archive metabolisms are landed.

## Goals / Non-Goals

**Goals**
1. Bound `openspec/changes/archive/` in the working tree to the newest `50` archived changes (`<= 300` tracked files), preserving the real non-symlink `openspec/changes/archive/` directory for `@fission-ai/openspec` compatibility.
2. Shrink `STATUS.md` from `126 KiB` to `<= 15 KiB` by removing `## Process-only archive` and its forced enumeration gate while retaining all `Run-schema eras`, `Superseded or amended`, 11 `Load-bearing history` anchors, and `Current-spec debt`.
3. Shrink `INDEX.md` (`167 KiB -> <= 30 KiB`) while keeping R-056 generation integrity and adding `## Sealed epochs`.
4. Preserve 100% of historical `removedRequirementErrors` protection (`35` `REMOVED` + `7` `RENAMED FROM` across `8` capabilities), `resolveChange` / `changeFacts` compatibility, `surface` `--strict-warnings` zero false positives, `#2277` collision refusal, and L2 `git show` retrieval via `pnpm openspec:history`.

**Non-Goals**
- Adding `_cold/` or `YYYY-MM/` subdirectories inside `openspec/changes/archive/` (upstream OpenSpec CLI scans every non-dot subdirectory as an archived change).
- Writing non-`x-` keys in `.openspec.yaml` or `v2.3.0+ lifecycle:` keys in `openspec/config.yaml` (repo pins `@fission-ai/openspec@2.1.1`).
- Exempting `Load-bearing history` entries with physical working-tree `pinned` exceptions.
- Creating extra Git tags or orphan branches for archive snapshots.

## Decisions

**D1 · External top-level single-file ledger (`openspec/changes/archive/ledger.json`, schema v1) + compact progressive formatting.**
`tools/openspec/archive-ledger.ts` (zero internal repo imports to avoid circular dependencies with `checks/gates/lib.ts`) defines `OpenspecArchiveLedger` with `schema: 1`, compact top sections (`epochs[]`, `retiredRequirements`, `coveredRedirects`) and compact 1-line-per-entry bottom map (`prunedChanges`). Because upstream `@fission-ai/openspec` (`list.ts`, `validate.ts`, `item-discovery.ts`) scans `entry.isDirectory() && !entry.name.startsWith('.')`, top-level `.json`/`.md` files are ignored 100%, while `openspecArchiveLedgerErrors` explicitly rejects symlinks on `archive/` (`#2052`), forbidden bucket subdirs (`_cold`, `YYYY-MM`), `HEAD` deletion, on-disk reappearance of pruned dirs, and monotonic shrinkage vs Git `HEAD`.

**D2 · `STATUS.md` slimming + `dirSet ∪ ledgerSet` audit (`checks/gates/archive-status.ts`).**
Removes the `Process-only archive` enforcement block (~92.8% of `STATUS.md`) and relaxes `STATUS.md` change-name validation to `dirSet ∪ prunedChanges`. Bidirectional `proposal.md` banner checking runs on hot on-disk `Superseded or amended` rows only (pre-GC archived banners were already audited before sealing). All 11 `Load-bearing history` items remain listed in `STATUS.md` and pass auditability via `dirSet ∪ prunedChanges` + `pnpm openspec:history <id>`.

**D3 · Zero-downgrade decoupling across `lib.ts`, `card.ts`, `openspec.ts`, `archive-index.ts`, `surface.ts`, `new-change.ts`, `archive-change.ts`, and `bug-fix.md`.**
- `checks/gates/lib.ts#resolveChange` checks active -> hot archive -> `ledger#prunedChanges`.
- `tools/backlog/card.ts` extracts shared `extractChangeDirFacts` (reused by `gc.ts`) and uses `ledger#prunedChanges` metadata when `change.pruned` is true.
- `checks/gates/openspec.ts#removedRequirementErrors` checks `ledger#retiredRequirements` merged with hot-window `specs/**` via shared `extractRetiredRequirementsFromChange`, and adds `openspecArchiveDirCount(root) > 100` soft warning.
- `tools/openspec/archive-index.ts` adds `## Sealed epochs` below the hot-window rows.
- `checks/gates/surface.ts` adds `openspec/changes/archive` to `ARCHIVE_LEDGER_PATHS`.
- `tools/openspec/new-change.ts` and `tools/openspec/archive-change.ts` enforce `#2277` collision refusal against `findPrunedChangeCollision(ledger, id, date)` before creating or archiving an active change.
- `openspec/methods/bug-fix.md` turns the final 2 archive relative links into backticked IDs + `pnpm openspec:history <id>`.

**D4 · Fail-closed 5-guard `tools/openspec/gc.ts` (`pnpm openspec:gc`) & L2 `probes/analyze/openspec-history.ts` (`pnpm openspec:history`).**
`pnpm openspec:gc` defaults to `--dry-run`; `--apply` verifies (1) zero active `openspec/changes/` or active `_backlog/{issues,bugs}/` references, (2) zero non-archive Markdown relative links into candidates, (3) green pre-flight (`auditArchive`, `statusAuditErrors`, `removedRequirementErrors`), (4) Git cleanliness and non-symlink directory integrity, writes `ledger.json` first with `parentSha = git rev-parse HEAD`, removes candidates via chunked `git rm -r -q -f`, regenerates `INDEX.md`, and is 0-op idempotent on repeat runs. `pnpm openspec:history` resolves active -> hot archive -> `ledger#epochs[].parentSha` via `git show` with `--file` traversal containment and exit codes `0`/`1`/`2`.

**D5 · Anti-confusion guardrails for humans, Agents, and future OpenSpec upgrades.**
`openspec/config.yaml` adds a `<= 400 B` `[外置]` hot-window guidance block inside local `context:` (kept locally even after future `v2.4.0 presets extract`, far under the 8 KB / 50 KB budget) and updates `operations.archive.guidance` while keeping double-quoted `#1984` YAML syntax. `openspec/AGENTS.md` stays within `<= 60` non-empty lines (`checks/gates/process.ts`).

## Alternatives

- **Pure 30-day cutoff** — Rejected: `407/557` (`~73%`) archived changes fall within 30 days, leaving over 400 directories in the working tree.
- **`_cold/` or `YYYY-MM/` archive subdirectories** — Rejected: breaks upstream OpenSpec CLI (`list.ts`, `validate.ts`, `item-discovery.ts` scan every non-dot directory under `archive/`) and bloats `git ls-files` / IDE indexes.
- **Prune `specs/**` deltas inside archive dirs only** — Rejected: saves only `10.9%` of archive bytes and violates `R-050`.
- **Physical `pinned` working-tree allowlist for 11 `Load-bearing` entries** — Rejected: preserves early v1 shapes in working tree and invites steady exception creep; `STATUS.md` + `ledger.json` + `pnpm openspec:history` keep them 100% discoverable.
- **Additional cold Git tags or orphan branch** — Rejected: collides with `checks/gates/release.ts` `VERSION_TAG` policy or degrades main-trunk packfile delta compression.
- Promote to openspec/rejected/: no (existing `R-047`, `R-048`, `R-049`, `R-050`, `R-051`, `R-053`, `R-056` already codify these boundaries; this change enforces them cleanly)

## Risks / Trade-offs

- **Shallow clones and L2 history**: `--depth=1` clones pass `openspec validate`, `pnpm openspec:check`, `pnpm verify --strict-warnings`, `pnpm test`, `pnpm openspec:new`, and `pnpm openspec:archive` via L0 + L1 alone; only `pnpm openspec:history` on a sealed change requires commit history reaching `epochs[].parentSha`.
- **Two pre-existing `v1` task-box anomalies in upstream `openspec validate --archived`**: Baseline `openspec validate --archived` currently reports `555 passed, 2 failed` due to legacy November v1 task files; pruning to the newest 50 hot directories eliminates those legacy v1 directories from the working tree so `openspec validate --archived` converges cleanly to `50 passed, 0 failed`.

## Migration Plan

After Slice 1 and Slice 2 tests/gates pass, run `pnpm openspec:gc --dry-run --keep 49 --now 2026-12-13` and `pnpm openspec:gc --apply --keep 49 --now 2026-12-13` (leaving room for archiving `openspec-archive-metabolism` itself to settle at exactly `50` directories), sync Wave 2 docs, run upstream `openspec validate --all --strict`, `openspec validate --archived`, and `openspec list --archived --json` alongside full `pnpm verify --strict-warnings` and test suites, then archive and commit.
