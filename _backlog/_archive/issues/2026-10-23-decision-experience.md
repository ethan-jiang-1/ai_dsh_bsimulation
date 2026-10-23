# Issue: Decision experience — two surfaces and one decision moment

> 立卡: 2026-10-23 | 状态: 已结 | 类型: Feature | 毕业门: 已过 | 可关闭: 否

This is the **experience** card of the cockpit v2 program. It is the one to
argue with. The artifact contract and the transport have their own cards; this
card owns what the user sees, in what order, and what they are asked.

## 0. Review focus

Three questions, in this order:

1. **Does the moment sequence match how you actually decide?** The card proposes
   one decision moment for a run without alternatives, and a second only when
   you choose to build them.
2. **Is the two-surface split right?** A compact sidebar for the glance, a
   full-width `Decision` view for the case. The compact one is a subset, never a
   second narrative.
3. **Would you answer the ask card?** It is the only place the decision is taken;
   everything else is reading.

What would make me reject this: a dashboard, an always-on dock, an audit drawer,
a second answer path, a trust score, or six tables in a 390px column.

## 1. The job and the six questions

The user's job is **deciding**, not monitoring the run. The surface must answer,
at three speeds:

- **30 seconds** — the recommendation, the confidence and why, the one crux, the
  ask.
- **5 minutes** — the case, the countercase, what would change the answer, the
  gaps.
- **30 minutes / audit** — claim, source, hash, gates, panel, iteration, human
  decisions.

The six questions are the acceptance test:

1. What is the recommendation, and under what conditions does it hold?
2. What is the one thing most likely to change the answer?
3. Why should I believe this: what is the evidence chain, what was challenged,
   what was refused?
4. What do the dissent and red team actually say, and what would resolve them?
5. What do I need to decide now, with what consequences?
6. What changed since I last looked?

## 2. Moments

A decider does not read three layers; they move through moments. Each moment has
one surface and one question.

| Moment | The user's question | Surface | What they see |
|---|---|---|---|
| Opens a workspace with no run | "What is this?" | Start capsule / empty states | What a run is, how one starts; no fake data |
| H0 | "Is this the right question?" | ask card | Frame, run type, preferences, recommended first |
| H1/H2, no alternatives | "What do I choose?" | **one ask card + the Decision view** | Call, one crux, options with consequences; full case one tab away |
| H1 then H2, alternatives chosen | "Which alternative?" | ask card, second moment | The alternatives comparison after PEV-C |
| After the call | "What did I decide, and when do I revisit?" | Decision view + deliverable card | Recorded option, rationale, clock, reopen condition |
| Returns later | "What changed?" | sidebar Brief / a new run | Diff since last view, prior decision status |

Two rules make the sequence:

- **H1 is not its own card.** "Finalize or candidates?" is process language. The
  user answers the real question once; the Lead records `review_route` and
  `candidate_disposition` from that answer. A second card appears only when the
  user chooses to build alternatives, because that choice buys real work.
- **The run state is not a moment.** Phase, status, schema, iteration, and row
  counts live in the audit, not in the hero.

## 3. The two surfaces

### 3.1 Sidebar — `Brief` / 摘要 (glance)

~390px, two cards, no tables. The example is `sample-1`; the numbers are real.

```text
决策简报 · 压力测试 · 完整 · 3 个已知缺口 · 判断草案
截至 10-22 01:14 +08
────────────────────────────────────────────────────────────
推迟 DACH 12 个月 · 置信 medium
先守住 Nordic 基本盘；封顶试点只是一个有日期的触发条件，不是计划。
依据：你的风险偏好 medium、偏好可逆试点；这次 run 没有声明
决策偏好，所以只能引用最接近的已述判据。
最可能改变判断的是：€600k 起点现金是否已到位且未被质押。
────────────────────────────────────────────────────────────
关键点 1/3
基本盘在加 DACH 之前现金就紧了：12 个月净消耗 €480,736，
期末 €119,264，m12 月烧 €30,171（约 3.95 个月 runway）。
最强反方：CFO — 封顶试点需要外部 €60k，或约 €13.3k 封顶 +
€106k floor；否则会先撞现金底线。
────────────────────────────────────────────────────────────
你的决定：待定 · 4 个选项
[打开完整决策 →]  [FINAL]  [证据]
```

