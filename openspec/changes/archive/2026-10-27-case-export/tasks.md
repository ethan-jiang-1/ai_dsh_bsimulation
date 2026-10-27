# Tasks

## 1. Tar and manifest

- [x] 1.1 Add a USTAR writer/reader with 512-byte headers, checksum validation, safe path checks, and a size ceiling; verify a roundtrip, a traversal path, and a bad checksum.
- [x] 1.2 Add `exportCase`/`importCase` with the schema-1 manifest, sorted entries, fixed mtime, exclusion list, and staging rename; verify manifest fields, hashes, and no absolute path.
- [x] 1.3 Refuse symlinks, a non-case source, an output inside the case, an existing output without `--force`, and a non-empty target.

## 2. CLI

- [x] 2.1 Add `bsim export <case> [--out <file>] [--no-history] [--force] [--json]`; verify the default name, the `--no-history` file list, and JSON output.
- [x] 2.2 Add `bsim import <tar> <new-dir> [--json]`; verify a roundtrip case with FINAL/receipt/history, a hash mismatch, a traversal entry, and an existing target.
- [x] 2.3 Register both commands and update `bsim --help`; verify the CLI test list.

## 3. Docs and closeout

- [x] 3.1 Update the data card, README, run manual, install manual, and guide 67 with the export/import contract and exclusions.
- [x] 3.2 Add the delivery record and deviation register after the narrowest checks run.


## Delivery Record

- 外部行为: `bsim export` writes a USTAR tar with a schema-1 manifest and file hashes; `bsim import` verifies and creates a new directory; no session log, lock, temp, or absolute path.
- 影响面: case-tar/case-export, export/import commands, CLI, data card, README, manual, guide 67.
- 实际跑了什么: `pnpm verify` (13 gates PASS), `pnpm test` (542 pass), `pnpm openspec:check` PASS; focused `tests/lib/case-tar.test.mjs`, `tests/cli/export.test.mjs`. export/import roundtrip, hash mismatch, non-empty target, --no-history, --force, and output-inside-case tests.
- 未执行的检查: a multi-hundred-MB case; a Windows drive-letter path to the export target.

## Deviation Register

- none: the import preserves the source run_id; a renamed directory is reported by `bsim status` as before.
