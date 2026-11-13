# Proposal: recorded-turn-baseline

## Why

The evidence system's last unproven face was a **real model turn**: the keyless
suite can pin requests, tools, pages, and composition, but it cannot prove that
the agent loop, the Lead persona, and the model's answer exist in one recorded
artifact. The card was blocked on a credential; the owner's credential store
(`~/.dsh/.credentials.yaml`) was available, and the bizsim Web profile mounts the
credentials service, so a real turn was recorded and then replayed without a key.

## 可观察断言

- 入口: `node --test tests/evidence/recorded-turn.spec.mjs`.
- 看到: the fixture's header is v4 / preset `lead`; the system prompt carries
  BizSim + Lead + 决策简报; the request header carries 23 tools including
  `panelist` / `validator` / `present`; the assistant text is exactly
  `BIZSIM-LEAD-RECORD-OK`; no `seq`/`time` envelopes; no credential-shaped
  string.
- 反例: drop the assistant text, the system message, the `panelist` tool, add a
  `seq` envelope, or append a `sk-…` string — each mutation is refused by
  `inspect()` in the same test file.
- Replay: with `.credentials.yaml` moved aside and no `DEEPSEEK_API_KEY`, the
  same Web RPC probe returned `BIZSIM-LEAD-RECORD-OK` from
  `@deepseek-ai/dsh-llm-replay`; the fixture is the model stream, not a static
  snapshot.

## What Changes

- `snapshots/session/lead-short/session.v4.jsonl`: one recorded Lead turn,
  projected for `llm-replay` (header + payloads; no seq/time; `surfaceOp:
  append` on messages).
- `snapshots/session/lead-short/README.md`: provenance, keyless replay recipe,
  and the human-only refresh rule.
- `tests/evidence/recorded-turn.spec.mjs`: the fixture contract (3 tests: shape,
  surface, tamper red).
- No product code, no new dependency; the replay plugin is vendored
  test-support.
- 明确不做：no automatic refresh; no CI job that re-runs the full Web loop (it
  needs a real tarball home and a server; the fixture test is the keyless guard
  and the probe is the L1 replay evidence); no hand-edited transcripts.

## Capabilities

### New Capabilities

- none: the change records evidence; no product behavior moves.

### Modified Capabilities

- none: no delta spec; the change is `skip_specs: true`.

## Impact

- Owner files: `snapshots/session/lead-short/**`,
  `tests/evidence/recorded-turn.spec.mjs`.
- Compatibility: the fixture is a contract; a changed answer/persona/tool is a
  reviewed change, not a test fix. The refresh recipe is manual by design.
- Acceptance: the three tests; the recorded replay run; `pnpm test` and
  `pnpm verify:fast`.

## Decomposition

- source_issue: `2026-11-13-recorded-turn-baseline`
- change_count: 1
- this_change: none
- carried_issues: none
- why_this_many: the fixture, its contract, and its provenance README are one
  evidence unit; a fixture without a test is a file, a test without provenance
  is unverifiable.
- not_split_because: the projection rules and the assertions are the same
  contract; splitting them would let the fixture drift.
- landing_order: `recorded-turn-baseline`

## Change Focus

- primary owner: `tests/evidence/recorded-turn.spec.mjs`
- seam: protocol
- bounded question: does the recorded turn still carry the Lead persona, the
  full tool face, the exact answer, and the projected replay shape?
- adjacent contracts: `llm-replay` (vendor test-support), the product session
  reader, `docs/evaluation.md` L1.
- evidence seam: the fixture test + the keyless replay probe.
- not in scope: auto-refresh; a CI Web-loop replay.
- triggered policies: none: evidence/tooling change.

## Approval

- none: not a protected surface

## Routing

- class: contract
- single home: `snapshots/session/lead-short/`
- discovery entry: `node --test tests/evidence/recorded-turn.spec.mjs`
- earliest capture layer: the fixture contract test
