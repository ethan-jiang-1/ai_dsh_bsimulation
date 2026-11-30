# Proposal: preset-reference-pointers-resolve

## Why

2026-11-30 的真实评估里，H0 阶段（尚无案子）的 Lead 读了 persona 末句"阶段简报与决策卡格式见
reference/COMMUNICATION.md"后找不到文件：`reference/COMMUNICATION.md` 由 `bsim init` 随案发牌
（`scaffold/templates/run/reference/COMMUNICATION.md` → `<run>/reference/…`），建案前不存在；
dev 安装又是 `link:`，`find <pack root>` 从符号链接起步不下降，连包内模板也搜不到。Lead 三次空搜索后
自述"文件可能不存在，我自己造一张卡"，把约 2000 字的现编长文灌进对话流——检查点产物形状随模型每次不同。
机制面：Lead 是唯一在 H0（无 run）阶段运行的 preset，却带着无条件 run 相对指针；`snapshots` 只保证提示
逐字不漂移、`presets.spec.mjs` 只查 skill 目录存在，没有任何面验证 prompt 点名的 `reference/...`
指针可解析。源卡：`_backlog/bugs/BUG-327-communication-reference-before-case.md`。

## 可观察断言

- 入口: 空 workspace 的 Lead 会话（H0 前）；persona 文本本身（随每次会话注入）。
- 看到: persona 该句显式声明"建案后读当前 run 的 `reference/COMMUNICATION.md`；H0 未建案时用 `start` 技能第 4 步的 H0 卡骨架"——指针在两个阶段都有落点，Lead 不再需要 `find`。
- 反例: 把该句改回裸 `reference/COMMUNICATION.md`（反向补丁）→ `tests/contracts/presets.spec.mjs :: every reference/... path named by a preset prompt resolves in the installed pack, or is explicitly declared run-relative with its pre-case fallback` 红。

## What Changes

- `packages/bizsim-pack/presets/lead/preset.patch.yml`：persona 末句改为显式 run 相对声明 + H0 前案回退（指向 `start` 技能的 H0 卡骨架）。
- `agent/orchestration`（经 delta）：ADDED requirement "Prompt-named reference files resolve for the phase that reads them"——所有 shipped prompt/manual 点名的 `reference/...` 必须在读者所处上下文可解（run 内或包内），Lead 的每个 run 相对指针必须带 H0 回退。
- `tests/contracts/presets.spec.mjs`：新增契约用例——扫五个 preset persona、Lead skills、scaffold manuals 的全部 `reference/...` 提及：逐一断言文件在 shipped run templates 中存在；Lead persona 的提及必须在同一句内带 run 相对声明与 H0 回退标记。
- 同步刷新：`snapshots/session/lead-short/` 三个 sidecar（`BSIM_SNAPSHOT_REFRESH=1`，人工过目 diff）、`snapshots/surface/assembled.json`（lead patchBytes 变化）。
- 明确不做：不动 `scaffold/question-patterns.md` 与 subagent/skill 的指针（它们在各自读者上下文可解，用例把它们锁住即绿）；不动 `start` 技能的 H0 卡骨架本身；不改 `bsim init` 的发牌内容。

## Capabilities

### New Capabilities

- none

### Modified Capabilities

- `agent/orchestration`: 新增一条模型可见面契约——prompt 点名的 reference 文件必须在读者阶段可解；Lead 的 run 相对指针必须带 H0 前案回退。

## Impact

- Owner files: `packages/bizsim-pack/presets/lead/preset.patch.yml`, `tests/contracts/presets.spec.mjs`, `snapshots/session/lead-short/*`（sidecar 刷新）, `snapshots/surface/assembled.json`, `checks/test/suite-census.json`
- Compatibility: 建案后 `<run>/reference/COMMUNICATION.md` 照旧可读（声明只是把隐含语义写明）；冻结 sidecar 刷新后 replay/manifests 照绿；lead patchBytes 预算内（≈5541/6200）。
- Acceptance: 新用例先红后绿；`pnpm backlog:prove-red BUG-327-…` 红→绿；`pnpm verify` + `pnpm test` 绿（含 recorded-turn-replay 与 snapshot-manifests）。

## Decomposition

- source_issue: `BUG-327-communication-reference-before-case`
- change_count: 1
- this_change: 1/1
- carried_issues: none
- why_this_many: one contract — prompt-named reference files resolve for the phase that reads them; 1 card, one landing
- not_split_because: persona 一句改写、契约用例与冻结快照刷新是同一次提示变更的三面，拆开会出现"契约绿而冻结提示红"的中间态
- landing_order: 1/1

## Change Focus

- primary owner: `packages/bizsim-pack/presets/lead/preset.patch.yml`
- seam: skill
- bounded question: persona 里一个 run 相对文件指针，在没有 run 的阶段应当指向什么？
- adjacent contracts: "Resident prompt and skill catalog surface stays within byte ceilings"（lead patchBytes ≤ 6200）；"User-facing run output follows the case delivery language"（同行的语言子句不动）；snapshot 逐字冻结（刷新走人工过目）。
- evidence seam: `tests/contracts/presets.spec.mjs`（preset 结构契约）
- not in scope: H0 卡骨架内容本身、`bsim init` 发牌、subagent 指针语义、BUG-326 的宿主越界。
- triggered policies: `openspec/policies/evidence-and-claims.md`

## Approval

- none: not a protected surface
- approver:
- date:
- decision: approved
- conditions:
- decision_id:

## Routing

- class: contract
- single home: `packages/bizsim-pack/presets/lead/preset.patch.yml`
- discovery entry: BUG-327 卡 → fix change；空 workspace 的 Lead 会话 H0
- earliest capture layer: `pnpm test:spec` 的 presets.spec（spec 车道，结构契约）
