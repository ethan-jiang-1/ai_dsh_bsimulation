# lead-short — one recorded BizSim Lead turn

A real model turn, recorded once from the Web profile, then replayed keylessly
through the real agent loop with `@deepseek-ai/dsh-llm-replay`. It is the
recorded-turn baseline promised by
[`2026-11-13-recorded-turn-baseline`](../../../_backlog/_archive/issues/2026-11-13-recorded-turn-baseline.md).

## Provenance

| Field | Value |
|---|---|
| recorded | 2026-11-13, local dev home |
| profile | `bizsim` (pack installed from this repo) |
| host | vendored DSH `0.2.1-rc.5` (source CLI) |
| preset | `lead` |
| route | `deepseek-official` / `deepseek-flash` |
| prompt | `Reply with exactly: BIZSIM-LEAD-RECORD-OK. Do not read files, call tools, or ask questions.` |
| answer | `BIZSIM-LEAD-RECORD-OK` |
| session | tokenized as `{{session:1}}` in the fixture header |
| workspace | a registered dev workspace (tokenized as `{{cwd}}`) |

The turn was driven over the Web RPC by
`probes/session/lead-turn-probe.mjs` (no page), with
`session-persistence-jsonl` set to `compression: none` so the log is plaintext.
The answer and its model-visible surface (Lead persona, 23 tools including
`panelist`, `validator`, `present`) were read from the product session reader.

## Keyless replay

`session.v4.jsonl` is the replay fixture. The live replay used a profile insert:

```yaml
- insert:
    - id: llm-replay
      name: '@deepseek-ai/dsh-llm-replay'
      config:
        file: /…/snapshots/session/lead-short/session.v4.jsonl
```

The isolated home's `.credentials.yaml` was moved aside and no `DEEPSEEK_API_KEY`
was exported; the same `lead-turn-probe` returned `BIZSIM-LEAD-RECORD-OK` from
the recorded stream. That is the keyless proof, not a static read.

Since 2026-11-21 the keyless replay is automated and re-runnable:
`tests/evidence/recorded-turn-replay.e2e.mjs` boots the vendored DSH source CLI
on a fresh temp home, installs the live pack, mounts `@deepseek-ai/dsh-llm-replay`
over this fixture, drives one turn over the Web RPC, and asserts the regenerated
lead surface and the recorded answer. It uses the vendored source CLI — the npm
`dsh` host does not bundle `@deepseek-ai/dsh-llm-replay` — and never talks to a
model provider. `recorded-turn.spec.mjs` remains the static fixture-shape guard.

## Fixture shape

The recorded raw log is projected for `llm-replay`: the session header and every
event payload, with body `seq`/`time` envelopes removed and `surfaceOp: append`
on message events. `tests/evidence/recorded-turn.spec.mjs` pins the projection
rules, the Lead persona, the tool faces, the exact answer, and the absence of a
credential-shaped string.

## Refresh discipline

- Only a human refreshes this fixture: record a new turn, review the transcript,
  project it, and say why in the change that touches it.
- Never hand-edit the recording to make a test pass; a changed answer is a
  changed contract, reviewed at L1.
- Keep it secret-free: the session log has no API key, and the test refuses one.
