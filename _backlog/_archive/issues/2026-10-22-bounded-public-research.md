# Issue: Govern public research as one approved batch

> 立卡: 2026-10-22 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

## 问题与期望结果

The old Harness retained one bounded public-research idea: a human sees a finite
preview (exact URLs, domains, limits, purpose, output handling) at H0; only the
Main Agent executes the confirmed batch silently; the captured sources carry
provenance; the H1 context freezes the result; no live fetch after that. The
current repo has web tools on three presets and no plan, approval, limit, or
provenance.

Expected: research is opt-in, finite, and auditable; sensitive material never
leaves the machine; a captured source has a hash, retrieval time, and
license/freshness; post-H1 fetching is rejected.

## 当前情况

- `presets/lead/agent.cordis.yml`, `presets/analyst/agent.cordis.yml`, and
  `presets/critic/agent.cordis.yml` mount `tool-web` with `fetch: true`.
- There is no `research/` directory in the run template, no `bsim research`
  command, and no H0 preview field in `RUN.md` or the intake skill.
- `docs/guides/61-run-playbook.md` starts a run and never mentions research
  authorization.
- `packages/bizsim-pack/src/lib/gates/basis.mjs` has no `research_batch` route;
  the route field is free text. I2 adds the route value; this issue is its
  consumer.
- `vendor/dsh/packages/web/tool-web` has **no URL allowlist and no per-call
  approval**; the provider blocks non-public destinations, but a model can send
  data to any public URL. The Lead preset has `fetchTimeoutMs` and
  `fetchMaxOutputChars` config, which bound time and output, not the URL set.
- The old evidence is
  `<old-harness>/charter/BOUNDED_WEB_ACQUISITION.md`
  (plan/results, H0 preview, A0 execution, H1 freeze) and
  `playbook/bounded-web-acquisition.md`.
- The original’s flagship run never used this subsystem (blank plan/results), so
  the port should be a thin, actually-used approval/provenance layer, not a
  network stack.

## 决议

**The Lead fetches only exact URLs from an H0-approved plan; `tools/pre-execute`
enforces the allowlist; `web_search` is disabled in governed research v1; the
H1 phase freezes by phase, not by a separate command. One change: `run-protocol`
+ a `simulation-basis` delta.**

Decisions:

- **Execution carrier:** the DSH `web_fetch` tool on the Lead, guarded by
  `ctx.on('tools/pre-execute')`. No second HTTP stack, no DNS/TLS/redirect
  enforcement of our own; DSH owns the transport. The guard is the approval and
  provenance layer.
- **v1 is fetch-only:** the Lead preset sets `search: false`; the guard denies
  `web_search` with “governed research v1 is fetch-only; add an approved URL”.
  A plan lists **exact URLs** (no wildcards, no host-only match). If a real run
  needs discovery, a later issue adds approved queries.
- **Plan artifacts:** `research/RESEARCH_PLAN.md` (human) +
  `research/plan.json` (machine): `{schema: 1, plan_id, gap_basis_refs,
  purpose, urls: [{url, purpose}], limits, output_handling, status:
  draft|approved, approved_by: DEC-*, approved_at}`. The human preview at H0
  shows the exact URLs, purpose, limits, and output handling.
- **Results artifacts:** `research/RESULTS.md` (human) +
  `research/results.json` (machine): `{url, retrieved_at, sha256, license,
  freshness, quality, note, source_id}`. The bytes stay out of the run bundle;
  only the metadata and the hash are kept.
- **Commands:** `bsim research plan` (validates and writes the plan),
  `bsim research approve` (human; records a `research_approve` decision with
  `approve|revise|reject` and sets `approved_by`), `bsim research record`
  (validates a result row and adds a `SRC-*` to `basis/sources.json` with
  `kind: url`, `readiness: reference_only`), and `bsim research accept`
  (after H1, sets the selected source to `evidence_ready` and records the
  reviewer). No separate `freeze` command.
- **Approval:** `research_approve` is a new decision type at `intake`/`framed`;
  a plan without an `approve` row is not executable. A `reject` means no
  research; a `revise` re-plans. H0 preview is part of the intake card.
- **Freeze by phase:** the guard allows web only before `reviewed` and with an
  approved plan; at `reviewed`/`candidates`/`validated`/`closed`, it denies. A
  rerun returns to `basis` and archives the plan/results (I8); a new plan is
  needed.
- **Source ledger:** a captured URL is a `SRC-*` with `readiness:
  reference_only`; it becomes `evidence_ready` only after the H1 review via
  `bsim research accept`. A public source does not become a settled claim by
  being fetched; I5’s D-ID readiness rule is the consumer.