Rules: no `phase` / `status` / `schema` / row counts; no tables; every number
carries a unit and a period; the `as of` line is the run's local instant.

### 3.2 Main view — `Decision` / 决策 (depth)

Full width, the five blocks plus the instrument and evidence links. The wide
table belongs here, not in the sidebar.

```text
决策 · DACH 进入 · 压力测试
完整 · 3 个关键缺口（都有 owner）· 判断草案 · 截至 10-22 01:14
────────────────────────────────────────────────────────────
1 THE CALL
  我的判断：推迟 12 个月 · medium
  你为什么应该信这个置信度：现金算术是算出来的；DACH 经济性缺失
  你的判据 / 反向分支：若接受一次性 launch，封顶试点变强
────────────────────────────────────────────────────────────
2 THE CRUX (1–3)
  claim · why it matters · status · refs/formula · owner/route
────────────────────────────────────────────────────────────
3 WHAT WOULD CHANGE THE ANSWER (ranked, 1–3)
  variable · current · threshold · effect · formula/source
────────────────────────────────────────────────────────────
4 THE CASE AGAINST
  CFO / CMO / Ops 的 dissent；red-team 的 kill criteria；
  各自 what would resolve
────────────────────────────────────────────────────────────
5 WHAT WE DON'T KNOW
  gap · why it matters · owner · route · by when
────────────────────────────────────────────────────────────
6 HOW THIS RUN WAS MADE
  input / analysis / panel / validation / decisions / means
────────────────────────────────────────────────────────────
7 YOUR CALL
  options + consequences + recommended + recorded decision
────────────────────────────────────────────────────────────
8 EVIDENCE
  claim → 来源 → 文件/哈希；no query UI
```

The 30-minute job is served by opening the artifacts themselves from the
evidence links (FINAL, the source ledger, the red-team files). The view does not
re-implement a file viewer or a query engine.

### 3.3 How the two relate

- **One projection, one client store, two renderers.** The compact view renders a
  subset of the same fields. It must not rephrase a sentence the full view says
  differently.
- **One entry point.** The Start capsule opens the sidebar Brief (light, does not
  replace chat). `Open full case` switches the main view to `Decision`. The view
  is also a tab next to Chat; the shell remembers the per-session selection.
- **One answer path.** Both surfaces say "answer in the composer"; neither
  renders an answer control. `ui-user-questions` stays the only answer surface.
- **No auto-open.** A pending decision does not steal the main view. The tab
  label and the ask card carry the signal.

### 3.4 What is not built

- No `conversation.input.dock` strip. When a decision is pending, the ask card
  already occupies the composer; a strip above it is a second launcher.
- No audit drawer. The artifacts are the audit.
- No turn-tail snapshot in v2; the `present` deliverable card covers the after
  moment.
- No cross-run profile; the decision is within one run.

## 4. The decision moment — one ask card

At `reviewed`, the Lead asks **one** card. It is the only place the decision is
taken.

```text
DACH 进入 — 你的决定

我的判断：推迟 12 个月 · 置信 medium
先守住 Nordic 基本盘；封顶试点只有在 m3 前拿到 €60k 外部 committed
现金 + 观察到 DACH WTP ≥ €25/座，才启动。
最可能改变判断：€600k 起点现金是否已到位且未被质押。
完整案件 → 决策页

○ 推迟 12 个月 — 守现金；跑 m3 证据计划
○ 封顶 3 个月试点 — 仅当 €60k + WTP；cap €13.3k 总额
○ 关闭 DACH 问题 — 不再投入
○ 晚点再说 — m3 时再问

[可选] 是什么让你这么定？
```

The mapping the Lead records from one answer:

| User option | `review_route` | `candidate_disposition` | Then |
|---|---|---|---|
| Adopt as recommended | finalize | adopt | write FINAL |
| Adopt with my changes | finalize | revise | FINAL states the changes |
| Build alternatives first | candidates | — | PEV-C, then a second ask |
| Do not proceed | finalize | reject | FINAL `outcome_kind: rejected` |
| Decide later | stop | — | stays `reviewed`; brief remains |
| The analysis is wrong — rerun | stop | — | `bsim rerun`, not a decision |

