# 60 — Dev loop

## Inner loop

```text
check the scene -> narrow diff -> edit the owner -> run the minimum evidence
-> leave a gate/test/decision -> report only what ran
```

A delivery is one vertical slice: code/config + test + docs (current contract)
+ a decision entry when the tradeoff is durable.

## When is a change needed?

| Change | Carrier |
|---|---|
| Requirement-level behavior, preset/skill structure, run protocol, gates, schemas | `openspec/changes/<id>/` |
| Pure implementation, tests, wording | direct edit + minimum evidence; `skip_specs: true` if routed through OpenSpec |
| Problem/analysis | `_backlog/issues/` or `_backlog/research/` |
| Durable decision | change `design.md` + one line in [decisions.md](../decisions.md) |

## Change cardinality

The default is **one issue → one OpenSpec change**. The count is 0, 1, or N;
OpenSpec's capability boundaries decide, not file layout.

| Situation | Changes |
|---|---|
| Pure implementation, test, wording, formatting, tooling/docs with no contract change | 0 — direct edit; if routed through OpenSpec, omit the delta and archive with `--skip-specs` |
| One observable behavior owned by one capability | 1 — default |
| Independently landable behaviors, or a prerequisite + dependent change | N — exceptional; each needs its own delta/approval/landing order |

Split only at a capability/contract boundary, an independently landable slice, or
a review/approval boundary. Do not split by file, layer, task, test, owner, or
"one requirement per change". Record the result in the issue's `## Change map`
and the proposal's `## Decomposition`; >3 changes is a re-scope smell. Full
procedure: [`_backlog/methods/issues-to-openspec.md`](../../_backlog/methods/issues-to-openspec.md).

## Commands

```sh
pnpm verify
pnpm test
pnpm openspec:check          # the intent -> contract bridge alone
pnpm openspec:new <name> --issue <card-id>
pnpm backlog:status          # live cards, triggers, in-flight changes
pnpm backlog:move <id> --status <state> [--change <id>] [--archive]
pnpm bsim --help
```

## Evaluation faces

L0 structure, L1 mount (real Web session), L2 install (tarball), L3 domain
(keyless contracts), L4 delivery (real BP + human review). A green face never
compensates for a red one.

## Debug ladder

1. `pnpm dsh --profile <p> --dump-config` — is the row mounted with the config
   you think?
2. preset roster errors — fail-loud, read the reason.
3. real Web session — presets mount only there.
4. session log — `request/header.tools` is the tool-face truth.
5. replay/probe — only after the composition is proven.

## Closeout

- docs updated to now;
- decision entry added or linked;
- tests/gates actually run (not "should pass");
- `pnpm verify` + `pnpm test` green.

## Feedback → test → trace

- A concrete defect or user feedback gets a `_backlog` card (issue/bug), then a
  failing test or check, then a narrow fix.
- Product feedback is also appended to the run bundle's `human/FEEDBACK.md`
  (`bsim feedback`); the DSH session log remains the raw execution trace.
- Link the run to its session (`bsim session --id`), then use `bsim trace` or
  `bsim trace --write` for a derived summary. Do not copy the session log.
- A UI/model turn is a `controlled observation`, not a keyless regression gate.
