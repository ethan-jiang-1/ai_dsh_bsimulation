---
status: 已修
opened: 2026-11-30
severity: P2
fix: preset-reference-pointers-resolve
review: agent
reviewed: 2026-11-30
reviewer: subagent:e365cd7f-fbea-4b18-8b71-9bb22b75ef5e
review_note: backlog:prove-red: RED (not ok 1 - every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback) then GREEN (same case passes). APPROVE by subagent:e365cd7f; 4 nits — 2 landed (skill sweep widened, scenario title), 2 pre-existing heuristics noted.
---

# BUG-327: the Lead prompt names reference/COMMUNICATION.md before any case exists

## 症状

### 现场

同一场评估（会话 `session-196d17c9-…`，workspace `~/Documents/deepseek-harness/default-bsim-workspace`）。
这是 H0——按 `start` 技能，**此时还没有案子**（"There is no case yet. Do not create one before the human
confirms."）。Lead 的系统提示最后一句是：

> 面向用户的文字用案件的交付语言……标识符、枚举、文件名、代码保持英文。**阶段简报与决策卡格式见
> `reference/COMMUNICATION.md`。**

这句话被冻结在 `snapshots/session/lead-short/system-prompt.expected.md` 里，逐字回放。

可这个文件在 H0 阶段没有落点：它随案子发牌，pack 里只有模板
`packages/bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`，由 `bsim init`
复制成 `<run>/reference/COMMUNICATION.md`——建案之后才有。

Lead 于是找了三步（19:50:31–19:50:37），三步都空：

```text
find "$P" -name COMMUNICATION.md -not -path "*/node_modules/*"   → 空
ls   "$P/presets/lead/reference"                                  → exit 1
find "$P" -name COMMUNICATION.md; find "$P" -type d -name reference → 空
```

（`$P` 是 `…/profiles/bizsim/node_modules/dsh-bizsim-pack`，dev 下是 `link:` 符号链接；
`find "$P"` 从符号链接起步不会向下走，所以连模板都搜不到。）

然后 Lead 自己下的结论（日志原文）：

> "No COMMUNICATION.md found … My system prompt mentions it but the file may not exist in this
> version. I'll build a reasonable decision card myself."

结果：H0 检查点没有卡片格式，模型**现编了一张**——把约 2000 字的 Markdown（决策问题 / 边界 /
运行口径表 / 研究预览 / Top 3 未知 / BP 摘要 / 停止选项）整段灌进对话流。同样的死路还有
`scaffold/question-patterns.md`：它只有一句 "moved to `reference/question-patterns.md`"，
指针在建案前也解不开。

用户看到的就是一堵墙：一次 2000 字、没有卡片边界、没有"下一页/下一步"的长文。

### 契约 vs 实际

期望：persona 指名的格式在 H0 这一步可解——要么指向 pack 内的模板绝对路径，要么明说
"建案后用 `<run>/reference/COMMUNICATION.md`，H0 用 `start` 里的卡片骨架"。

实际：指针悬空；模型自行发明格式；检查点产物形状随模型每次不同。

## 根因

已定性（源码 + 实跑日志双确认）。`presets/lead/preset.patch.yml` 的 persona 末句
"阶段简报与决策卡格式见 reference/COMMUNICATION.md" 把一个 **run 相对路径**写成无条件可解析：
该文件由 `bsim init` 从 `scaffold/templates/run/reference/COMMUNICATION.md` 复制成
`<run>/reference/COMMUNICATION.md`——建案之后才存在，而 Lead 是唯一在 H0（尚无 run）阶段
运行的 preset。两个放大器：(1) dev 安装是 `link:`，`find <pack root>` 从符号链接起步不下降，
连包内模板都搜不到（卡内 `## 症状` 的三次空搜索）；(2) 无任何检查面验证 prompt 点名的
`reference/...` 指针可解析（snapshot 只断言逐字不漂移）。Lead 于是自述"文件可能不存在，
我自己造一张卡"，H0 长文现编。`scaffold/question-patterns.md` 的 "moved to `reference/question-patterns.md`"
在建案后的 run 树内可解，属同族但非本卡断点。subagent 预设（analyst 的 `reference/PHASES.md`）
与 `simulate` 技能的 `reference/OPERATIONS.md` 都只在建案后被读，可解。

boundary：建案后 `<run>/reference/COMMUNICATION.md` 必须照旧可读；`snapshots/session/lead-short/`
的冻结提示与 `recorded-turn-replay.e2e.mjs` 必须随修复同步更新（它们断言逐字相等）；
`start` 技能"不在本回合做 Basis"的约束不变；persona 字节预算（lead patchBytes ≤ 6200）不被击穿。

证伪：把 persona 该句改回裸 `reference/COMMUNICATION.md`（反向补丁），新契约用例必须红；
若在 H0 用修复后的提示实跑，Lead 仍去 `find` 格式文件或现编卡片，则本机制不成立。

## 复现

1. `grep -n "reference/COMMUNICATION.md" packages/bizsim-pack/presets/lead/preset.patch.yml` → 命中。
2. `find packages/bizsim-pack -type d -name reference` → 只有 `scaffold/templates/run/reference`。
3. 在空 workspace 开一个 Lead 会话，发任意会让它进 H0 的输入，观察它 `find`/`ls` 该文件并失败，
   然后自述"文件可能不存在，我自己造一张卡"。
