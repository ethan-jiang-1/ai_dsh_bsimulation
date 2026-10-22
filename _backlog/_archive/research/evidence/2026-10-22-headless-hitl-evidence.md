# Headless HITL answerer evidence

- date: 2026-10-22
- kind: controlled observation + keyless tests
- run workspace: `runs/sample-5` (gitignored, minimal state)
- session: `session-<redacted>`
- model: `openrouter/deepseek/deepseek-v4.1-flash` (dev fallback)

## What was implemented

- `packages/bizsim-pack/src/hitl/answers.mjs`: reads a complete
  `human/ANSWERS.json` (`schema: 1`, `operatorSupplied: true`), validates every
  requested question id and selected option label, and returns `null` on any
  gap.
- `readHeadlessAnswerBatch` additionally requires phase `intake`/`framed`, so
  H1/H2 are never machine-answered.
- `packages/bizsim-pack/src/index.js` registers a root
  `user-questions/request` listener; it reads `request.agent.session.header.cwd`.
- `cordis.patch.yml` row `bizsim-hitl-answerer` loads the pack's host half.
- `human/ANSWERS.example.json` and the run manual document the opt-in.

## Evidence

```text
pnpm test: 26/26 pass
pnpm verify: 9/9 gates
dsh --dump-config: row bizsim-hitl-answerer present
headless smoke: ask_user_question -> tool/result -> assistant "Confirm"
turn/end: true
```

The first smoke failed because the plugin read `session.cwd`; the session cwd is
`session.header.cwd`. After the fix, the same smoke succeeded.

## Limits

- `operatorSupplied: true` is a declared provenance flag, not cryptographic
  proof that a human wrote the file. The run manual requires a human-prepared
  file and a decision/feedback entry.
- The answerer is H0-only; H1/H2 still require the Web UI or an explicit human
  decision.
- No full UI/session integration test; the helper is keyless-tested and one
  headless session was observed.
- The dev OpenRouter route and dev full-access overlay are local workarounds; no
  global DSH change.
