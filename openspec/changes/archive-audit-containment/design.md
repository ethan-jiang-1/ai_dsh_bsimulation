# Design

## Bug cluster

| Card | Trigger | Symptom | Permanent regression |
|---|---|---|---|
| BUG-214 | `.archive/_audit.jsonl` is a symlink | the audit row lands outside the run set and the case is deleted | `tests/lib/case/case-archive.spec.mjs` :: `purge refuses a symlinked audit file and keeps the case` |

## Context

`purgeCase` writes the audit row first (so a failure keeps the case), then deletes.
The write used a bare append, which follows a symlink — the same shape as the
bootstrap-file bug fixed earlier (`wx` + `lstat`), but on the archive side.

## Goals / Non-Goals

Goals: the audit row lands in `.archive/_audit.jsonl` or the purge fails.

Non-goals: changing the audit row's fields, the purge order, or restore/archive.

## Decisions

1. **`lstat` the leaf.** A symlink is refused by name; a non-regular file (a
   directory) is refused too; a regular file is appended; a missing one is
   created (the append creates it).
2. **Refuse before writing.** The check runs before the append, so a tampered
   leaf writes nothing anywhere and the existing rollback keeps the case.
3. **One constant.** `AUDIT_FILE` names the file once, so the message and the
   path cannot drift.

## Alternatives

- **Open with `flag: 'a'` plus `O_NOFOLLOW`** (lost): Node exposes no portable
  `O_NOFOLLOW`; an `lstat` check is the platform-neutral equivalent here.
- **Append to a temp file and rename** (lost): an audit log is append-only; a
  rename would rewrite history and break concurrent appends.

## Risks / Trade-offs

- A run set with a symlinked audit file must have it replaced before purging;
  the message says so.
- A directory at the audit path was previously an EISDIR error; it is now a named
  refusal (clearer, same outcome).

## Migration Plan

No migration; a normal purge is unchanged.
