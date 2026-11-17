# Design

## Context

DSH resolves provider credentials inside one home
(`@deepseek-ai/dsh-credentials-local`): the managed document wins, then the
launch environment, then the invoking project's `.env`, then the home `.env`. The
managed document is deliberately never materialized into `process.env`, so a
child environment cannot see the parent's key through the environment layer
either. That is the whole mechanism behind BUG-095: a fresh home has four empty
layers while the user already has a working credential one directory away.

The pack's host half (`packages/bizsim-pack/src/index.js`) is the only code this
repository controls that boots inside every supported launch path —
`dsh --profile bizsim`, `bsim start` (which execs it), the dev GUI, the page
probes and the release smokes. Putting the inheritance there covers all of them
without a second launcher, and it is the same carrier the pack already uses for
its HITL answerer, receipts and cockpit routes.

## Goals / Non-Goals

- Goal: a new environment resolves the model credential the user's environment
  already has, before the Web client decides whether to ask for one.
- Goal: the copy is invisible and reversible — no value in a log, an error or a
  return value; opt-out and source override available.
- Goal: nothing about the user's own home, an explicit launch-environment key, or
  an existing store changes.
- Non-goal: copying sign-in `records` (grants are bound to the environment that
  issued them), remote-machine or cross-user inheritance, or a vendor edit.

## Decisions

1. **The pack's host half owns it.** A launcher-side step would regress the
   moment another entry appears (that is how the hand copy rotted); the host row
   boots for every path.
2. **Defer on the seam instead of sampling it.** The pack's row and the
   `credentials` row are siblings mounted in parallel, so `ctx.get('credentials')`
   at apply time reads nothing — the first implementation of this fix was a
   silent no-op for exactly that reason (observed with a tagged probe, then
   removed). `ctx.inject(['credentials'], …)` fires when the provider is ready,
   and it stays pending in a composition that has no seam (headless), which is
   how the optional cockpit route already behaves. The injected effect resolves
   to `undefined`: a promise value is collected as a disposer and fails with
   `Invalid effect`.
3. **The host's own provider reads the source.** The module proposes candidate
   names from the `refs:` section (names only), then mounts the live provider
   class on a detached `Context` over the source file and asks it for the values.
   YAML quoting, block scalars, the document version and the owner-only
   permission check are therefore the host's, not ours; a name the scan misses is
   a reference not inherited, and a name it invents resolves to nothing, so the
   scan can never corrupt a value. The detached store is disposed in a `finally`.
4. **Missing only, references only, one-way.** `describe` is consulted per
   reference and anything already configured (store, environment, `.env`) wins;
   `records` are skipped by construction. The source is only read.
5. **Failure is a log line, never a boot failure.** A missing source, a source
   readable beyond its owner, a seam that refuses the write and a seam that
   cannot describe all leave the boot alone. The one line names the references
   and a symbolic source label (`~/.dsh` or `$BSIM_CREDENTIALS_HOME`), never a
   value and never an absolute machine path.

## Alternatives

- **Edit `vendor/dsh` to add a fallback layer or a launch-time import.** Rejected:
  the vendor tree is a pinned, read-only host; a fork is out of contract. This is
  the real long-term home of the behavior, so the residual gap is named in
  `## Risks` rather than hidden.
- **Point the `credentials` row at the user's file (`path: ~/.dsh/…`).** Rejected:
  it is a write-through, not a copy — the dev home would write the global store,
  which both 63 and the DSH-first rules forbid.
- **Copy the source file over the target.** Rejected: it clobbers the
  browser-session record a boot may already have written, and it bypasses the
  seam's writer lock.
- **Export the key into the child environment.** Rejected: DSH deliberately never
  materializes the managed document into `process.env`; an exported secret would
  leak into every tool process of the run.
- **Copy `records` too.** Rejected for now: a grant is issued to an environment
  (account session, origin binding); copying it silently would create a
  half-signed-in state that is harder to diagnose than a sign-in prompt.

## Risks / Trade-offs

- **Scope of the copy.** Every missing reference is inherited, not only
  `DEEPSEEK_API_KEY`, so a user's other provider keys follow them into a fresh
  home. That is the meaning of "inherit my environment", the destination is the
  same OS user's owner-only store, and `BSIM_INHERIT_CREDENTIALS=0` plus an
  explicit source cover the exceptions. Copying references only limits the blast
  radius further.
- **A stale snapshot.** The copy is one-way at boot; later changes in either home
  do not propagate. Acceptable: the alternative (a live shared store) is the
  write-through rejected above.
- **The residual gap is in the host.** A DSH profile without this pack (for
  example the built-in `web` profile in an isolated home) still asks for a key.
  The durable fix belongs in DSH: a fallback layer or an import step in
  `credentials-local`. Recorded as a host feature request, not a vendor edit.
- **Detached provider.** The source read instantiates the live provider class on
  a separate context. It is a public cordis context and the provider's own
  config, but it does lean on the seam's class being reproducible; a host that
  changes provider internals fails closed (skip + warn), not silently wrong.

## Migration Plan

No data migration. An existing home with a browser-session record but no
references inherits on its next boot, because the copy is missing-only. An
environment booted before this change keeps its empty store only until that next
boot. Rollback: remove the pack version; the entries it wrote are ordinary saved
credentials, so the user can delete them in Models or from `.credentials.yaml`.
