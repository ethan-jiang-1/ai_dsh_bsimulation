# Design

## Context

`setup` prints a `bsim doctor` command for the user. The command names the home,
profile, workspace, and host, but not `--port`; doctor falls back to the setup
record's port (default 3132). The setup e2e test executes that printed command
verbatim and therefore assumes 3132 is free. The dev GUI normally holds 3132,
so the test fails for an environment reason, not a product regression.

## Goals / Non-Goals

Goals: make the test own the busy-port condition and make the reverse mutation
deterministically red; keep doctor's real port check intact.
Non-goals: changing the printed command, the doctor predicate, or skipping the
case when the port is busy.

## Decisions

1. **Hold the port in the test.** Listen on `127.0.0.1:3132` for the duration of
   the case. If `EADDRINUSE` is raised, the environment already satisfies the
   condition; do not create a second listener.
2. **Run the printed command with `--no-port`.** The test is about the printed
   command being runnable with the correct home/profile/host; the port predicate
   has dedicated cases. The override is explicit and local to this test.
3. **Leave the product unchanged.** The printed command remains exactly what a
   user should run; the test adapts its environment, not the product's check.

## Alternatives

- **Make setup print `--no-port`** (lost): it hides a real deployment check from
  every user, and a busy port is exactly what the user needs to know.
- **Skip the case when 3132 is busy** (lost): a visible skip is a hole, not a
  pass; the test can own the condition instead.
- **Change doctor's port predicate** (lost): the predicate is correct; only the
  test's assumption is wrong.

## Risks / Trade-offs

- A parallel suite could also want 3132; the test releases the listener in a
  `finally`. `tests/checks/dev/fresh-start.test.mjs` already treats a busy 3132
  as a reason to probe the next port.
- If an external listener disappears mid-test, the test's own listener (when it
  could bind) keeps the condition; when it could not bind, the external listener
  is the condition and the test does not close it.

## Migration Plan

No migration. Test-only change.
