# 2026-10-30 实现阶段的 live 观察

> 读者：接手本 program 的工程或产品同学。本文件只记录**实际跑过**的观察与由此修掉的缺陷；没跑的一律写在「未观察」。
> 机读产物在 gitignored 的 `runtime/e2e/`；本文件是可入库的摘要。会话 id 用占位符。

## 1. 观察清单

| 观察 | 方式 | 结果 |
|---|---|---|
| 新案件创建与问题交接 | 真实 `createCase`（隔离 home，`runs/case-live-e2e`） | 案件建成，`RUN.md` 保留提交问题；H0 未确认前列表显示 `(H0 pending)` |
| 同 slug 并发创建 | 两个真实子进程同时创建同一 slug | 恰好一个成功、一个 `already exists`；无 staging 残留 |
| 会话自动挂接 | 真实 GUI 轮次（bizsim profile，Lead 预设） | 案件被自动挂接为 `session-<live-1>`，未使用手工 `bsim session` |
| trace 门禁 | `bsim check runs/case-live-e2e --gate trace` | **PASS** |
| 挂接态可见性 | GUI BizSim「案件」页截图 | 同屏可见「会话已挂接」与「会话未挂接」两种状态 |
| 重试生命周期 | 真实案件 `runs/case-pev-live` 上的 CLI 走查 | round 1→2→3 逐次开启；第 3 次失败后重确认与 H2 均被拒；ledger 3 条集合行、0 条 disposition 行 |
| 阻塞态投影 | 真实 dev server `GET /bizsim/projection` | `ask.hitl = {type:"blocked", options:""}`，refusals 点名 terminal block |
| 阻塞态相位轨 | `buildProcessDetail` 真实案件 | `candidates=done`, `validated=blocked` |
| 阻塞态列表标签 | GUI 案件页截图 | 该行显示「已阻塞」，同屏其它案件仍为「待你决定」 |

## 2. 由观察暴露并修掉的缺陷

四处只读面在「重试用尽」时都曾给出**无法兑现的承诺**，根源是它们读 `state.status` 或只看有无待办，而不是读已记录的 PEV-C lane：

1. **投影**：仍返回 `candidate_disposition` 四选项 + `refusals: []`。改为按确认集合派生 `blocked`（无选项）并在 refusals 说明。
2. **compass/status 下一步**：仍写「H2: record candidate_disposition; write FINAL」。改为由 `routeExhausted()` 事实驱动的 terminal-blocked 交接指引。
3. **案件行标签**：阻塞案件仍显示「待你决定」。改为 `cases.blocked`「已阻塞」。
4. **Process 相位轨**：真实耗尽时 CLI 不改 `status`（仍 `human_review_needed`），相位因此显示 `current`。改为注入 `retryExhausted` 事实显示 `blocked`。

另有一处基础设施观察：`session/created` 早于会话日志落盘，只在 created 上挂接会永久 unlinked；改为「首个 `session/event` 补挂一次」后成立（附回归测试）。

## 3. 未观察 / 不作声明

- **真人理解判断未取得**：没有任何真人在场确认「已阻塞」「会话已挂接」等提示是否易懂。这是 `docs/evaluation.md` 的 L4 delivery face，属 program 待办（README §11.2），不是任何单项 change 的落地证据。
- 暗色主题、窄屏/移动端布局未截图验证。
- headless profile 无法完成模型轮次（`deepseek-official` 无 key）；live 轮次走的是 bizsim Web profile 的可用路由。这不代表 headless 不可用，只代表该 profile 的凭据路径不同。
- 未做真实 BP 从 H0 到 published 的完整单会话交付（L4 的更强形态）。

## 4. 复现方式

```sh
source dev/env.sh
node probes/e2e/acceptance-setup.mjs          # 生成阻塞态真实案件并打印走查清单
node probes/e2e/cockpit-shot.mjs --workspace runs/case-acceptance --out runtime/e2e/cases.png
node probes/e2e/session.mjs --dsh-home "$PWD/runtime/harness-home" --prompt "Reply OK"
```

`probes/e2e/cockpit-shot.mjs` 只读页面、不发送消息；`session.mjs` 会真实发送一轮消息并写报告。

## 5. 管理者验收的渲染证据（2026-10-31）

`probes/e2e/cockpit-shot.mjs` 现在支持 `--view process --width --height --dark`，并在截图旁写同名
`.json`（整页可见文本 + `check:` / `PASS` / `FAIL` token 计数），所以「看过」这件事可以说清楚。
采集对象是真实案件 `runs/case-acceptance`（retry 用尽的阻塞态），BizSim 右侧栏的「过程」标签：

| 视图 | 视口 | 产物 | 主视图 token |
|---|---|---|---|
| 过程 | 1280×820 | `runtime/e2e/process-1280-light.png` | 0 |
| 过程 | 1280×820（`--dark`） | `runtime/e2e/process-1280-dark.png`（与上一张 sha256 相同） | 0 |
| 过程 | 390×844（`--dark`） | `runtime/e2e/process-390-dark.png` | 0 |

- 390 窄屏下过程页没有塌：缺口 chip、`人工决策，不是真实董事会决定`、8 行「需要处理」、阶段轨
  （立项 → 已验证阻塞）都在首屏，无横向裁切。
