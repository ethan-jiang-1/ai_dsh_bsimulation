# Design: fix-case-tar-long-cjk-paths

## Context

Pure deterministic TAR reader/writer in `packages/bizsim-pack/src/lib/case-tar.mjs`. Conforms to `run/lifecycle::Export and import transfer verifiable cases without DSH session logs or pointers`.

## Goals / Non-Goals

- Goals: Keep classic USTAR byte-identical for paths fitting `(prefix <= 155, name <= 100)`, use POSIX PAX `'x'` extended headers (`path=<utf8>\n`) when paths exceed USTAR limits (up to `4096` UTF-8 bytes), and decode both PAX `'x'` and GNU `'L'` headers in `readTar` with full `safeArchivePath` validation.
- Non-Goals: Changing case export manifests or symlinks/tar bombs limits (`MAX_FILE_BYTES`, `MAX_ARCHIVE_BYTES`).

## Decisions

1. `trySplitUstar(rel)` returns `{ name, prefix }` if `rel` fits USTAR (<=100 UTF-8 bytes or split at `/` with `prefix <= 155` & `name <= 100`), or `null`.
2. When `trySplitUstar` returns `null`, reject paths > `4096` UTF-8 bytes (`tar path is too long`), otherwise emit a PAX `'x'` header (`PaxHeader`) + `<len> path=<rel>\n` payload before a fallback USTAR header (UTF-8 truncated basename <= 96 bytes).
3. `readTar` handles type `'x'` (0x78) and type `'L'` (0x4c) metadata blocks (bounded by `64 KiB` header limit and `4096`B path limit) scoped strictly to the next regular file header, rejecting malformed/unclosed PAX lines, nested extended headers, or trailing unattached extended headers.

## Alternatives

- GNU `'L'`-only emission: POSIX PAX `'x'` explicitly standardizes UTF-8 path records (`path=...`) across BSD `tar`, GNU `tar`, and macOS Archive Utility.

## Risks / Trade-offs

- Paths >4096 UTF-8 bytes remain refused as `tar path is too long` to bound header parsing.

## Migration Plan

`none`
