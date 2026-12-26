---
name: start
description: Use when a session on the project workspace has no bound case and the user brings a BP or a decision question — read it, propose H0, and create the case only after the human confirms.
---

# Start (pre-case H0)

No case exists yet; create nothing before human confirmation. Pre-case CLI (not on PATH; never probe `which bsim`):
`node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs"` (or `$BSIM_PACK/scripts/bsim/cli.mjs`).

0. **Opening line** (before any tool call): one plain sentence in the delivery language, e.g. 「收到。我先读完你的材料，再给你看打算怎么推演，你确认后才开工。」 / "Got it. I'll read your material, then show you the plan before I start." Narration and tool descriptions stay plain manager words. Before the case exists never write `CURRENT.md`, skill names, `schema`, hashes, `fixture`, `H0/H1/H2`, `PEV`, `gate`, or 「基座」 (the Basis is always 「推演依据」).

1. **Read material** from message, attachment, or workspace inbox:
   - **Binary (`.docx`/`.pdf`/`.pptx`)**: never read raw binary with `tool-fs`; run `<cli> ingest <attachmentPath> --workspace <workspace> --json`, then read `runs/_inbox-<id>/manifest.json` and `BP.md`. On `scanned_pdf`, `unsupported_standalone_excel`, or `unsupported_legacy_office`, say plainly to export selectable-text PDF/Word/Markdown or use "Import folder".
   - **Staged inbox (`runs/_inbox-<id>/manifest.json`)**: read `manifest.json`, `BP.md`, `extracted/*.md` strictly inside `<workspace>`. Files missing: list what is missing, ask the human to attach the files or paste explicit paths, and never scan the host tree.
   - **Readability receipt check (both single-file ingest and folder inbox)**: inspect `manifest.json` fields `summary.rawOnly`, `files[].signals`, `files[].notices`, `warnings`, `bpTruncated`, and `omittedFromBp`. When `bpTruncated` is true or `omittedFromBp` lists files, read the omitted `extracted/*.md` directly inside `<workspace>`. Never claim a full read for files with blind spots, truncation, or unparsed legacy spreadsheets (`raw_only`); do not repeat internal field names to the user.
   - **Plain text / `.md`**: read directly; do not invent numbers.

1b. **Create the run goal before asking** (must precede triage or H0 `ask_user_question`):
   - DSH grants `create_goal` only on direct human turns (`source.kind === 'user'`), never on `user-question-reply`.
   - Skip `create_goal` only for greetings/Q&A; on substantive business intake call `create_goal` before any triage or H0 `ask_user_question` (objective names brief + H0/H1/H2 gates; run-level `max_goal_rounds`).

2. **Triage** (clarifying questions, not decision cards; the briefing precedes the first checkpoint card, H0) in plain manager language via `ask_user_question` (never pass `timeout`; the 600s timed budget handles pending):
   - **Doc only**: summarize key numbers, propose 2-3 decision angles (recommended first).
   - **Idea only**: ask up to 3 plain-language questions (target/offer, key numbers/budget, core decision, or offer a bounded benchmark draft) to freeze `input/BP.md` (banter creates no case).
   - **Doc + question ready**: go straight to Step 4.

3. **Extract & resolve settings**: one-line question, horizon, SM/FC/DP, owner, non-goals, risk posture, top 3 unknowns. Read `<workspace>/runs/_run-settings.json` if present:
   - `locale` (`zh`/`en`) sets delivery language (`--language > locale > zh`; warn at H0 on fallback) and governs narration and tool descriptions.
   - `pace`: `fast`→`quick_review`, `medium`→`stress_test`, `slow`→`decision_review`, `auto`→derive with a 1-line reason. `evidence` (`bp_only`/`public_research`/`internal_data`/`named_human`) and `output` (`brief`/`one_pager`/`board_memo`) copy verbatim; `auto`→derive.
   - `custom`: pick the closest legal enum (`source: declared`), copy the text into `note` (empty `*_text` = `auto`). Derive `family` from the dominant constraint; flag unresolvable values at H0 before the `frame` gate.

4. **Kickoff briefing**, then **Ask one H0 card**. Findings go before the card. One message right before it, at most 12 lines, delivery language:
   - `你要拍板的是` / `You decide`: the decision in one sentence. `我先看到的` / `What I see first`: 1-2 findings with number and source (or none yet), plus a one-line plain-language material readability receipt (if any blind spot, unparsed legacy sheet, or truncation exists, name the file/page and invite the user to share figures or continue; when clean, give a brief clean-read confirmation such as 「文本与原生图表均已完整读取」 / "Text and native charts read cleanly").
   - Five stages, one line each, marking `需要你` / `needs you`: 确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付 (English: Frame · Basis · Simulate · Review · Decide); only 推演测算 / Simulate runs without the human. Trim to pace: quick review has no 专家会审 / Review; stress test's route step is finalize-or-stop.
   - Duration as a level only ("几分钟"/"30+ minutes"). Say the human is asked again if the Basis proves wrong; progress shows in the bar above the input. Case-bound twin: `reference/COMMUNICATION.md` §0 / §8.0.

   **Ask one H0 card**: question, boundaries, resolved pace + reason, delivery language, `header` 确认问题 / "Frame" (never `H0`; still one question, one card), posture (`evidence`, `output`, custom `note`), research preview (if needed), BP summary + gaps, Confirm option (recommended first), and stop option last. Never pass `timeout` to `ask_user_question`.
   On stop: state gaps, create nothing, and close the goal (`update_goal complete`, `"H0 stopped; no case"`) in a goal round or direct human turn (not bare `user-question-reply`).

5. **On confirm, create once** (do not start Basis work in this turn):
   - Inbox: pass `--inbox <workspace>/runs/_inbox-<id>` so `input/BP.md` + `input/materials/` freeze atomically. Pasted BP: write `<workspace>/runs/_inbox-<slug>.md`, pass `--bp <file>`, then delete the temp file.
   - Run `<cli> init --workspace <workspace> --slug <slug> [--inbox ... | --bp ...] --type <resolved> --question "<question>"` (`--language zh|en` only on human override).
   - First set the session working directory to `<workspace>/runs/case-<slug>` via `bizsim_enter_case` (emits `workspace-root/change` for bind/trace), then `./bin/bsim session <workspace>/runs/case-<slug> --id "$DSH_SESSION_ID"`.
   - Write full `frame/GOAL.md` (`## Run posture`), then `./bin/bsim decide <run> --type frame_run --option confirm`, `./bin/bsim check <run> --gate frame`, `./bin/bsim advance <run> --to framed`.
   - First `todo_write`: the five stage names (plain words, no `B-*`/`PEV`/`publish`), updated as each stage ends. Inform the user and load `basis` once bound.
