# Design

## Context

The page creates a session with the profile's default preset and can switch the
seat afterwards. The log records the switch as `agent-preset/selected` with
`data.agentPreset`; the `session` header keeps the creation default. The trace
gate requires `agentPreset === 'lead'`, and `summarizeSessionLog` fed it the
header. A real turn proved the two can disagree while the persona and tool face
are Lead.

## Goals / Non-Goals

- Goal: one effective preset value used by the summary, the trace, and the gate.
- Goal: old/headless logs without a selection keep working.
- Non-goal: mid-run seat semantics, gate relaxation, or vendor changes.

## Decisions

- **Last selection wins.** The event is the user's choice at runtime; the header
  is only the creation default. With several switches, the last one describes
  the composition the case ended under.
- **Fallback to the header.** Headless and older logs may never emit the event,
  so the header stays the compatibility floor.
- **No persona matching.** The gate deliberately stopped depending on prose
  (`The trace gate identifies a Lead run without prompt prose`); reading the
  system text again would reintroduce that fragility.
- **The gate is unchanged.** It already asks the summary for the preset; fixing
  the source is enough.

## Alternatives

- **Relax the gate to accept `standard`.** Rejected: it would accept a session
  that really ran the default composition.
- **Rewrite the header.** Rejected: `vendor/dsh` is read-only, and the header is
  a creation fact, not a live selector.
- **Match the persona text.** Rejected: a persona edit would break the gate.

## Risks / Trade-offs

- [A session switches seats mid-run] → The last selection is reported; a case
  that ends under another preset fails the gate, which is the conservative
  direction.
- [An unknown event shape on a future host] → The fallback keeps the header
  usable; the adapter's generation list is the place to notice a format change.

## Migration Plan

None. Logs are read, never rewritten. Existing cases keep their stored
`session_id`; the next `bsim trace` reads the effective preset.
