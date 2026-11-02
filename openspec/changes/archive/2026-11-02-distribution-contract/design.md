# Design

## Context

DSH supports one launch entry (a named profile) and one author-side publish form
(a bundle). The repo already ships a bundle, but its delivery decisions are
described in four guides, two specs and a README, with two retired words in the
authoritative layer. A reader cannot answer "who owns the runtime/profile/patch
surface/home/lifecycle" from one page, and two decisions cannot fail a gate.

## Goals / Non-Goals

- One page names the six axes, their owners, their read-back and the symptom of
  a missing axis.
- One vocabulary ledger; a machine list of retired words that a gate enforces.
- The manifest and docs stop declaring a package `bin`; the install surface is
  the host's own.
- Non-goals: changing run behavior or presets, upgrading the vendor pin,
  publishing to npm, re-resolving the peer ranges.

## Decisions

1. **The distribution is the unit, not the plugin.** The page frames the six
   axes; the pack is one input. This is the 26 model and it explains why a
   profile cannot be published and why the lifecycle is not product-owned.
2. **The retirement list lives in code, not prose.** `checks/terms.mjs` exports
   `RETIRED_TERMS`; the ledger in `docs/CONTEXT.md` is the one line allowed to
   spell them (`term-policy`). A rewrite cannot reintroduce a word silently.
3. **The manifest has no `bin`.** A package bin is outside the supported launch
   path; the data CLI is a script inside the pack. The pack gate rejects `bin` so
   a later edit cannot add it back. The run-local resolver resolves the installed
   pack by discovery inside its existing `BSIM_PACK` branch, so no spec branch
   changes.
4. **`engines.dsh` is a floor; the gate rejects an upper bound.** The host
   already ignores peers when `engines.dsh` is present; a ceiling in either place
   is a second truth.
5. **Keep the two experimental Agent Teams packages.** They are a product
   decision (D4) with a registered compatibility event; not part of this change.

## Alternatives

- **Keep `bin` and document it as an exception.** Rejected: the host does not put
  `bin` on PATH, the install docs then need a PATH workaround, and the corpus
  lists package bin as outside the supported path. The exception would keep two
  install stories.
- **Split the data CLI into its own package.** Rejected: the repo has one publish
  unit; a second artifact needs its own version, tag and install story.
- **Keep peers as the ceiling and drop `engines.dsh`.** Rejected: the host reads
  `engines.dsh` first, and the pack gate already asserts it; removing it would
  make the compatibility statement implicit.

## Risks / Trade-offs

- Removing `bin` breaks a user who typed the `.bin/bsim` path. The guides print
  the pack-script invocation and the run resolver discovers the installed pack,
  so the break is a documented command change, not a lost capability.
- The terms gate may catch legitimate historical prose; the decision ledger is
  frozen and excluded, and the register line is marked. A new legitimate use
  needs a ledger entry, not a gate bypass.
- The rename of the deployment requirement is vocabulary-only; no behavior moves
  in this change.

## Migration Plan

1. Land the terms gate and the new contract page; sweep live carriers in the same
   change so the gate is green.
2. Remove `bin` from the manifest and the pack gate; update the installer path in
   the docs and the manual generator; the run resolver's pack branch discovers the
   installed pack.
3. Reject an engine ceiling in the pack gate and in the manual facts.
