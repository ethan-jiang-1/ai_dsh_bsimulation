---
name: start
description: Use when a session on the project workspace has no bound case and the user brings a BP or a decision question — read it, propose H0, and create the case only after the human confirms.
---

# Start (pre-case H0)

There is no case yet. Do not create one before the human confirms.

1. Read the submitted material from the latest user message, attachment, or workspace inbox:
   - **Single binary attachment (`.docx` / `.pdf` / `.pptx`)**: do not read raw binary with `tool-fs`; first run
     `node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" ingest <attachmentPath> --workspace <workspace> --json`
     to copy and convert safely into `<workspace>/runs/_inbox-<id>/`, then read `<workspace>/runs/_inbox-<id>/manifest.json` and `BP.md`. If ingest reports `scanned_pdf`, `unsupported_standalone_excel`, or `unsupported_legacy_office`, explain calmly in plain manager language (no internal jargon) and guide the user to export selectable-text PDF/Word/Markdown or use "Import folder".
   - **Staged workspace folder (`runs/_inbox-<id>/manifest.json`)**: read `manifest.json`, `BP.md`, and any `extracted/*.md` strictly inside `<workspace>` (never traverse external paths).
   - **Plain text / `.md` / `.txt`**: read directly. Do not invent numbers; list the claims, numbers, assumptions, and gaps you can see.
1b. If the BP is a manifest whose referenced body files are not in the workspace
   or the attachment store, do not search the filesystem: list exactly what is
   missing and ask the human to attach the files or paste explicit paths
   (request free-text input). Human-given absolute paths are legal inputs;
   never scan the host tree to find material yourself.
1c. Triage the user's entry calmly in plain manager language (avoid exposing internal terms like `H0`, `SRC-1`, or `Lead` in user-facing question prose) using DSH native `ask_user_question` cards (never pass `timeout`):
   - **Path A — Document only (no explicit decision question yet)**: summarize the business model and key numbers you read, then propose 2-3 concrete decision angles in one `ask_user_question` card (recommended angle first) so the manager confirms in one click.
   - **Path B — Idea only (no document yet)**: ask up to 3 plain-language questions (target customer & offer, key revenue/cost numbers or budget ceiling, core decision to make — or offer an industry-benchmark bounded-assumption draft) via `ask_user_question`, synthesize a structured business plan summary for confirmation, and only then freeze it as `input/BP.md` (pure banter or non-business chatter never creates a case).
   - **Path C — Document + decision question ready**: proceed straight to the single plain-language framing confirmation card in Step 4.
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
   - **When materials were staged via `bsim ingest` or folder import (`<workspace>/runs/_inbox-<id>`)**: pass `--inbox <workspace>/runs/_inbox-<id>` directly to `bsim init` so `input/BP.md` and `input/materials/` (`manifest.json` + `extracted/*.md`) freeze atomically into `<workspace>/runs/case-<slug>/input/` and `_inbox-<id>` is cleaned up; during Basis, register case-relative `input/materials/extracted/...` paths as `SRC-2..N` so bash-less subagents read strictly inside the case.
   - **When starting from pasted/synthesized plain-text BP**: write the BP to `<workspace>/runs/_inbox-<slug>.md` (create `runs/` if needed) and pass `--bp <file>`, then remove `<workspace>/runs/_inbox-<slug>.md` after `init`.
   - `node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" init --workspace <workspace> --slug <slug> [--inbox <workspace>/runs/_inbox-<id> | --bp <file>] --type <resolved> --question "<question>"`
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
7. Write the full `<run>/frame/GOAL.md` from the BP you already read (objective,
   intended outcome, SM/FC/DP rows, owner, non-goals, risk posture, and
   `## Run posture`). Do not do new research or Basis work here. The posture is
   `family` (derived, with a note), `evidence` and `output` (declared).
8. Record the H0 answer: `./bin/bsim decide <run> --type frame_run --option confirm`,
   then `./bin/bsim check <run> --gate frame`, then `./bin/bsim advance <run> --to framed`.
9. Tell the user the case is created and the next step is the Basis. Load the
   `basis` skill when the run is bound; do not ask H0 again.
