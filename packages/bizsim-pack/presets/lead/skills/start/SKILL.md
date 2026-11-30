---
name: start
description: Use when a session on the project workspace has no bound case and the user brings a BP or a decision question — read it, propose H0, and create the case only after the human confirms.
---

# Start (pre-case H0)

There is no case yet. Do not create one before the human confirms.

1. Read the BP from the latest user message or attachment. Do not invent numbers;
   list the claims, numbers, assumptions and gaps you can see.
1b. If the BP is a manifest whose referenced body files are not in the workspace
   or the attachment store, do not search the filesystem: list exactly what is
   missing and ask the human to attach the files or paste explicit paths
   (request free-text input). Human-given absolute paths are legal inputs;
   never scan the host tree to find material yourself.
2. Extract the decision question (one line), time horizon, success measures,
   fixed constraints, decision preferences, decision owner, non-goals, risk
   posture, and the top 3 unknowns.
3. Read `<workspace>/runs/_run-settings.json` if it exists. `pace` maps
   `fast` → `quick_review`, `medium` → `stress_test`, `slow` → `decision_review`;
   `auto` (or no file) lets you derive; `custom` uses `pace_text` and must be
   echoed. `evidence` and `output` feed the posture; `auto` lets you derive.
   The same file carries `locale` (`zh` or `en`), the interface language the
   client last observed. The delivery language follows the interface: `en`
   locale → English prose, `zh` → Chinese. It also governs tool-call
   descriptions and inter-step narration from the very first command: write
   those in the resolved delivery language, keeping commands and paths as-is. `bsim init` resolves it itself in
   this order — explicit `--language` > recorded `locale` > `zh` — so never
   guess it from the BP or the UI copy you happen to see. If the file has no
   `locale`, the H0 card must say the delivery language falls back to `zh`.
3b. Resolve the settings into a legal posture and pace through this one table;
   never copy a settings token into the posture:
   - pace: `fast` → `quick_review`, `medium` → `stress_test`, `slow` →
     `decision_review`; `auto` / `custom` → derive and say why.
   - evidence / output: `bp_only`, `public_research`, `internal_data`,
     `named_human` and `brief`, `one_pager`, `board_memo` copy verbatim;
     `auto` → derive.
   - `custom`: pick the closest legal enum, keep `source: declared`, and copy
     the human's text into that row's `note`; an empty `*_text` is not a
     requirement, so treat it as `auto`.
   `family` is always derived from the question's dominant constraint, not the
   BP template. For the pace, `自动` → one of `快` (quick_review), `中速`
   (stress_test), `慢` (decision_review) with one line of reasoning. Default
   `自动` → `中速` only when the BP and the question justify a panel + red
   team; otherwise say why not. If a settings value cannot resolve to a legal
   value, say which at H0 and ask; do not let `bsim check --gate frame` be the
   first place the mismatch appears.
4. Ask one H0 card: the question, the boundaries, `自动 → <pace>` with the reason,
   the delivery language (interface → `zh`/`en`), the resolved posture
   (`evidence`, `output`, and any custom requirement in its `note`), the
   research preview (if a decision-critical fact is missing, an approved URL
   batch), the BP summary + top gaps, and a stop option. Recommended option
   first. Never pass `timeout` to `ask_user_question` — the preset's 600s
   timed budget returns pending at the deadline; an unbounded ask strands the
   queued answer.
5. On stop: say what is missing, call `update_goal complete` with note "H0 stopped; no case", and stop. Create nothing; do not leave the run goal active.
6. On confirm, create the case once, from the BP you read. **Create before
   reading any Basis, evidence, or method reference — those belong to the next
   phase; do not start Basis work in this turn:**
   - write the BP to `<workspace>/runs/_inbox-<slug>.md` (create `runs/` if needed);
   - `node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" init --workspace <workspace> --slug <slug> --bp <file> --type <resolved> --question "<question>"`
     (the product CLI is not on PATH and `./bin/bsim` does not exist before `init`; do not probe with `which bsim` or `ls` — if `BSIM_PACK` is set, `$BSIM_PACK/scripts/bsim/cli.mjs` is the same CLI).
     Do not pass `--language` unless the human explicitly chose a different
     delivery language in H0; then pass `--language zh|en`. The recorded
     `locale` is the source; `init` logs `language_source=settings|default` and
     warns when it falls back;
   - set the session working directory to `<workspace>/runs/case-<slug>` with the
     `working_directory` tool; this emits the `working-directory/change` the bind
     and trace/publish proofs require. A fresh session has no such change, so
     `bsim session` must come after this step, not before;
   - `./bin/bsim session . --id "$DSH_SESSION_ID"` (from the project root before
     entering the run directory, `<workspace>/runs/case-<slug>/bin/bsim session <workspace>/runs/case-<slug> --id "$DSH_SESSION_ID"` is equivalent);
   - remove `<workspace>/runs/_inbox-<slug>.md`.
7. Write the full `<run>/frame/GOAL.md` from the BP you already read (objective,
   intended outcome, SM/FC/DP rows, owner, non-goals, risk posture, and
   `## Run posture`). Do not do new research or Basis work here. The posture is
   `family` (derived, with a note), `evidence` and `output` (declared).
8. Record the H0 answer: `./bin/bsim decide <run> --type frame_run --option confirm`,
   then `./bin/bsim check <run> --gate frame`, then `./bin/bsim advance <run> --to framed`.
9. Tell the user the case is created and the next step is the Basis. Load the
   `basis` skill when the run is bound; do not ask H0 again.
