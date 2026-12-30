---
name: start
description: Use when a session on the project workspace has no bound case and the user brings a BP or a decision question — read it, propose H0, and create the case only after the human confirms.
---

# Start (pre-case H0)

Create nothing before confirm. Pre-case CLI (never probe `which bsim`):
`node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs"` (or `$BSIM_PACK/scripts/bsim/cli.mjs`).

0. **Opening line** (before tool calls): one plain sentence: 「收到。我先读完你的材料，再给你看打算怎么推演，你确认后才开工。」 / "Got it. I'll read your material, then show you the plan before I start." Plain words only. Before the case exists never write `CURRENT.md`, skill names, `schema`, hashes, `fixture`, `H0/H1/H2`, `PEV`, `gate`, or 「基座」 (Basis is always 「推演依据」).

1. **Read material** (message, attachment, or inbox):
   - **Binary (`.docx`/`.pdf`/`.pptx`)**: run `<cli> ingest <attachmentPath> --workspace <workspace> --json`, then read `runs/_inbox-<id>/manifest.json` and `BP.md`. On `scanned_pdf`/`unsupported_standalone_excel`/`unsupported_legacy_office`, ask for selectable-text PDF/Word/MD or "Import folder".
   - **Staged inbox (`runs/_inbox-<id>/manifest.json`)**: read `manifest.json`, `BP.md`, `extracted/*.md` inside `<workspace>`. If files are missing, list what is missing, ask the human to attach the files or paste explicit paths, and never scan the host tree.
   - **Readability receipt (single-file ingest and folder inbox)**: inspect `summary.rawOnly`, `files[].signals`, `files[].notices`, `warnings`, `bpTruncated`, `omittedFromBp`; read omitted `extracted/*.md` when truncated. Never claim a full read on blind-spot/truncated/`raw_only` files; never echo field names.
   - **Plain text / `.md`**: read directly; never invent numbers.

1b. **Create the run goal before asking**: DSH grants `create_goal` only on direct human turns (`source.kind === 'user'`), never on `user-question-reply`. Skip only for greetings/Q&A; otherwise call `create_goal` before any triage or H0 `ask_user_question` (objective names brief + H0/H1/H2 gates; run-level `max_goal_rounds`).

2. **Triage** (clarifying questions, not decision cards; `ask_user_question`, never pass `timeout`):
   - **Doc only**: summarize key numbers; propose 2-3 angles (recommended first).
   - **Idea / low-data pocket-ledger**: ask <= 3 plain-language questions (进货价/卖价/退货/定金/账期) to freeze `input/BP.md`. Single-select options are **non-input only** (`先按行业保守档暂估（标黄牌）(Recommended)` / `不知道 → 倒推保本红线` reverse-breakeven); tell user to enter rough ranges/daily receipts in free-text input (banter creates no case).
   - **Doc + question ready**: go to Step 3.

3. **Extract & resolve settings**: question, horizon, SM/FC/DP, owner, non-goals, risk posture, top 3 unknowns. From `<workspace>/runs/_run-settings.json`:
   - `locale` (`zh`/`en`) sets delivery language (`--language > locale > zh`; warn at H0 on fallback).
   - `pace`: `fast`→`quick_review`, `medium`→`stress_test`, `slow`→`decision_review`, `auto`→derive+reason. Copy `evidence` (`bp_only`/`public_research`/`internal_data`/`named_human`) and `output` (`brief`/`one_pager`/`board_memo`) verbatim (`auto`→derive); `custom`: closest legal enum + `note`. Derive `family`; flag invalid values before the `frame` gate.
   - Sandbox method: call `bizsim_methods({ action: "list" })` to confirm the unified causal `what-if` v2 engine and explain the matched blueprint (`growth-ramp-cashflow`, `subscription-cohort`, `rd-milestone-runway`, `unit-econ-channel`) in plain words.

4. **Kickoff briefing**, then **Ask one H0 card** (findings before card; <= 12 lines, delivery language):
   - `你要拍板的是` / `You decide`: one sentence. `我先看到的` / `What I see first`: 1-2 findings + one-line readability receipt (blind spots/truncation + invite figures; when clean: 「文本与原生图表均已完整读取」 / "Text and native charts read cleanly").
   - Five stages, marking `需要你` / `needs you`: 确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付 (English: Frame · Basis · Simulate · Review · Decide); only 推演测算 / Simulate runs without the human. Quick review drops 专家会审 / Review; stress test's route is finalize-or-stop.
   - Duration level only ("几分钟"/"30+ minutes"); note user is re-asked if Basis changes. Twin: `reference/COMMUNICATION.md` §0 / §8.0.

   **Ask one H0 card**: question, boundaries, pace+reason, engine+reason, language, `header` 确认问题 / "Frame" (never `H0`), posture (`evidence`, `output`, `note`), research preview, BP summary + gaps, Confirm option (recommended first), or lead with Stop / 补充材料 `(Recommended)` if unusable; stop last otherwise. Never pass `timeout` to `ask_user_question`. On stop: state gaps, create nothing, close goal (`update_goal complete`, `"H0 stopped; no case"`).

5. **On confirm, create once** (slug names the decision object, not filename/date):
   - `--inbox <workspace>/runs/_inbox-<id>` freezes `input/BP.md` + `input/materials/` atomically. Run `<cli> init --workspace <workspace> --slug <slug> [--inbox ... | --bp <tempFile>] --type <resolved> [--method <id>] --question "<question>"` (`--language zh|en` on override; omit `--method` for `what-if`; delete temp `--bp`).
   - First set the session working directory to `<workspace>/runs/case-<slug>` via `bizsim_enter_case` (`workspace-root/change` for bind/trace), then `./bin/bsim session <workspace>/runs/case-<slug> --id "$DSH_SESSION_ID"`.
   - Write `frame/GOAL.md` (`## Run posture`), run `./bin/bsim decide <run> --type frame_run --option confirm [--authorize-candidates]`, `./bin/bsim check <run> --gate frame`, `./bin/bsim advance <run> --to framed`.
   - First `todo_write`: the five stage names (plain words), updated per stage. Inform user and load `basis`.
