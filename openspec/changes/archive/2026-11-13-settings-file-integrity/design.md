# Design

## Context

`writeRunSettings` is the only writer of `_run-settings.json`; the route is the
only remote caller. The writer already validates `custom` before creating
`runs/` and uses a sibling temp + rename. Two gaps remain: the route maps a
missing `settings` to `{}`, which is a valid full settings object, and the
writer has no cleanup if the rename (or the write) fails.

## Goals / Non-Goals

- Goal: a settings POST either writes the complete normalized file or changes
  nothing.
- Goal: a malformed payload is a 400 with a machine code; the previous file is
  untouched.
- Goal: no `.tmp` residue on any failure.
- Non-goal: partial merge; a locale-only request is still a settings object and
  still replaces the three groups (the client sends a full object).
- Non-goal: fsync/durability changes; this is request-boundary integrity.

## Decisions

1. **Validate the payload shape at the route.** `settings` must be a plain
   object (`typeof === 'object'`, not null, not array). Missing/null/array/
   scalar → 400 `{code: 'invalid-settings-payload'}`. This is the same boundary
   that already maps `RunSettingsError` to code/field.
2. **Keep the writer's full-object semantics.** A provided settings object is
   normalized and written as a whole; omitted fields intentionally take their
   defaults. This is what the client sends, and it keeps the store's one shape.
   A caller that wants to preserve fields must send them.
3. **Temporary cleanup belongs to the writer.** Wrap the write/rename in
   `try/finally`; the temp path is created only by this call, so removing it on
   failure cannot delete another writer's file. The target is never removed.
4. **Test the boundary, not just the happy path.** The route tests exercise
   all four malformed shapes and assert the previous file's bytes; the writer
   test occupies the target with a directory to force the rename failure.

## Alternatives

- **Merge partial objects**: would make missing `settings` preserve fields, but
  changes the meaning of an explicit `{}` and adds a second merge path; the
  client always sends a full object, so this is not needed for the defect.
- **Validate only in the writer**: a missing `settings` still becomes `{}` at
  the route, so the writer cannot tell "no payload" from "all defaults".
- **Leave the temp for diagnosis**: violates the one-file contract and can
  accumulate; the error message is enough diagnosis.

## Risks / Trade-offs

- **A client that posted `{}` to clear settings** now keeps its old file if the
  object is present but empty? No: `{}` is still a plain object, so it still
  clears to defaults. Only no-object shapes are refused. That preserves the
  current full-replace semantics while rejecting accidental absence.
- **A failed write after partial temp write** leaves the original untouched;
  the temp is removed in `finally`.

## Migration Plan

- No data migration. Existing settings files and valid clients are unchanged.
- A caller that omitted `settings` was already resetting the file; it now gets a
  400 and must send a full settings object.
