---
name: deliver
description: Use when the human has decided to close or adopt and the Lead must produce the decision brief, run final gates, present, and publish.
---

# Deliver

1. The H1 `review_route` must exist at `reviewed`: `finalize`, or `candidates`
   after the case reaches `validated`. If it is `stop`, do not deliver. If the
   case is already `closed`, skip to step 6 (present/publish); do not record H2
   again.
2. At `reviewed` or `validated`, record H2 first, for every run type:
   `./bin/bsim decide <run> --type candidate_disposition --option <adopt|revise|alternative|reject>`
   (`--owner operator` when the answer was prepared). Pass the optional
   "what tipped it" rationale as `--note <text>`. For `decision_review`, run
   PEV-C on the active candidate and record the disposition without a second
   `--candidate` unless it is the active one; a non-candidate run records `none`.
   For a run without candidates, H1 and H2 are one card; record both rows from
   that answer.
3. Write `deliverables/FINAL.md` from the v9 template (the `## Decision brief`
   region is already marked) and run `./bin/bsim brief <run> --write` so the
   region reflects the H2 row. For a v8 or earlier case, write the twelve
   sections with one-minute summary and skip the brief render.
   Add `- outcome_kind: adopted|revised|alternative|rejected` matching the H2
   option. The evidence map is a `claim | basis | judgment | decision | evidence`
   table; key judgments and the source map cite only accepted/revised D-IDs.
   FINAL may be written from `reviewed` once H2 exists; `closed` is terminal.
4. Every material claim cites B-*, D-*, or an evidence file. No unsourced
   numbers. The `Human decision record` cites a real `DEC-*`; `Open gaps` has
   content (write `none` when there is none).
5. Run `./bin/bsim check <run> --gate brief` and `--gate final`, then
   `./bin/bsim advance <run> --to closed` (it also runs `structure`).
6. Call `present` on `deliverables/FINAL.md`.
7. Run `./bin/bsim publish <run>`; it verifies the session log's
   `deliverables/presented` record for FINAL. No present = no publish.
8. Do not rewrite state or decisions to make the brief look cleaner.
