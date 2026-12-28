---
name: intake
description: Use when a new BP arrives and the Lead must run H0 — write the frame, choose run type, confirm scope, and surface the top gaps before any simulation.
---

# Intake (H0)

0. Before H0 (on the initial direct human turn before any `ask_user_question`, never deferred to a `user-question-reply` turn), ensure one run goal exists via `create_goal`: objective names the
   published decision brief and the HITL contract (H0/H1/H2 are hard gates; a
   pending Ask is not permission to advance; complete after publish; block only
   for a concrete hard stop); set `max_goal_rounds` to a run budget, not a phase
   budget. Do not create a new goal after H1/H2.
1. Read the BP and `CURRENT.md`; do not simulate yet.
2. Extract: decision question, time horizon, success measures, fixed constraints,
   decision preferences, decision owner, non-goals, risk posture, top 3 unknowns.
3. Write `frame/GOAL.md` with stable ids (`SM-*`, `FC-*`, `DP-*`) and every
   section filled. No placeholders. Write the exact decision question, one line,
   to `RUN.md` `## Decision question`; `CURRENT.md` and `bsim list` read it. The
   frame stays in `GOAL.md`; do not duplicate it in `RUN.md`.
3b. In the same `## Run posture` table, declare `family` (one of
   `underwriting`, `strategic-positioning`, `operational-feasibility`,
   `decision-analysis`, `diligence`, `scenario-planning`), `evidence`
   (`bp_only`, `public_research`, `internal_data`, `named_human`) and `output`
   (`brief`, `one_pager`, `board_memo`). `source: derived` needs a one-line
   reason in `note`. Derive `family` from the question's dominant constraint,
   not from the BP template.
4. Report `run_type` (it was fixed at creation: `quick_review`, `stress_test`,
   or `decision_review`).
5. Run `./bin/bsim status <run>` to confirm the case is at `intake`.
5b. If a decision-critical fact is not in the BP, draft `research/plan.json`
   with `plan_id`, `status: "draft"`, `gap_basis_refs` (existing `B-*` ids),
   `purpose`, `urls` (exact https), `limits`, and `output_handling`. Write it
   with `./bin/bsim research plan <run> --file <plan.json>` once `B-*` ids exist
   (before `basis_authorize`); at H0 include the draft in the H0 card but
   approve it only after `basis`. The approval itself is human-only: ask the
   human to record it, or record it from outside the session — the fence denies
   `bsim research approve` and `bsim decide --type research_approve` to agents,
   so do not run either, and do not re-spell the approval another way.
   Do not fetch before approval; `web_search` is unavailable and `web_fetch` is
   exact-URL only.
6. Do NOT run `bsim check --gate frame` before H0 confirmation (`frame` gate requires `frame_run confirm`, recorded only in Step 7). Before the H0 card, share the plain-language kickoff briefing (<= 12 lines;
   see `start` / `reference/COMMUNICATION.md` §0 / §8.0). Ask one H0 card
   (`header` 确认问题 / `"Frame"`, never `H0`) with: run type, decision question,
   the frame summary (success
   measures, fixed constraints, decision preferences, owner, non-goals), the run
   posture (family / evidence / output), horizon and risk appetite, the research
   preview (if any), the BP summary + top gaps, and an optional
   candidate-drafting authorization choice.
   Recommended option first.
7. On confirm: `./bin/bsim decide <run> --type frame_run --option confirm`
   (`--owner operator` when the answer came from `human/ANSWERS.json`). Add
   `--authorize-candidates` only when the human explicitly chose to authorize
   candidate drafting in that same H0 answer; never from an operator-prepared
   answer or an omitted/timed-out one. Then `./bin/bsim advance <run> --to framed`.
8. Do not read unrelated files or start analysis before H0 is confirmed.
