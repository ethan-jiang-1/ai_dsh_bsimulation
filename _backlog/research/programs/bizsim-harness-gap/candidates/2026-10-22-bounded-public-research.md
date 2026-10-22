# Issue: Govern public research as one approved batch

> Research candidate (2026-10-23). Not an issue yet; see the
> [program README](../README.md). Promote with `git mv` after review.

> 立卡: 2026-10-22 | 状态: 推敲中 | 类型: Feature | 毕业门: 未过 | 可关闭: 否

## 问题与期望结果

The old Harness retained one bounded public-research idea: a human sees a finite
preview (exact URLs, domains, limits, purpose, output handling) at H0; only the
Main Agent executes the confirmed batch silently; the captured sources carry
provenance; the H1 context freezes the result; no live fetch after that. The
current repo has web tools on three presets and no plan, approval, limit, or
provenance.

Expected: research is opt-in, finite, and auditable; sensitive material never
leaves the machine; a captured source has a hash, retrieval time, and
license/freshness; post-freeze fetching is rejected.

## 当前情况

- `presets/lead/agent.cordis.yml`, `presets/analyst/agent.cordis.yml`, and
  `presets/critic/agent.cordis.yml` mount `tool-web` with `fetch: true`.
- There is no `research/` directory in the run template, no `bsim research`
  command, and no H0 preview field in `RUN.md` or the intake skill.
- `docs/guides/61-run-playbook.md` starts a run and never mentions research
  authorization.
- `basis.mjs` has no `bounded_acquisition` route; the route field is free text.
- The old evidence is
  `<old-harness>/charter/BOUNDED_WEB_ACQUISITION.md`
  (plan/results, H0 preview, A0 execution, H1 freeze) and
  `playbook/bounded-web-acquisition.md`.
- The original's flagship run never used this subsystem (blank plan/results), so
  the port should be a thin, actually-used approval/provenance layer, not a
  network stack.

## 未决问题

- Execution carrier: reuse DSH's `web_fetch` tool from the Lead only, or add a
  `bsim research` command that writes plan/results and lets the Lead fetch? The
  former is DSH-native; the latter is auditable.
- Storage: `research/RESEARCH_PLAN.md` + `RESULTS.md` with URLs/hashes, or a
  JSON plan plus Markdown. Keep bytes out of the run bundle unless needed.
- Limits: max 5 requests, 2 MiB/response, 10 MiB/batch, 10 s timeout? These are
  reasonable defaults; make them explicit.
- Allowlist: exact host per request, no wildcards, no redirects off the host.
- Does a captured source enter Basis immediately, or only after H1 selection?
  The latter; capture is not evidence.
- How does this interact with the source-ledger issue? Research results create
  `url` sources with `evidence_ready` only after review; the ledger is the
  consumer.

## 下一步

One `run-protocol`/source change plus preset narrowing. Red tests:

- a `web_fetch` call from analyst/critic is denied by tool face (config test);
- an unconfirmed request set is not executable;
- a result row without URL/hash/retrieved_at fails;
- a post-H1 fetch attempt fails.

A probe can exercise the approved-batch path without a model if the fetch is
stubbed; a live fetch remains a controlled observation.

## 方案与取舍

- Do not import DNS/TLS/redirect/content-type enforcement from the old harness;
  DSH owns the transport. Port only approval, limits, provenance, and freeze.
- Do not add a second research agent or a subagent with network access; the old
  rule "Main Agent only" is the right default.
- Do not make research mandatory. Many BPs are answerable locally; no approval
  is a normal path.
- A public source does not become a settled claim by being fetched; it must pass
  the source ledger and D-ID readiness.

## 验收标准

- A research plan names the gap, exact URLs, approved domains, purpose, limits,
  and output handling; a human confirms it at H0.
- Only the Lead/root session can fetch; analyst/critic/panelist/validator cannot.
- Results record URL, retrieved_at, content hash, license/quality/freshness, and
  a safe note; no raw sensitive content.
- Captured sources enter the source ledger; H1 freezes the selected set; a
  post-freeze fetch fails.
- A failed request is recorded as a gap, not retried indefinitely.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; a probe covers the
  stub path.

## Change map

- change_count: 1
- changes: 2026-10-22-bounded-research-batch
- why_this_many: one research contract plus preset narrowing; the transport
  stays DSH-owned
- not_split_because: a plan without execution is prose, and execution without a
  plan is the current unsafe state
- landing_order: 1/1

## 落地关联

- change: none yet
