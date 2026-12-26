---
name: deliver
description: Use when the human has decided to close or adopt and the Lead must produce the decision brief, run final gates, present, and publish.
---

# Deliver

1. The H1 `review_route` must exist at `reviewed`: `finalize`, or `candidates`
   after the case reaches `validated`. If it is `stop`, do not deliver. If the
   case is already `closed`, skip to step 6 (present/publish); do not record H2
   again.
2. Record H2 only at the route's allowed phase: a candidate route at
   `validated` after the aggregate PEV gate passes for every confirmed member;
   a no-candidate `finalize` route at `reviewed`. A
   retry-exhausted candidate route is terminal-blocked: record no H2 and hand
   off to human review or a new case.
   `./bin/bsim decide <run> --type candidate_disposition --option <adopt|revise|alternative|reject>`
   (`--owner operator` when the answer was prepared). Pass the optional
   "what tipped it" rationale as `--note <text>`. For `decision_review`, run
   PEV-C on each confirmed set member and pass `--candidate <id>` for a
   multi-member comparison set (`comparison_round >= 1`, no single
   `state.active_candidate`; omit or match `--candidate` only when
   `state.active_candidate` is already fixed); a non-candidate run records
   `none`.
   For a run without candidates, H1 route and H2 disposition are separate
   cards: after the H1 `finalize` answer, ask one independent H2 card offering
   `adopt|revise|alternative|reject`, then record that row with candidate
   `none`. A pending or timed-out H2 answer writes no row.
3. Prefill `deliverables/FINAL.md` from the v9 template after H2 via
   `./bin/bsim scaffold final <run> --write`, then run
   `./bin/bsim brief <run> --write --sync-final` so the brief region,
   `outcome_kind`, `## Scenario table`, and `## Human decision record` stay
   in sync. For a v8 or earlier case, write the twelve
   sections with one-minute summary and skip the brief render.
   Add `- outcome_kind: adopted|revised|alternative|rejected` matching the H2
   option. The evidence map is a `claim | basis | judgment | decision | evidence`
   table; key judgments and the source map cite only accepted/revised D-IDs.
   FINAL may be written from `reviewed` once H2 exists; `closed` is terminal.
4. Every material claim cites B-*, D-*, or an evidence file. No unsourced
   numbers. The `Human decision record` cites a real `DEC-*`; `Open gaps` has
   content (write `none` when there is none).
5. Inspect readiness with `bizsim_state`, run `bizsim_check` or `./bin/bsim check <run> --gate brief` and `--gate final`, then
   `./bin/bsim advance <run> --to closed` (it also runs `structure`).
6. Call `present` on `deliverables/FINAL.md`.
7. Run `./bin/bsim publish <run>`; it verifies the session log's
   `deliverables/presented` record for FINAL. No present = no publish.
8. Do not rewrite state or decisions to make the brief look cleaner.
9. After `publish` succeeds, call `update_goal` action `complete` on the run
   goal. If a concrete hard stop prevents completion, mark the goal `blocked`
   with that condition; never mark complete before publish.