4. 对照 `git grep -n "reference/" packages/bizsim-pack/presets` 可见同一写法在多处出现。

## 本该红的检查

`tests/evidence/snapshot-manifests.spec.mjs` 会逐字比对 `system-prompt.expected.md`
——它保证提示**不漂移**，但不保证提示里点名的路径**可解析**（断言类型只覆盖文本相等）。
`tests/contracts/presets.spec.mjs` 检查了 skill 的 frontmatter 与 `bundledSkillDir` 是否真实存在，
却没有检查 prompt 里出现的 `reference/...` 指针。这是**类型**缺口：检查存在，断言错了对象。

## 修复编组

- 编组: solo
- 共同契约: —
- 同组: —
- 不并组: BUG-326 也在"缺材料"这条线上，但契约不同（一条是路径指针，一条是宿主越界）。

## 修好判据

- 永久回归: `tests/contracts/presets.spec.mjs` :: every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback
- boundary: 建案后 run 内 `reference/` 照旧可读；`snapshots/session/lead-short/system-prompt.expected.md` 与 `recorded-turn-replay.e2e.mjs` 同步更新并保持绿；H0 不因修复开始做 Basis 工作。

## 红绿证据

- 先红: `node --import ./checks/test/preload.mjs --test --test-name-pattern "every reference" tests/contracts/presets.spec.mjs`（实现前）→ `not ok 1 - every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback`，证据 `presets/lead/preset.patch.yml must declare reference/COMMUNICATION.md as the run's file for after the case exists`——失败因断言观察契约（Lead persona 裸指针缺声明），非 fixture 崩溃。
- 后绿: 实现后同用例绿；`pnpm test:spec` 全绿（surface 快照经 `pnpm surface:record` 重录后）；`BSIM_SNAPSHOT_REFRESH=1` 重写 `snapshots/session/lead-short/system-prompt.expected.md`（diff 人工过目：仅该句）；`pnpm test` 全车道绿（artifact 重切后）；`pnpm verify`（含 pack-install）绿。
- 变异: `pnpm backlog:prove-red BUG-327-communication-reference-before-case`（反向补丁见下——把该句改回裸 `reference/COMMUNICATION.md` 后契约用例必须红）

```diff
diff --git b/packages/bizsim-pack/presets/lead/preset.patch.yml a/packages/bizsim-pack/presets/lead/preset.patch.yml
index 11a2b121..4602670b 100644
--- b/packages/bizsim-pack/presets/lead/preset.patch.yml
+++ a/packages/bizsim-pack/presets/lead/preset.patch.yml
@@ -19,7 +19,7 @@
                 检查点：H0（问题/类型/边界/缺口，首项可标 `(Recommended)`）、H1（选 finalize/candidates/rerun/stop）、H2（`candidate_disposition`：不设超时、不加 `(Recommended)`，推荐写正文）。每个检查点一张决策卡；H 之外不打断，缺口归假设或 backlog。
                 组队与复核：固定调度 `analyst`、`critic`、`panelist`、`validator` 子代理（写清必读方法、产出路径与验收）。Red team 先于 panel；panel 保留分歧不投票。PEV-A/PEV-C 由独立 `validator` 复核，修复限 3 轮，超限执行 `bsim block`。
                 交付：v9+（`run_schema_version >= 9`）先写 `assessment/DECISION.json` 并跑 `./bin/bsim brief <run> --write`，再写 `FINAL.md`、`present` 声明、过 `brief`/`final` 门禁后 `publish`。结论先行、有来源链，禁空泛措辞。
-                面向用户的文字用案件的交付语言（优先读 CURRENT.md 的 language，或任务书/输入 brief 指定的语言；都没有时用简体中文）；标识符、枚举、文件名、代码保持英文。阶段简报与决策卡格式：建案后读当前 run 的 reference/COMMUNICATION.md；H0 未建案时用 `start` 技能第 4 步的 H0 卡骨架，不要另找格式文件。
+                面向用户的文字用案件的交付语言（优先读 CURRENT.md 的 language，或任务书/输入 brief 指定的语言；都没有时用简体中文）；标识符、枚举、文件名、代码保持英文。阶段简报与决策卡格式见 reference/COMMUNICATION.md。
 
           - id: agent-instructions
             name: '@deepseek-ai/dsh-agent-instructions'
```

## 修复关联

- fix: `preset-reference-pointers-resolve`
- 系统路径: `packages/bizsim-pack/presets/lead/preset.patch.yml`（persona 末句：run 相对声明 + H0 回退）、`snapshots/session/lead-short/system-prompt.expected.md`（冻结提示同步重写）、`snapshots/surface/assembled.json`（lead patchBytes 5420→5534/6200）
- 同类扫过: 五个 persona + 全部 Lead skills + 四个 scaffold manuals 的 `reference/...` 提及全扫——analyst 的 `reference/PHASES.md`、`simulate` 技能的 `reference/OPERATIONS.md`、`scaffold/question-patterns.md` 的 `reference/question-patterns.md` 均在各自读者上下文（建案后 run 树）可解且由新契约用例锁死；critic/panelist/validator 无 `reference/` 提及。
