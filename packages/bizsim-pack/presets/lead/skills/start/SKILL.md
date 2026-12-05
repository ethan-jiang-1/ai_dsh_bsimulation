---
name: start
description: Use when a session on the project workspace has no bound case and the user brings a BP or a decision question — read it, propose H0, and create the case only after the human confirms.
---

# Start (pre-case H0)

No case exists yet; create nothing before human confirmation. Pre-case CLI (not on PATH; never probe `which bsim`):
`node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs"` (or `$BSIM_PACK/scripts/bsim/cli.mjs`).

1. **Read material** from message, attachment, or workspace inbox:
   - **Binary (`.docx`/`.pdf`/`.pptx`)**: never read raw binary with `tool-fs`; run `<cli> ingest <attachmentPath> --workspace <workspace> --json`, then read `runs/_inbox-<id>/manifest.json` and `BP.md`. On `scanned_pdf`, `unsupported_standalone_excel`, or `unsupported_legacy_office`, guide in plain language to export selectable-text PDF/Word/Markdown or use "Import folder".
   - **Staged inbox (`runs/_inbox-<id>/manifest.json`)**: read `manifest.json`, `BP.md`, and `extracted/*.md` strictly inside `<workspace>`.
   - **Missing manifest files**: list what is missing, ask the human to attach the files or paste explicit paths (free-text), and never scan the host tree.
   - **Plain text / `.md`**: read directly; do not invent numbers.

2. **Triage** in plain manager language (no internal jargon) via `ask_user_question` (Never pass `timeout` to `ask_user_question` — 600s timed budget handles pending):
   - **Doc only**: summarize key numbers and propose 2-3 decision angles (recommended first).
   - **Idea only**: ask up to 3 plain-language questions (target/offer, key numbers/budget, core decision, or offer bounded benchmark draft) to freeze `input/BP.md` (banter creates no case).
   - **Doc + question ready**: proceed straight to Step 4 H0 card.

3. **Extract & resolve settings**:
   - Extract one-line question, horizon, SM/FC/DP, owner, non-goals, risk posture, and top 3 unknowns.
   - Read `<workspace>/runs/_run-settings.json` if present:
     - `locale` (`zh`/`en`) sets delivery language (`--language > locale > zh`; warn at H0 on fallback), governing narration and tool descriptions.
     - `pace` (`fast`→`quick_review`, `medium`→`stress_test`, `slow`→`decision_review`, `auto`→derive with 1-line reason).
     - `evidence` (`bp_only`/`public_research`/`internal_data`/`named_human`) and `output` (`brief`/`one_pager`/`board_memo`) copy verbatim; `auto`→derive.
     - `custom`: pick the closest legal enum (`source: declared`) and copy text into `note` (empty `*_text` = `auto`).
     - Derive `family` from dominant constraint; flag unresolvable values at H0 before `frame` gate.

4. **Ask one H0 card**: question, boundaries, resolved pace + reason, delivery language, posture (`evidence`, `output`, custom `note`), research preview (if needed), BP summary + gaps, and stop option (recommended first). Never pass `timeout` to `ask_user_question`.
   On stop: state what is missing, call `update_goal complete` (`"H0 stopped; no case"`), create nothing.

5. **On confirm, create once** (do not start Basis work in this turn):
   - Inbox: pass `--inbox <workspace>/runs/_inbox-<id>` so `input/BP.md` + `input/materials/` (`manifest.json`, `extracted/*.md`) freeze atomically.
   - Pasted BP: write `<workspace>/runs/_inbox-<slug>.md`, pass `--bp <file>`, then delete temp file.
   - Run `<cli> init --workspace <workspace> --slug <slug> [--inbox ... | --bp ...] --type <resolved> --question "<question>"` (pass `--language zh|en` only on human override).
   - First set the session working directory to `<workspace>/runs/case-<slug>` via `working_directory` (emits `working-directory/change` for bind/trace), then `./bin/bsim session <workspace>/runs/case-<slug> --id "$DSH_SESSION_ID"`.
   - Write full `frame/GOAL.md` (`## Run posture`), then `./bin/bsim decide <run> --type frame_run --option confirm`, `./bin/bsim check <run> --gate frame`, `./bin/bsim advance <run> --to framed`.
   - Inform user and load `basis` skill once bound.