- **Restricted material:** I2’s guard already denies all web when the run has a
  `restricted` source; this issue keeps that rule and does not add an exception.
- **Limits:** the plan records intended limits; the enforceable ones are the
  Lead preset’s `fetchTimeoutMs`/`fetchMaxOutputChars` and the finite URL list
  (≤5 URLs by plan convention). Do not add a byte counter or a request counter
  in pack code: no second event store, and the allowlist already bounds the
  batch.
- **Residual redirect risk:** the guard sees the initial URL; the provider
  follows redirects within public destinations. Do not build a redirect
  inspector. Record the risk in the change design; if a real need appears, it is
  a DSH web-service feature, not a pack stack.

## 方案与取舍

- Do not import DNS/TLS/redirect/content-type enforcement from the old harness;
  DSH owns the transport. Port only approval, limits, provenance, and freeze.
- Do not add a second research agent or a subagent with network access; the old
  rule “Main Agent only” is the right default. The preset tool face is the role
  separation; the guard is the batch.
- Do not make research mandatory. Many BPs are answerable locally; no approval
  is a normal path.
- A public source does not become a settled claim by being fetched; it must pass
  the source ledger and D-ID readiness.
- `web_search` is rejected for v1: exact URLs are the auditable unit; a search
  query is not a stable source. Revisit with an approved-query plan if a real
  run needs discovery.
- No separate freeze command: the phase is the freeze, so a run cannot fetch
  after H1 even if the plan file says approved. This is simpler and stronger than
  a mutable status field.
- The guard cannot count bytes/requests without a second event store; the finite
  URL list is the bound. Be honest about this instead of pretending a counter.

## 未决问题

None blocking. The change design owns the exact plan/result JSON shape, the
guard’s run/session lookup, and the `research_approve` row format. The redirect
risk is accepted and recorded; it is not a blocker for public, non-sensitive
research.

## 下一步

One change (`run-protocol` + `simulation-basis` delta), with the preset and host
guard. Red tests first:

- a `web_fetch` from analyst/critic is denied by the tool face (config test; I2
  already removes it, this test keeps it);
- a `web_fetch` from the Lead without an approved plan is denied by the guard;
- a `web_fetch` to a URL not in the plan is denied; an exact URL is allowed;
- `web_search` is denied in v1 (guard unit test);
- a fetch at `reviewed`+ is denied (phase freeze);
- a result row without URL/hash/retrieved_at fails;
- a result for a `restricted` run is denied; a `secret` source is already I2;
- `bsim research accept` sets `evidence_ready` only with a reviewer; the source
  ledger gets a `reference_only` row on record.

A probe can exercise the approved-batch path without a model if the fetch is
stubbed; a live fetch remains a controlled observation.

## 验收标准

- A research plan names the gap, exact URLs, purpose, limits, and output
  handling; a human approves it at H0 with a `research_approve` decision.
- Only the Lead/root session can fetch; analyst/critic/panelist/validator cannot
  (tool face); the guard denies an unapproved URL, an unapproved plan, a
  post-H1 fetch, and `web_search`.
- Results record URL, retrieved_at, content hash, license/quality/freshness, and
  a safe note; no raw sensitive content; a missing field fails.
- Captured sources enter the source ledger as `reference_only`; `bsim research
  accept` with a reviewer makes them `evidence_ready`; the H1 phase freezes
  fetching.
- A failed request is recorded as a gap, not retried indefinitely.
- `pnpm verify`, `pnpm test`, `pnpm openspec:check` green; a stub probe covers
  the approved/denied paths. A live fetch is reported only when actually run.

## 依赖与顺序

- Depends on: I2 (source ledger, restricted-source guard, `research_batch` route),
  I3 (H0 frame/approval and the review route). I9 consumes both.
- Unlocks: an evidence gap can be filled without silent egress; the source
  ledger and I5’s D-ID readiness are the consumers.
- Must follow I2 and I3. A plan without a source ledger has nowhere to put the
  result; an approval without H0 has no frame to approve against.
- L2/L3 approval: network/security behavior; the human approves the change set.
- See [sequencing](../research/programs/bizsim-harness-gap/sequencing.md) §2–§5.

## Change map

- change_count: 1
- changes: 2026-10-22-bounded-research-batch
- why_this_many: one research contract plus the preset/guard enforcement; the
  transport stays DSH-owned
- not_split_because: a plan without execution is prose, and execution without a
  plan is the current unsafe state; the source ingestion is the same contract’s
  output
- landing_order: 1/1 (after I2 and I3)

## 落地关联

- change: `2026-10-22-bounded-research-batch` (archived 2026-10-22)