- **暗色是壳的默认主题，不是媒体查询**：打开 `prefers-color-scheme: dark` 模拟后，1280 两张截图
  sha256 完全相同（`ad3798fd…`）。即「暗色」成立，但不是模拟生效，而是这个 build 本来就渲染暗色；
  亮色需要在壳/插件里切主题，当前没有入口，未验。
- token 扫描范围是 `document.body.innerText`（含侧栏的整页可见文本）。0 个 `check:`/`PASS`/`FAIL`
  说明校验语言没有漏到界面上；它不证明排版审美、可读性，也不证明管理者理解。
- 仍未观察：真人判断（`docs/evaluation.md` L4）、亮色主题、非 macOS 的字体与断点。

## 6. L4 五项走查（2026-10-31，代理评审）

执行者是一个 agent，不是目标管理者；它按 [`product-definition`](product-definition.md) §2.3 的 5 项
对着真实页面逐条对照。这一步能查出结构性缺口，但不能替代真人。

页面采集（`runtime/e2e/`，本机）：`cases-1280.png`（案件列表）、`new-1280.png` 与
`new-submit-1280.png`（新建推演，含空表单提交）、`brief-1280.png`（`runs/case-haitai-ai-cost`
决策简报首屏）、`process-1280-*.png` 与 `process-390-dark.png`（过程页）。

| # | 项目 | 结果 | 依据 |
|---|---|---|---|
| 1 | 30 秒内说出：评估什么、需要什么、交付什么、谁拍板 | **未过** | 新建推演只有字段标签（决策问题 / 商业计划 / 敏感度 / 高级），没有任务定位、输出承诺、拍板人；空态只有「还没有案件工作区」；`client.js` 里也没有对应文案 |
| 2 | 区分「新建一个问题」和「继续一个案件」 | 过 | 案件页有独立「新建推演」与每行「打开」，并按待你决定 / 进行中 / 已关闭分组 |
| 3 | 解释一个输入为什么被拒绝，或缺什么后仍可继续 | **局部** | 空表单点「创建并开始」无任何提示（按钮 disabled）；secret / restricted / mixed 的解释只在选了敏感度或提交后出现；没有「什么样的 BP 合格」的说明 |
| 4 | Brief 首屏说出判断、依据、主要风险、缺口、下一步 | 过（结构） | 决策简报首屏有「有条件进入 + 置信度」、负责人/时点/可逆/复查/重开条件、可靠性 35/50 · 5 席 · 验证通过、关键点与反方，头部 chip「有已记录的缺口」。但该 legacy 案件的正文仍是英文（既有案件不迁移，D79 只管新 run） |
| 5 | 过程第二层看到阶段与例外，而不是先被 `check/PASS/FAIL` 打断 | 过 | 过程页 1280/390 均 0 token；阶段轨先给「需处理」与阻塞，校验细节不在主视图 |

**结论：3 过 + 1 局部 + 1 未过，低于「5 项过 4 项」。** L4 未达标；产品旅程卡不能据此置 `已结`。

主缺口只有一个、且是结构性的：**Start/New 首屏没有任务定位与输出承诺**（P1 里「定位、例子、输入三层、
输出承诺、非目标」都没实现），所以第 1 项无法通过，第 3 项也缺「什么算合格输入」的解释。
它不属于已归档的 `case-entry-integrity`（那件只管创建/挂接/竞态），需要新的 change。

### 6.1 修复后重跑（2026-10-31，`start-new-first-screen` 归档后）

change `start-new-first-screen`（2026-10-31 归档）在首屏加了任务陈述与缺项提示，并让 cases 空态复用
同一句定位。重拍的首屏：`runtime/e2e/new-1280-after.png`，可见文本为

- `BizSim 评审一个已有业务方案里的具体决策`
- `需要：一个决策问题 + 可读的商业计划。交付：决策简报与一页纸 FINAL，带出处。拍板：你——系统只给建议，不代替你采纳。`
- `不做预测、不代替专业签字、不自动采纳。`
- `还不能提交：还缺 决策问题、商业计划。`

同一代理评审重跑：

| # | 项目 | 结果 | 依据 |
|---|---|---|---|
| 1 | 30 秒四问 | **过** | 首屏三行直接回答评估什么/需要什么/交付什么/谁拍板；非目标同屏 |
| 2 | 新建 vs 继续 | 过 | 与 §6 相同，未改动 |
| 3 | 解释被拒/缺项 | **过** | 空表单点名「还不能提交：还缺 决策问题、商业计划」；secret/restricted/mixed 解释保持 |
| 4 | Brief 首屏 | 过（结构） | 未改动；legacy 案件正文仍英文（既有案件不迁移，D79 只管新 run） |
| 5 | 过程第二层 | 过 | 未改动；1280/390 均 0 token |

**代理结论：5 项过 5 项（第 4 项带 legacy-English 备注），达到「5 项过 4 项」。** 剩下的是真人那一遍：
同样看 `new-1280-after.png` 与真实 GUI，按 §11.2.1 的脚本记录原话。代理不能替代真人判断，
所以产品旅程卡仍保持 `需要人`，但结构性缺口已清。


