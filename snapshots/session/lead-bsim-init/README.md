# lead-bsim-init — the first tool-calling scenario (authored, keyless)

One Lead turn that calls `bash` once to run the real `bsim init`, then reports
the created case. It is `recording: authored`: the transcript is written by
hand in DSH's `skill-load` shape, not recorded from a model, so it needs no
credential and replays on every `pnpm test`.

What it proves: today's assembled request plus today's `bsim` still produce
the world committed in `workspace.expected/`. What it does not prove: that the
current model would choose those tools or that wording — that is a live run,
T-027.

## Files

| File | Role |
|---|---|
| `snapshot.yml` | closed manifest; `header.class: lead` borrows `lead-short`'s pin sidecars (same preset, byte-identical request) |
| `session.v4.jsonl` | replay input and expected transcript (fixed point, `{{system}}`/`{{tools}}`/`{{message:N}}`) |
| `workspace/sample.md` | the scenario-local BP seed, copied into the live workspace before the turn |
| `workspace.expected/` | the complete landed tree, typed-token normalized (`{{time}}`, `{{digest}}`, `{{cwd}}`) |

## The command

The recorded `bash` call runs the product CLI the `start` skill names, with an
environment-relative path so the fixture stays portable:

```
node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" \
  init --workspace . --slug auth-test --bp sample.md --type quick_review --question "…"
```

## Two deliberate exceptions

- **`runs/.gitignore` is not committed.** `bsim init` writes `*` into it; a
  committed copy would make git ignore every sibling under
  `workspace.expected/runs/`. The suite asserts the live file is exactly `*\n`
  instead, so no path is unaccounted for.
- **Typed tokens, not raw bytes.** Timestamps and the pack digests move on every
  run and every pack edit; the oracle keeps the structure and tokens the values
  (`normalizeWorkspaceText` in `tests/helpers/snapshot-replay.mjs`), the same
  trade DSH makes for its session fixtures.

`tests/evidence/snapshot-scenarios.e2e.mjs` replays this scenario and compares
the whole tree; `tests/evidence/snapshot-manifests.spec.mjs` guards the fixture
shape. Refresh `workspace.expected/` only by re-running the harvest and
reviewing the diff — never by hand.