The example above is a `stress_test`: four options. A `decision_review` adds
"Build alternatives first". "The analysis is wrong — rerun" is a secondary note,
not an option, so a dissatisfied user is not forced to reject the business
question to ask for better analysis.

UX rules, all from the C0 cold read:

- **Untimed.** Pass `timeout: -1`, not the preset's 600 seconds. A business
  decision is not a ten-minute prompt; if the user leaves, the run stays
  `reviewed` and the card stays answerable.
- **No `(Recommended)` tag.** The first option is the recommendation and the
  detail says so, but the tag auto-selects a draft and Enter would submit it. A
  high-stakes decision needs one deliberate click.
- **The rationale is a second, optional question** ("What tipped it?"). A
  single-select option cannot also carry custom text; the answer goes to the
  decision note.
- **Timeout or close is not a decision.** No row is written; never default to
  adopt.
- **Readiness filters the options.** `not_ready` omits adopt/reject and offers
  fix-gap / rerun / stop; `ready_with_gaps` allows adopt but names the gaps;
  `legacy` offers no decision options.
- **The recommendation is the Lead's, in the Lead's voice.** "My read: …", not a
  verdict stamp. The user owns the call.

After the answer, the Lead's turn is one line: what was recorded, and what
happens next. It does not re-explain the brief.

## 5. The instrument and the control list

### 5.1 "How this run was made"

Five lines, always in the view; one line in the sidebar. It is the difference
between "the model's opinion" and "an instrument you can reason about".

```text
输入   BP + 24 条 B-*（12 可用 / 7 有条件 / 5 缺失）；未用外部市场数据
分析   压力测试 · 3 个分析视角 · 独立 critic · 1 轮红队
panel  3 个模型人格（CFO/CMO/客户运营），不是人类专家；全部 conditional
验证   独立验证未在评估层运行；候选验证第 2 轮通过，1 个 MAJOR + 4 个 MINOR；
       所有判断仍是草案
决策   三个检查点由 operator 代填，不是真人评审
含义   "medium" 是判断，不是概率；现金算术是算出来的，DACH 经济性不是
权限   主编只建议；你决定；这次 run 没有替你承诺任何事
```

This is the "环节 we do not have" made legible: no primary research by default,
no access to actuals, model personas rather than experts, one question per run.
The user learns what to ask for next time by seeing what the instrument did not
do.

### 5.2 "What you can still change"

A phase-aware list of levers, each a sentence the user can paste to the Lead —
never an inline control:

- before H1: add a source, challenge a D-ID, ask for a rerun, stop;
- at H1/H2: adopt, adopt with changes, build alternatives, reject, decide later;
- after close: reopen only if the stated trigger fires.

This is how the user learns the protocol: the lever is visible at the moment it
is actionable.

## 6. Copy, states, liveness

### 6.1 Copy rules

- **No internal codes in the hero.** `H2`, `FM-4`, `PEV-C`, `DP-*`, schema version,
  `ready_with_gaps`, `iteration 0`, and candidate ids (`C1`, `C2`) are audit
  language. Use "decision not yet made", "red-team failure mode 7", "the deferral
  plan", "the capped pilot".
- **Every number carries a unit and a period.** "€13.3k total for the pilot", not
  "€13.3k"; "about 3.95 months of runway at m12", not "about 3.95 months".
- **A computed number carries its formula.** "break-even ≈ 279 studios
  ((45,000 + 8,000) / 190.24)", not "≈279".
- **"Not computed" is a visible state**, never a blank or a fabricated number.
- **Two currency/scale labels minimum**: "external" vs "plan" cash; "total" vs
  "per month"; panel confidence on its own scale.
- **The recommendation is relative to the user's criteria.** If the run declared
  `DP-*`, name it and show the opposite-preference branch; if not, say
  "not declared" and use the closest stated criterion.

### 6.2 States

