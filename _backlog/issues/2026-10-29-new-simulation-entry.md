# Issue: 新建推演入口 — 新问题必须新建 case，而不是在旧 case 里开新会话

> 统一产品旅程研究：[`2026-10-29-bizsim-product-journey`](../research/programs/2026-10-29-bizsim-product-journey/README.md)。本卡继续承载现有 case-entry change；其 question persistence、session link、root/race 边界必须与统一研究对齐，禁止平行定义。

> 立卡: 2026-10-29 | 状态: 已完备 | 类型: Feature

## 问题与期望结果

管理者点“新会话”时，DSH 默认沿用上一个 workspace（通常是一个已经跑完的 case 目录）。BizSim 的右侧栏读的是该目录里的 `DECISION.json` / `state.json`，所以“还没开始跑，右侧就有内容”——那不是本次会话的产出，是旧 case 的已有记录。

根因不是同步，是**入口缺失**：产品没有“新建推演”动作，用户只能用宿主的新会话，于是把“新问题”误放进旧 case。这与“一个 case 回答一个问题”的规则冲突。

期望：一个动作完成“新问题 → 新建 case 目录 → `bsim init` → 注册 workspace → 打开 Lead 会话”。右侧栏随后显示这个新 case 的空态（`not_ready`），而不是上一个 case 的记录。继续案件则走“打开已有案件”，并明确标注“已有记录”。

## 当前情况

- `src/cockpit/routes.mjs` 只有只读路由；没有创建 case 的 host 写入口。
- `bsim init` 需要 `--bp <path> --type <...>`，不能凭空立项。
- 客户端有 `workspaces.create({ path })`（注册已存在目录）、`sessions.create({ workspaceId, agentPreset })`、`uiWorkspace.openSession`；没有“建目录 + init”的能力。
- Cases 页只有“打开”，没有“新建”。
- 右侧栏在会话未开始时无法区分“已有记录”和“本次产出”。

## 未决问题（记录假设）

1. BP 输入方式：**浏览器读文件内容或粘贴文本，POST 给 host 写入 `input/BP.md`**；不要求用户提供服务器绝对路径。
2. case 根目录：沿用 `BSIM_CASES` / setup 记录的 `casesRoot`；未配置时拒绝创建并提示 `bsim setup`，不回退到任意目录。
3. slug：用户可填，缺省由问题或时间生成；只允许 `[a-z0-9-]`，冲突则拒绝，不覆盖。
4. 先立项后补 BP：**不做**。`bsim init` 需要 BP，避免出现“空 case”。

## 下一步

1. 立 `new-simulation-entry` change。
2. host：`POST /bizsim/cases/new`，校验根目录、slug、BP 大小，写 BP，调用 `bsim init`，返回 `{ casePath, runId }`；失败不留半成品。
3. 客户端：Start 页与 Cases 页“新建推演”入口；表单（问题、BP 文本/文件、评审类型）；成功后 `workspaces.create` + `sessions.create` + `openSession`。
4. 右侧栏：会话未开始时标注“案件已有记录，本次会话尚未开始”；新 case 显示 `not_ready` 空态。
5. live E2E：新建 → 右侧栏是新 case → 旧 case 不受影响。

## 方案与取舍

- **host 建目录 + init，而不是客户端拼目录**：`bsim` 是唯一状态写入口；host 调用它保持“一个写入口”。
- **BP 用内容而非路径**：管理者不该被要求填服务器路径；浏览器读文件内容，host 限定大小写入。
- **不复用旧 case**：一个 case 一个问题；新问题必须新目录。代价是多一个目录，收益是状态、证据、简报不会混。
- **不做“空 case 后补 BP”**：避免 `not_ready` 长期空转和状态歧义。
- **不新增第二状态**：case 目录、`state.json` 仍是唯一权威；workspace 注册只是 DSH 的目录入口。

## 验收标准

- 从 Start 页 3 步内创建一个新 case（问题 + BP + 类型），自动打开 Lead 会话。
- 新 case 目录含 `state.json` / `RUN_RECORD.md` / `input/BP.*`；`bsim status` 可读，phase 为 `intake`。
- 右侧栏显示新 case 的 `not_ready` 空态，不显示上一个 case 的记录。
- 已有 case 不被覆盖；slug 冲突、缺 BP、根目录未配置时拒绝且不留半成品。
- keyless 测试覆盖 host 创建与拒绝路径；live E2E 覆盖入口到会话。

## Change map

- change_count: 1
- changes: new-simulation-entry
- why_this_many: 一个入口、一条 host 写路径、一个客户端表单，属于同一可观察行为；拆开会让“创建”与“打开”各自半套。
- not_split_because: 不按 host/客户端/文案拆；验收是一条完整路径。
- landing_order: new-simulation-entry

## 落地关联

- change: none (proposal not yet created)
