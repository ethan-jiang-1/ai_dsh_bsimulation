# Issue: make the observation loop one command and let it see a turn

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Task | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The page path works (verified 2026-10-22: dev GUI on 3141, token printed, headless
Chrome over CDP, real page rendered, `BizSim Lead` chip, zero console errors), but
only by hand: start a server, scrape its token from another shell, start Chrome
with three flags, run the probe. The probe renders the empty landing state and
cannot show what a turn produced. The trace summary cannot show why a turn went
wrong.

Expected: one command produces a screenshot plus a JSON report of a *real turn*,
and the derived trace surfaces the failure symptoms already present in the raw
log.

## 当前情况

- `probes/cdp/page-probe.mjs` needs `--url` with a token and a running CDP
  endpoint; `probes/cdp/README.md:34-39` tells the reader to paste the token.
- No script starts the dev GUI or extracts the token. The token is printed to
  stdout only and is not persisted.
- `probes/session/follow-probe.mjs` drives a real headless turn but renders
  nothing; the page probe renders but drives nothing. They are never composed.
- The only visual snapshot (`snapshots/visual/dev-gui-3110.png`) is the empty
  composer state.
- The real log for `runs/sample-2` contains 7 `tool/result` with `isError: true`,
  19 `llm/retry`, 2 permission events, 8 turns; `bsim trace` reports none of
  them.
- `bsim check --gate trace` does not verify that the log belongs to the run
  (`BUG-004`), so evidence can be borrowed.
- A fresh clone cannot serve the Web UI (`dev/README.md:36-40` documents the
  client-build blocker), so the loop is environment-dependent and will rot.

## 未决问题

- Is a model turn required for the default E2E, or is a fixed fixture session
  replay enough? Recommendation: two modes — `--replay` (no model, fixture log)
  and `--live` (real turn), with `--live` never in the keyless suite.
- Should the driver own Chrome startup too, or accept an existing CDP endpoint?
  Recommendation: own it by default (`--cdp` overrides), so the command is one
  line.

## 下一步

1. `probes/e2e/session.mjs`: start the dev GUI on a free port, scrape the token,
   create a session with `agentPreset: lead`, send one prompt, wait for
   `turn/end`, then render the page, screenshot it, and assert the visible
   affordances and the assistant text.
2. `bsim trace --json` and a symptom block: tool errors, retries, aborted turns,
   permission decisions, turn/step counts, all derived from the log.
3. Make the trace gate verify the session's workspace (BUG-004).
4. Record the fresh-clone build blocker as a probe precondition that fails with a
   prescribed remedy, not a stack trace.

## 验收标准

- One command yields a PNG of a page showing a completed turn plus a JSON report.
- Removing the assistant message or the preset chip makes it exit non-zero.
- `bsim trace` names the error and retry counts for `runs/sample-2`.
- `pnpm test` stays keyless and model-free.

## Change map

- change_count: 0
- changes: none
- why_this_many: probes and trace output are tooling; the only contract impact is
  the trace gate, which is already covered by BUG-004's delta
- not_split_because: one observation seam
- landing_order: n/a

## 落地关联

- change: none

## Progress

- 2026-10-22: trace provenance and the symptom block landed (`bsim trace --json`,
  `check --gate trace` compares `session.cwd`).
- 2026-10-22: `probes/e2e/session.mjs` landed and was run twice against a real
  dev GUI: one command starts the server and Chrome, types into the composer,
  sends, waits for a completed turn, and writes `runtime/e2e/turn.png`. The first
  run caught two real environment failures in the page (`working-directory`
  missing, `no adapter registered for openrouter`), which is the feedback this
  card asked for.
- 2026-10-22: one completed-turn screenshot frozen at
  `snapshots/visual/e2e-turn.png`, with its limits recorded next to it.
- Remaining: a model-free replay mode, deferred by trigger T-005 because it needs
  a real regression to justify the fixture shape.
