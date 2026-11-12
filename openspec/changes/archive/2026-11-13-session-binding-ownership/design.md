# Design

## Context

`state.session_id` is the run's driver identity; D119 uses it for the client
bind predicate and the trace/publish gates. Three writers can change it:
`attachSession` (CLI `bsim session`), `enterSession` (the cockpit route), and
the host `installSessionLink` (which calls `attachSession`). None checks the
existing owner. The single-run fallback in `resolveRunForSession` makes the
auto-link path especially easy to hit: a second session on a one-run workspace
resolves that run without a binding.

## Goals / Non-Goals

- Goal: an existing `session_id` can only be repeated, not replaced.
- Goal: the refusal is a readable 4xx/host warning, not a silent overwrite, and
  the working directory is not changed.
- Goal: an unbound run still binds normally; the same session stays idempotent.
- Non-goal: a re-bind/clear workflow or a force flag. There is no supported use
  case; a different driver means a new case.
- Non-goal: changing the client bind predicate or the H0 creation order.

## Decisions

1. **One guard in `attachSession`.** It is the only writer of `session_id`; read
   the current state before `mutateState` and repeat the check inside the locked
   mutation, so two concurrent binds cannot both observe an unbound run. Both
   the CLI and the host auto-link inherit it.
2. **`enterSession` checks before the working-directory write.** The route is the
   second entry; it reads the raw owner before `service.set`, so a refusal does
   not change the live session's directory. An invalid/unreadable state is left
   to the existing `isRunDir`/bind behavior rather than a new validation path.
3. **Host auto-link refuses before the writer, then settles.** After the run is
   resolved, read its owner; a different owner logs a refusal warning and adds
   the session to `settled`, because retrying cannot change the owner. This also
   keeps the refusal out of the writer's proof path and avoids one warning per
   session event. A workspace with no run stays unsettled so the H0 case created
   later in the same session can still link.
4. **No force flag.** A protected, one-case identity should not gain a bypass in
   a defect fix; a new case is the honest way to change the driver.

## Alternatives

- **Only guard the route**: leaves `bsim session` and host auto-link able to
  steal.
- **Last-writer-wins with a warning**: still changes trace/publish provenance and
  makes the run's recorded creating session a lie.
- **Clear `session_id` on the old session**: no supported workflow, and it would
  make an in-flight run unpublishable.
- **A new `drivers[]` field**: a second source of truth; D119 keeps one field.

## Risks / Trade-offs

- **A legitimate rebind after a session is lost**: now refused. The run can still
  be published from its recorded session; a genuinely new driver needs a new
  case. This is the intended identity cost of D119.
- **A minimal/hand-made `state.json` with no `session_id`**: still binds; the
  guard only fires on a different non-null id.
- **Auto-link warning volume**: a second session sees one refusal warning, then
  the refusal is settled; the run is not silently changed. The client's own bind
  predicate also stays false.

## Migration Plan

- No data migration. Existing runs keep their owner.
- An unbound legacy run can be bound by its first session as before.
- A run previously stolen by the old behavior keeps the current value; this
  change does not rewrite history.
