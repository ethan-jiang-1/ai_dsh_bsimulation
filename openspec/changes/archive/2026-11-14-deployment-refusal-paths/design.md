# Design

## Context

`init` validates workspace/slug/type/question before writing but only checks
BP existence; the read occurs in `initRun` after the run set is created. `restore`
trusts the sidecar's `original_basename` and joins it to the runs root without a
basename or containment check; `assertCaseRoot` guards pack/home roots, not the
runs root.

## Goals / Non-Goals

Goals: refusal before the first run-set write, and a restore that cannot leave
the run set through a sidecar string. Non-goals: content validation of the BP,
a new archive schema, or changing the allowed bare-profile behavior.

## Decisions

1. **Readability is part of the precheck.** After the file-exists check, open the
   BP for reading (or `accessSync(R_OK)`) before `ensureRunsDir`; the same bytes
   are read by `initRun`, so a permission failure is refused with no run set.
2. **Basename, then containment.** The default restore target uses
   `path.basename(original)` and the **original runs root** is the parent of the
   archive directory; a target whose parent is not that runs root is refused.
   The explicit `--to` path keeps `assertCaseRoot`.
3. **No fallback widening.** A missing sidecar keeps the existing basename
   fallback, also sanitized by `basename`.

## Alternatives

- **Move the whole init into staging/rename** (lost for this change): correct but
  larger; the existing prevalidation model only needs the missing readability
  probe, and the run set should never be created for invalid input at all.
- **Reject every sidecar restore with `--to` required** (lost): it breaks the
  normal restore path for a corrupt sidecar; sanitizing the basename is the
  smallest safe behavior.
- **Trust `assertCaseRoot` for restore** (lost): it does not enforce the runs
  root, which is the invariant this bug breaks.

## Risks / Trade-offs

- An unreadable BP on a network mount may be readable milliseconds later; the
  precheck fails closed, and the user can retry.
- A sidecar with a legitimate nested basename (never produced by this product)
  now restores to the leaf name; the sidecar schema stores a basename, so this is
  the documented field.

## Migration Plan

No data migration. Existing sidecars with a plain basename are unchanged; a
malformed sidecar is refused/sanitized instead of moving data out of the runs
root.
