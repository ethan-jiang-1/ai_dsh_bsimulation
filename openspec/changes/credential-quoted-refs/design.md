# Design

## Context

`refsSectionNames` is a *candidate* scan, not a parser: it proposes names, and the host's
own provider decides whether each resolves and what its value is. It reads the source text
line by line: a top-level line starts the state (`refs:` or another key), and an entry at
exactly two spaces under `refs:` contributes its name. A quoted key is valid YAML and the
provider resolves it, so the scan is the only place that loses it.

## Goals / Non-Goals

- Goal: quoted entry keys and a quoted `refs:` key propose their names.
- Goal: keep the bare-key path, the block-scalar exclusion, and the "names only, never
  values" property.
- Non-goal: parse YAML here; the provider stays the reader.
- Non-goal: change the missing-only, records, or one-way-copy rules.

## Decisions

1. **Accept both quote styles on the entry line and unquote the capture.** The pattern
   becomes `^ {2}("([^"]+)"|'([^']+)'|([A-Za-z_][A-Za-z0-9_]*)):`; the name is the bare
   alternative or the unquoted content. A key may contain spaces or punctuation when
   quoted; the provider decides whether it is a reference.
2. **Accept a quoted top-level `refs:` key.** The section detector allows an optional
   matching quote pair around `refs`, so `"refs":` starts the section like `refs:`.
3. **The block-scalar exclusion stays structural.** A body line is indented deeper than
   its key, so it never matches the two-space entry pattern; a quoted value on the key's
   line is irrelevant to the name scan.

## Alternatives

- **Ask the provider for the names.** Rejected: the seam exposes `describe`/`resolve`/
  `set`, not enumeration; the scan exists to turn a document into candidates.
- **A YAML parser in the pack.** Rejected: the module deliberately has no parser and the
  host's provider already owns the semantic read.

## Risks / Trade-offs

- A quoted key that is not a real reference is still proposed; `describe` reports it
  unconfigured and nothing is copied — the scan cannot corrupt a value.
- A malformed quote pair (`"key'`) does not match and is skipped, as YAML would reject it.

## Migration Plan

No migration. Land the regression red, widen the scan, re-cut the artifact (the host half
ships), run the spec lane, and archive with the card.
