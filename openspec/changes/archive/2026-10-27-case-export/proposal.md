# Proposal: 2026-10-27-case-export

## Why

A case is a directory, but the only way to take it away is a manual copy. There
is no manifest, no hash check, no way to reject a traversal path, and no
import path that creates a fresh case. FAQ 26 treats export/import as part of
the data lifecycle; the data card says a case can be copied, but a product needs
a verifiable package.

## What Changes

- `bsim export <case> [--out <file>] [--no-history] [--force] [--json]` writes
  one USTAR tar containing a schema-1 `manifest.json` (case identity, pack
  identity/digests, file bytes/SHA-256) and the case files. The default includes
  `history/`; `--no-history` excludes it. It excludes `.bsim.lock`, `*.tmp`,
  `*.tar`, `*.tgz`, `.git/`, and `node_modules/`, and never includes a DSH
  session log.
- `bsim import <archive.tar> <new-dir> [--json]` verifies the manifest, every
  hash and every path, refuses an absolute/traversal path or an existing target,
  and writes a fresh case in a staging directory before the final rename.
- `bsim export`/`import` are read-only for the source; import never overwrites a
  case.
- 明确不做：no zip dependency, no session-log export, no encryption/signature,
  no automatic retention/prune, and no in-place import into an existing case.

## Capabilities

### New Capabilities

- none: `run-protocol` owns the case contract and its lifecycle.

### Modified Capabilities

- `run-protocol`: export produces a manifest+tar, import verifies it and creates
  a new case.

## Impact

- Owner files: a new `packages/bizsim-pack/src/lib/case-tar.mjs`,
  `src/lib/case-export.mjs`, `scripts/bsim/commands/export.mjs`,
  `scripts/bsim/commands/import.mjs`, `cli.mjs`, data card, README, manual.
- Compatibility: new commands only; existing cases are unchanged. The archive
  format is `schema: 1`; a future format can be rejected by the manifest.
- Acceptance: export/import roundtrip; no absolute paths; no session log;
  traversal/hash/target failures; `pnpm verify` and `pnpm test` green.

## Decomposition

- source_issue: `2026-10-27-case-export-and-archive`
- change_count: 2
- this_change: 1/2
- carried_issues: none
- why_this_many: export/import is a read-only portable artifact; archive is a
  destructive lifecycle. They have separate acceptance and review boundaries.
- not_split_because: the manifest format is shared by export and archive
  documentation, but archive does not need to block on the tar reader.
- landing_order: export/import -> archive/restore/purge.

## Change Focus

- primary owner: `run-protocol` case lifecycle
- seam: protocol
- bounded question: can a user take a case away and bring it back as a new,
  verifiable case without copying hidden state or the session log?
- adjacent contracts: `distribution` (pack identity), `deployment` (case root),
  `decision-brief` (FINAL present receipt travels in the case)
- evidence seam: a temp case with FINAL, receipt, and `history/`; export, inspect
  the tar, import into a new root, run `bsim status/check`
- not in scope: zip, encryption, signing, retention, session-log export
- triggered policies: openspec/policies/evidence-and-claims.md

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `openspec/specs/run-protocol/spec.md`
- discovery entry: `bsim export` / `bsim import`
- earliest capture layer: the case directory walk and manifest
