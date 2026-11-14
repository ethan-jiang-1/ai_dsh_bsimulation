# Design

## Context

`writeBrief` renders a region, reads ASSESSMENT and FINAL, writes them in order,
then writes the DECISION.json digest. No preflight, no staging, no symlink
check.

## Goals / Non-Goals

Goals: all-or-nothing document commit and a regular-file target inside the case.
Non-goals: changing the brief content, the region format, or adding a CLI flag.

## Decisions

1. **Preflight every target before reading/writing.** For ASSESSMENT, FINAL (if
   present), and DECISION.json: lstat each path component inside the case to
   refuse symlinks, require a regular file, and require write access. A failure
   returns before any write.
2. **Stage then rename.** Each text is written to a same-directory temp file and
   renamed into place only after all temps exist. The previous bytes are kept so
   a rename failure restores any already-replaced document; the new digest is
   part of the same transaction.
3. **Fail closed for a missing marker or missing target** as before; those are
   already pre-write errors.

## Alternatives

- **Write FINAL first** (lost): moves the inconsistency, does not remove it.
- **Backup and rollback after each write without preflight** (lost): a read-only
  target still leaves the first file changed for a moment and makes the error
  path larger; preflight is the cheap guard.
- **Use `realpath` and write the resolved path** (lost): it follows the link by
  design; the bundle must not contain an outward link.

## Risks / Trade-offs

- A file that becomes read-only between preflight and rename still gets the
  rollback path; the test covers the preflight case.
- Same-directory temp files are removed on every failure path; no `.tmp` remains.

## Migration Plan

No data migration. A normal `--write` produces the same three files and digest.
