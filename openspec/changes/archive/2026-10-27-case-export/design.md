# Design

## Context

A case is one directory with `state.json`, `RUN_RECORD.md`, `RUN.md`,
`CURRENT.md`, phase dirs, `logs/`, `journal.md`, and `bin/`. It has no session
log; `state.json#session_id` is a pointer. `packIdentity` exposes full/behavior/
assets digests. The CLI has no zip dependency and must work on macOS/Linux.

## Goals / Non-Goals

- Goal: one self-contained, deterministic tar with a manifest that can be
  inspected without unpacking.
- Goal: import verifies the manifest and every hash before creating a case.
- Goal: no absolute path, no `.bsim.lock`, no temp, no session log.
- Non-goal: compression, encryption, signing, zip, or in-place import.
- Non-goal: automatic retention/prune; that is a later issue.

## Decisions

- **USTAR, written in Node.** A minimal 512-byte USTAR writer/reader avoids a
  system `tar` dependency and works on Windows. It supports regular files only;
  directories are implicit in entry paths. Names use `/`.
- **Manifest first.** `manifest.json` is the first entry. It carries `schema: 1`,
  `kind: bizsim-case`, `created_at`, `tool`, `case {run_id, run_schema_version,
  run_type}`, `pack {name, version, digest, behaviorDigest, assetsDigest}`, and
  `files [{path, bytes, sha256}]`. The manifest itself is not hashed.
- **Deterministic order, fixed header mtime.** Files are sorted by relative
  path and the tar header uses a fixed mtime (epoch). The manifest carries one
  export timestamp, so two exports are verifiable but not byte-identical. The
  manifest has no absolute path.
- **Export scope.** Include all regular files under the case except `.bsim.lock`,
  `*.tmp`, `*.tar`, `*.tgz`, `.git/`, `node_modules/`, and (with `--no-history`)
  `history/`. Symlinks are refused: a case is a project directory, and a symlink
  is an easy path-escape in a package.
- **Import is fail-closed.** Read the tar, require `manifest.json` schema 1 and
  kind, reject absolute or `..` paths, verify each file's bytes/SHA-256, require
  `state.json` + `RUN_RECORD.md`, and stage into a sibling then rename. The
  target must be missing or empty; no overwrite.
- **Pack mismatch is not an import error.** A shipped case may be opened by a
  different pack; the existing pack gate warns/fails writes. Import records what
  the manifest says; it does not rewrite state.
- **No session log.** Export never walks `$DSH_HOME/sessions`. `session_id`
  remains a pointer; `logs/present.jsonl` is included because it is a
  case-relative declaration.

## Alternatives

- **System `tar`.** Rejected: packaging depends on the host's tar/BSDTar
  behavior and flags; a Node writer is a smaller, testable surface.
- **Zip.** Rejected for this change: no built-in Node zip and a dependency would
  expand the release surface; tar is enough for a developer handoff.
- **Copy the session log for provenance.** Rejected: duplicates the history
  home, grows the case, and turns a pointer into a second execution store.
- **Import over an existing case.** Rejected: it destroys the old case; a new
  target preserves evidence and keeps one writer.

## Risks / Trade-offs

- [Tar has no compression] → A case is text-heavy and usually small; a future
  optional `.tar.zst` can be added without changing the manifest.
- [A symlink in a case] → Export refuses it; the user must replace it with a
  regular file before exporting.
- [A pack mismatch after import] → The existing pack gate reports it; the user
  installs the recorded pack or accepts.
- [The manifest is not signed] → Hashes detect accidental corruption, not a
  malicious editor; the data card says so.
- [Large history] → `--no-history` is the lean handoff; the default keeps
  evidence.

## Migration Plan

No existing case changes. New commands only. An imported case is a new case
with the same `run_schema_version` and pack identity from the manifest; no state
is rewritten. The archive format is versioned by `manifest.schema`.
