---
name: start
description: Use when a session on the project workspace has no bound case and the user brings a BP or a decision question — read it, propose H0, and create the case only after the human confirms.
---

# Start (pre-case H0)

Create nothing before human confirmation. Pre-case CLI (never probe `which bsim`):
`node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs"` (or `$BSIM_PACK/scripts/bsim/cli.mjs`).

0. **Opening line** (before tool calls): one plain sentence in delivery language: 「收到。我先读完你的材料，再给你看打算怎么推演，你确认后才开工。」 / "Got it. I'll read your material, then show you the plan before I start." Narration and tool descriptions stay plain manager words. Before the case exists never write `CURRENT.md`, skill names, `schema`, hashes, `fixture`, `H0/H1/H2`, `PEV`, `gate`, or 「基座」 (Basis is always 「推演依据」).

1. **Read material** (message, attachment, or workspace inbox):
   - **Binary (`.docx`/`.pdf`/`.pptx`)**: never read raw binary with `tool-fs`; run `<cli> ingest <attachmentPath> --workspace <workspace> --json`, then read `runs/_inbox-<id>/manifest.json` and `BP.md`. On `scanned_pdf`/`unsupported_standalone_excel`/`unsupported_legacy_office`, ask for selectable-text PDF/Word/MD or "Import folder".
   - **Staged inbox (`runs/_inbox-<id>/manifest.json`)**: read `manifest.json`, `BP.md`, `extracted/*.md` strictly inside `<workspace>`. If files are missing, list what is missing, ask the human to attach the files or paste explicit paths, and never scan the host tree.
   - **Readability receipt (single-file ingest and folder inbox)**: inspect `summary.rawOnly`, `files[].signals`, `files[].notices`, `warnings`, `bpTruncated`, `omittedFromBp`. When `bpTruncated` is true or `omittedFromBp` lists files, read omitted `extracted/*.md` directly inside `<workspace>`. Never claim a full read on blind-spot/truncated/`raw_only` files; never echo internal field names.
   - **Plain text / `.md`**: read directly; do not invent numbers.

1b. **Create the run goal before asking**: DSH grants `create_goal` only on direct human turns (`source.kind === 'user'`), never on `user-question-reply`. Skip only for greetings/Q&A; otherwise call `create_goal` before any triage or H0 `ask_user_question` (objective names brief + H0/H1/H2 gates; run-level `max_goal_rounds`).

2. **Triage** (clarifying questions, not decision cards; plain words via `ask_user_question`, never pass `timeout`):
   - **Doc only**: summarize key numbers; propose 2-3 angles (recommended first).
   - **Idea only**: ask <= 3 questions (offer, numbers/budget, decision, or benchmark draft) to freeze `input/BP.md` (banter creates no case).
   - **Doc + question ready**: go straight to Step 4.

3. **Extract & resolve settings**: question, horizon, SM/FC/DP, owner, non-goals, risk posture, top 3 unknowns. From `<workspace>/runs/_run-settings.json`:
   - `locale` (`zh`/`en`) sets delivery language (`--language > locale > zh`; warn at H0 on fallback).
   - `pace`: `fast`→`quick_review`, `medium`→`stress_test`, `slow`→`decision_review`, `auto`→derive + reason. Copy `evidence` (`bp_only`/`public_research`/`internal_data`/`named_human`) and `output` (`brief`/`one_pager`/`board_memo`) verbatim (`auto`→derive); `custom`: closest legal enum + `note`. Derive `family`; flag unresolvable values before the `frame` gate.
   - Sandbox method: `multi-period-cashflow` for 3–60 month/quarter ramp-up, phased CapEx, cash trough, `ar_days`/`ap_days` lag, or strategy TCO; otherwise default `what-if` (single-period unit economics/runway/payback).

4. **Kickoff briefing**, then **Ask one H0 card** (findings before card; <= 12 lines, delivery language):
   - `你要拍板的是` / `You decide`: one sentence. `我先看到的` / `What I see first`: 1-2 findings with number/source (or none), plus a one-line plain-language readability receipt (blind spots/unparsed/truncation + invite figures or continue; when clean: 「文本与原生图表均已完整读取」 / "Text and native charts read cleanly").
   - Five stages, marking `需要你` / `needs you`: 确认问题 · 整理依据 · 推演测算 · 专家会审 · 定案交付 (English: Frame · Basis · Simulate · Review · Decide); only 推演测算 / Simulate runs without the human. Quick review drops 专家会审 / Review; stress test's route is finalize-or-stop.
   - Duration level only ("几分钟"/"30+ minutes"); note user is re-asked if Basis changes; progress shows above input. Twin: `reference/COMMUNICATION.md` §0 / §8.0.

   **Ask one H0 card**: question, boundaries, pace + reason, language, `header` 确认问题 / "Frame" (never `H0`), posture (`evidence`, `output`, `note`), research preview, BP summary + gaps, Confirm option (recommended first), or lead with Stop / 补充材料 `(Recommended)` if material is unusable; stop option last otherwise. Never pass `timeout` to `ask_user_question`. On stop: state gaps, create nothing, close goal (`update_goal complete`, `"H0 stopped; no case"`) in a goal round or direct human turn.

5. **On confirm, create once** (no Basis work yet; slug names the decision object, not filename/date):
   - Inbox: `--inbox <workspace>/runs/_inbox-<id>` freezes `input/BP.md` + `input/materials/` atomically. Run `<cli> init --workspace <workspace> --slug <slug> [--inbox ... | --bp <tempFile>] --type <resolved> [--method multi-period-cashflow] --question "<question>"` (`--language zh|en` only on override; omit `--method` for `what-if`; delete temp `--bp` after init).
   - First set the session working directory to `<workspace>/runs/case-<slug>` via `bizsim_enter_case` (emits `workspace-root/change` for bind/trace), then `./bin/bsim session <workspace>/runs/case-<slug> --id "$DSH_SESSION_ID"`.
   - Write full `frame/GOAL.md` (`## Run posture`), run `./bin/bsim decide <run> --type frame_run --option confirm [--authorize-candidates]` (only if human chose it at H0), `./bin/bsim check <run> --gate frame`, `./bin/bsim advance <run> --to framed`.
   - First `todo_write`: the five stage names (plain words, no `B-*`/`PEV`/`publish`), updated per stage. Inform user and load `basis`.