| State | What the user sees |
|---|---|
| No session workspace | "No workspace"; nothing to project |
| No run in cwd | What a run is; how one starts; no fake data |
| Not a run bundle | A quiet error naming the path, not a stack trace |
| Legacy run (schema < 9) | "This run predates the brief" + FINAL link; no readiness word |
| `not_ready` (including a v9 run with no brief yet) | What is missing, named by `missing[]`; no fake call and no adopt option |
| `ready_with_gaps` | Call + the owned gaps, labelled |
| `ready` | Call, case, ask |
| Decision pending | "Answer in the composer"; both surfaces link to the ask |
| Decided / closed | Recorded option, rationale, clock, reopen condition |
| Stale (bundle changed) | "Updated since you opened this"; refresh affordance |
| Blocked | The block reason and who owns the next move |

### 6.3 Liveness

- Show `as of` as an instant with the local timezone.
- Refetch on window focus and when `state.json.updated_at` changes; no frozen
  page during a live run.
- A changed bundle while open shows "updated since you opened this", not a silent
  re-render that looks like a different decision.
- The sidebar and the view share one store; one refresh updates both.

### 6.4 Accessibility and locale

- `zh-CN` first; English parity. The tab labels are locale-bound.
- Dark and light use the `ui-primitives` tokens; no hardcoded hex.
- Keyboard: the tab, the disclosures, and the links are reachable; no
  mouse-only control.

## 7. Non-goals

- No second writer, event store, or authority.
- No second HITL answer path; the cockpit never answers.
- No trust score or confidence percentage.
- No dock, audit drawer, or turn-tail snapshot in v2.
- No cross-run profile or hidden preference tracking.
- No chat-with-the-Lead inside the surface; the chat is the chat.
- No automatic prose-quality grade.

## 验收标准

- A fresh reader sees the sidebar for 30 seconds and can state the call and the
  ask without opening the view.
- A fresh reader sees the view for 5 minutes and answers the six questions (on a
  first read the sixth is "what is the biggest gap"); the cold-read protocol
  from C0 is the template.
- The ask card: four to five options with consequences; no `(Recommended)` tag;
  untimed; rationale as an optional second question; a closed or timed-out card
  writes no decision.
- No internal code appears in Layer 1; no table appears in the sidebar; no
  answer control exists on either surface.
- The two surfaces render the same call, the same crux, and the same ask from one
  projection; no second fetch or second narrative.
- `zh-CN` + dark + 390px and 1280px screenshots; keyboard-only pass; no console
  errors.
- The read-twice hash test leaves the run bundle unchanged.

## Open questions and their defaults

These are review questions, not blockers: each has the default the body already
implements, and C1/C2 proceed with that default unless the reviewer says
otherwise. A changed default is a card edit before the change opens, not a
scope change during implementation.

| Question | Default unless changed | Where |
|---|---|---|
| Does the moment sequence match how you decide, especially merging H1/H2 for a run without alternatives? | Merge them into one ask card; the Lead records `review_route` + `candidate_disposition` from the one answer. A second card appears only when the user builds alternatives. | §2, §4 |
| Is the sidebar too thin? | Keep the two cards as specified; add a line only from a real reader complaint, not speculatively. | §3.1 |
| Is the view's eight-block order right? | Keep the order: call, crux, what would change the answer, case against, gaps, instrument, your call, evidence. Cut nothing before a cold read. | §3.2 |
| Would you answer the ask card, or open the view first? | The ask card is primary; the sidebar's `Open full case` is there for the 5-minute read. No auto-open. | §3.3, §4 |
| What in the instrument block would make you trust it? | The six lines in §5.1, including what the run did not do. No trust score. | §5.1 |
| Are `Brief` / `Decision` the right names? | `Brief` / `Decision` in English, `摘要` / `决策` in Chinese; rename only on a real user complaint. | §3.1, §3.2 |

## Change map

- change_count: 0
- changes: none
- why_this_many: this is a design spec; it ships no behavior itself. It is the
  experience input to `2026-10-23-decision-brief-minimum` and
  `2026-10-23-cockpit-decision-surface`.
- not_split_because: the moments, the surfaces, and the ask are one sequence;
  splitting them would lose the order that makes the experience work.
- landing_order: not applicable (input to both changes)

## 落地关联

- change: none (consumed by `2026-10-23-decision-brief-minimum` and
  `2026-10-23-cockpit-decision-surface`, both archived 2026-10-23)
- verification: the defaults are implemented by both changes; C2's Deviation
  Register records the live surface matrix that was not run.
