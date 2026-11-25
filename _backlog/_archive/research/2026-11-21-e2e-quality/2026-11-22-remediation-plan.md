---
topic: e2e-quality
intent: 把 e2e 研究产出的 7 张缺陷卡收敛成可执行的修复次序、契约家族编组与流程门，作为 setup goal 的计划依据
---

# 修复计划：e2e 质量研究产出的 7 个缺陷

> 状态：**计划草案，等待批准**。本文件不是授权；批准后才开 goal 执行。
> 依据：`_backlog/AGENTS.md`、`_backlog/methods/bug-fix.md`、`openspec/AGENTS.md`、`docs/testing.md`、`docs/evaluation.md`。
> 盘点日期：2026-11-22。
> 结论先行：**7 张卡不是 7 个补丁**。按契约家族收敛为 **5 个确定的 fix change + 1 个待决策的诊断点（BUG-185）**。先修“证据回路”和“确定且隔离”的，再修读模型归因，再扫退役入口，最后处理需要产品/上游决策的会话绑定。

## 1. 盘面：先把卡看准

### 1.1 七张卡的真实状态

| 卡 | 现 severity | 诊断可信度 | 实际 owner | 建议永久回归 lane | 现在能否进 `修就绪` |
|---|---|---|---|---|---|
| BUG-184 行内代码管道符 | P1 | 已复现，机制成立 | `src/lib/document.mjs` `splitRow` | `tests/lib/gates/grammar-corpus.spec.mjs` + 语法语料 | 可以（需改卡里写的 lane） |
| BUG-185 新会话继承案件 | P1 | **根因未证明**，两个候选机制 | `src/host/workspace.mjs` + DSH blank-session 复用 | 先行诊断；`tests/lib/host/*.spec.mjs` | **不可以**，先做 spike/决策 |
| BUG-186 截断 brief 被说成缺失 | P2 | 已复现，机制成立 | `src/lib/brief-readiness.mjs` + `src/client/surfaces/brief.mjs` | `tests/lib/cockpit/` 下新增 brief-readiness spec + 客户端契约 | 可以（需定主回归） |
| BUG-187 已关闭案件显示待交付 | P2 | 已复现，机制成立 | `src/cockpit/process.mjs` `summaryOf` | `tests/lib/cockpit/cockpit-process.spec.mjs` | 可以（需改卡里写的 lane） |
| BUG-188 no-case 文案指向退役入口 | P2 | 已确认，文案可复现 | `client/dictionaries-{zh,en}.mjs` | `tests/contracts/cockpit-client.spec.mjs` | 可以；页面证据依赖 185 |
| BUG-189 3132 占用导致全量测试失败 | P2 | 已确认，测试自身缺口 | `tests/cli/setup.e2e.mjs` 该 case | 同一 e2e case | 可以（test-only，`skip_specs`） |
| BUG-190 退役入口仍留在合同/文档/死代码 | P2 → **建议 P1** | 已确认，但**卡内清单不完整** | 见 §3.5 的 13 处 carrier | `tests/contracts/cockpit-client.spec.mjs` 派生 tab 列表 | 可以（需扩 scope 并改 severity） |

### 1.2 五处必须先校正的事实

1. **BUG-185 的 `## 根因` 是假设，不是结论。**
   `resolveRunForSession` 有三条来源：显式 `bound` → `workingDirectory.get` 当 binding → workspace 下唯一 run 的 `single`。卡里写的是第二条，但当前 workspace 有多个 run，单凭这条不能解释；另一个更可能的机制是 DSH 的 **blank-session 复用**：

   - `vendor/dsh/packages/client/ui-workspace/src/client/navigation.ts` 的 `createInWorkspace` 复用 `summary.blank && summary.cwd === workspace.path` 的空白会话；
   - `summary.cwd` 取 `header.cwd`（项目目录），`blank` 只在 `turn/start` 时翻 false；
   - 打开案件走 `enterSession`，只改 working directory、不开 turn，所以该会话**仍是 blank**；
   - 点“新会话”时复用的可能就是同一个 blank 会话，working directory 仍然是 run。

   也就是说：**“新会话”可能根本不是新会话**，而是同一个已绑定案件的 blank 会话。spike 必须先回答“J12 的新 session id 与打开案件时的 session id 是否相同”，再决定修哪一层。
2. **BUG-185 的单 run 规则是既有测试编码的行为，不是随手可删的 bug。**
   `tests/lib/host/host-workspace.spec.mjs` 明确断言 “a session on the workspace resolves the single run”；`tests/lib/cockpit/cockpit.e2e.mjs` 也断言 workspace 路径能解析到唯一 run。要修 185，必须先把“**会话的显式绑定**”和“**workspace 路径的推断**”拆成两个问题；不能只删 `runs.length === 1` 而破坏 `?run=<workspace>` 的路径解析。
3. **BUG-184 和 BUG-187 的永久回归 lane 写错了。**
   184 是文法解析，不是客户端文档渲染：应落在 `tests/fixtures/grammar/` + `tests/lib/gates/grammar-corpus.spec.mjs`；`tests/contracts/cockpit-documents.spec.mjs` 是渲染测试，最多作为附加边界。
   187 是 process 投影，不是整页 e2e：应落在 `tests/lib/cockpit/cockpit-process.spec.mjs`，而不是 `cockpit.e2e.mjs`。
4. **BUG-189 的反向变异必须能稳定变红。**
   只在 3132 被占时失败，`prove-red` 在空闲机器上会看到 GREEN，证明不了红。测试应自己制造/确认 3132 被占（bind 或检测 `EADDRINUSE`），再执行打印出的 doctor 命令；修复后追加 `--no-port`。这样反向补丁删掉 `--no-port` 时，RED 是确定的。
5. **BUG-190 的清单远不止卡里那 4 处。**
   实际 live carrier 至少 13 处（见 §3.5），其中包括 **README 首装路径**、**生成安装手册**、**`readme-facts.spec.mjs` 这条把旧事实钉死的测试**、**`docs/decisions.md` D80**。它不是“改几行文档”，而是一次退役收口；应按 **P1** 处理，并和 BUG-188 合成一个契约家族。

## 2. 修复次序（推荐）

| 波次 | 卡/change | 为什么现在做 | 依赖 | 评审 |
|---|---|---|---|---|
| **Wave 0** | 无状态变更：基线 + BUG-185 spike + 190/188 编组确认 | 先证明再修；避免拿假设开工 | 无 | 用户看 spike 结论 |
| **Wave 1** | BUG-189 `test-port-isolation`；BUG-184 `inline-code-shielding` | 189 让全量测试/`prove-red` 在 dev GUI 开着时可信；184 是确定、隔离、P1，先修产品可见问题 | 189 无；184 无 | 189 `skipped` + note；184 独立 subagent/user（gate seam） |
| **Wave 2** | BUG-186 `brief-readiness-attribution`；BUG-187 `process-summary-outcome` | 两张都确定、低风险；串行做，避免同时改 `client.js` | 无 | agent/subagent（contract） |
| **Wave 3** | BUG-190 primary + BUG-188 carried：`retired-entry-sweep` | 一次删掉“退役入口仍有 live carrier”的整类事实；README/安装手册是首装路径，按 P1 | 188 的页面证据等 185；契约/文档证据可独立 | **user**（spec + decision + 生成手册）或独立 subagent |
| **Wave 4** | BUG-185 `session-case-binding`，或 `需要人`/上游 issue | 机制未定；先 spike，再决定 pack-side 修、上游 DSH issue，还是改产品预期 | Wave 0 spike | 独立 subagent/user（state seam） |
| **Wave 5** | 收口 | 全量门、研究线程结论、卡归档 | 全部 | 用户验收 |

**为什么 185（P1）不排第一：** 严重度不是排序的唯一轴；`调查中` 的卡不能直接开工。spike 放在 Wave 0 并行跑，不浪费时间；如果 Wave 0 证明是清晰的 pack-side 修，可以插到 Wave 1 之后；如果指向 DSH blank-session 复用或产品预期，转 `需要人` 并让其余修复继续。**先修一个错误假设，比晚修更贵。**

**为什么 190（P2）排 Wave 3 而不是最后：** 它是首装路径上的死入口，README/安装手册会把新用户送到不存在的 tab；按可达面应升 P1。但它扫得宽、要动 spec/decision/生成手册，需要干净基线和最强评审，所以放在确定的小修之后。

**如果用户想“先修用户可见”：** 184 → 190/188 → 186 → 187 → 189 → 185。区别只是 189 的位置；189 仍是证据回路 hygiene，不建议拖到最后。

## 3. 编组：按契约家族，不按文件/波次

### 3.1 `test-port-isolation` — BUG-189（solo，test-only）

- **共同契约：** 一个执行“打印出来的命令”的测试，拥有该命令的环境假设；共享默认端口 3132 不是测试可以假设空闲的东西。
- **修法：** 在 `tests/cli/setup.e2e.mjs` 的 case 内制造/确认 3132 被占，执行 setup 打印的 doctor 行时追加 `--no-port`；不改变 doctor 的 port 判定，不改变 setup 的产品行为。
- **永久回归：** 同一 case；反向补丁删掉 `--no-port`，在 3132 被占时必须 RED。
- **边界：** 显式端口检查的 doctor case 仍在端口占用时 FAIL；`--no-port` 语义不变。
- **change：** `skip_specs: true`，不改 `packages/bizsim-pack/src/`。

### 3.2 `inline-code-shielding` — BUG-184（solo）

- **共同契约：** 行内代码遮蔽文法元字符，对每一个扫描单元格/注释/围栏的消费者都成立。
- **修法：** 把“行内代码跨度”收敛成一处共享判定；`splitRow` 使用它，`stripComments` 复用它；不在 `splitRow` 再抄一份扫描器。`md.mjs`/`digest.mjs`/`trace.mjs` 等经 `splitRow` 自动受益，不逐个打补丁。
- **永久回归：** `tests/lib/gates/grammar-corpus.spec.mjs` 的新 case + `tests/fixtures/grammar/` 语料；标题独立成 `table cells keep a pipe inside inline code`。
- **边界：** `\|` 仍是字面量；真正的多列表格仍报 G11；围栏内表格不解析；HTML 注释内表格不解析；反引号跨度内的 `<!--` 仍不开 G21。
- **真实入口：** `runs/l4-lead-20261028` 的 `buildProjection().errors` 归零，作为本地 controlled observation；不作为永久回归的唯一证据。
- **评审：** 触碰 gate predicate，`review: user` 或 `reviewer: subagent:<id>`，不能裸 `agent`。

### 3.3 `brief-readiness-attribution` — BUG-186（solo，两个消费者）

- **共同契约：** “文件不可解析”和“文件不存在”是两个 readiness 事实；每个渲染 `not_ready` 的消费者都必须保留这个区别。
- **修法：** `readiness()` 接受“读取/解析失败”的输入，返回与 `missing:brief` 不同的 completeness/why；`briefStatus()` 把 `readBrief` 的错误传进去；客户端 `not_ready` 分支渲染“读取失败/损坏”，至少不再声称“还没写”。zh/en 同步。
- **永久回归：** 主回归放 `tests/lib/cockpit/` 下新增的 brief-readiness spec（host 事实）；客户端文案加 `tests/contracts/cockpit-documents.spec.mjs` 的 case 作附加 guard。两张测试覆盖同一契约的两端，卡里 `- 永久回归` 只合法地写一个，另一个在 `## 红绿证据`/change 里报告。
- **边界：** 真正缺失 brief 仍是 `not_ready` + `missing: brief`；legacy（v8）不变；可解析但字段非法仍走字段级错误；任何解析错误都不是 500。
- **页面：** J8 的 `read failure is named` 从 KNOWN 转 PASS；这是 controlled observation。

### 3.4 `process-summary-outcome` — BUG-187（solo）

- **共同契约：** 阶段摘要命名该阶段的**持久结果**（已交付/未交付），不被后续 `check:*` 异常改写。
- **修法：** `summaryOf` 的 `closed` 分支先看 `present('final')`，再处理 `pending/current`；exception 仍独立呈现 gate 失败。
- **永久回归：** `tests/lib/cockpit/cockpit-process.spec.mjs` 的新 case：`closed + FINAL + 后续 check FAIL ⇒ closedDelivered`；边界：无 FINAL 的 closed 仍 pending。
- **页面：** J10 的 `closed summary is delivered` 从 KNOWN 转 PASS。

### 3.5 `retired-entry-sweep` — BUG-190 primary + BUG-188 carried（cluster）

- **共同契约：** “唯一入口”和“右侧栏 tab 集合”是**一份事实**：任何 live carrier 都不得再把 `新建推演` / `New simulation` 当成可达入口；当前 locale 必须用当前入口和页面名。
- **同组：** BUG-190（合同/文档/死代码/生成器）+ BUG-188（no-case 文案 + 中文 `Cases`）。
- **不并组：** BUG-185（session binding）、BUG-186/187（read model）；它们不共享这条规则。
- **落地顺序：** 1/1（一个 change 内一起修；先修文案/载体，再加 guard）。

**必须扫的 live carrier（卡内只列了 4 处，实际至少 13 处）：**

- [ ] `README.md`：首装说明、Installed signs、First simulation、troubleshooting 共 5 处；
- [ ] `packages/bizsim-pack/README.md` 的 plugin card；
- [ ] `packages/bizsim-pack/src/client/README.md` 的 tab 列表和 “New simulation form…”；
- [ ] `docs/design/40-cockpit.md` 的 “New simulation entry” 段；
- [ ] `openspec/specs/cockpit/spec.md`：Purpose、`The client tab is read-only…`、`The cockpit tab is discoverable…` 三处；与已有的 `The client offers one entry` 矛盾，需 delta 修正；
- [ ] `docs/decisions.md`：D80 移入 `## Superseded / Void`，新增一行 D145（或下一个可用号）记录 one-entry 收口；
- [ ] `tools/release/export-dist.mjs` 的安装手册文案；重新生成 `_dist/安装手册.md`；
- [ ] `src/client/surfaces/cases.mjs` 的死 `NewCaseTab` / `NewCaseForm`；
- [ ] `src/client/constants.mjs` 的死 `NEW_ID` / `NEW_KIND`；
- [ ] `src/client/dictionaries-{zh,en}.mjs` 中只被死表单使用的 `new.*` 键（保留 Cases 仍在用的 `new.taskDetail` / `new.submitting`）；
- [ ] `probes/e2e/cockpit-shot.mjs` 的 `--view new` 路径与 `probes/e2e/README.md` 的 “New simulation first screen”；
- [ ] `tests/contracts/readme-facts.spec.mjs`：它现在**钉死了旧事实**（“four tab types” + “New simulation form writes…”），必须改成派生自 live registration；
- [ ] `src/client/client.js`：`pnpm build:client` 重建。

**修法：**

1. 把“四个 live tab”从 `cockpit-client.spec.mjs` 的 `boot().types` 派生，断言 `client/README.md`、`docs/design/40-cockpit.md`、`openspec/specs/cockpit/spec.md` 的列表一致；这是 190 的永久回归。
2. 在同一个 suite 加一条 188 的永久回归：扫描 zh/en 两份 `brief.noCaseHint`，不得出现 `新建推演` / `New simulation` 作为入口，中文不得出现裸 `Cases`；同时 `cases.entryHint` 仍是“新会话 → 贴 BP”。
3. 文案改为“从 案件 打开一个，或开始一个新会话并贴 BP；这里会显示它的决策简报”；英文同步。
4. delta spec 用 MODIFIED 修掉三处旧 tab 列表，保留 `The client offers one entry`；不新增第二个入口。
5. `readme-facts` 改成断言 one-entry 事实与 live tab 集合；删掉钉死旧表单的断言。
6. 生成物：`pnpm build:client`、`pnpm export-dist`；若 assembled surface snapshot 含 tab 列表，按 `pack-install` 的流程重录并审 diff。

**风险：** spec/decision 是历史层，不能为了过 guard 改写历史；guard 只扫 live 区（`docs/decisions.md` 的 `## Superseded / Void` 之前）。若评审认为 188 的 locale 子句与 190 的 tab 集合是两个家族，拆出 188 的中文 `Cases` 子项为一张新卡，190 继续携带 188 的退役入口部分。

### 3.6 `session-case-binding` — BUG-185（先诊断，后决定载体）

**已知：**

- 三条解析来源 + 单 run fallback + DSH blank-session 复用，至少四种解释能产生同一症状；
- 卡里的“workingDirectory 返回上一个会话的 run”只是其中一种；
- 代码和测试都把单 run 推断当成既有行为，不能直接删。

**Wave 0 spike（只读，timebox）：**

1. 跑 `node probes/e2e/journey.mjs --only J12`，记录打开案件时的 session id 和点“新会话”后的 session id；相同/不同决定完全不同的根因。
2. 读该 session 的 log：是否有 `working-directory/change` 到 run；`sessionListMetadata.blank` 是否仍为 true；`summary.cwd` 是项目还是 run。
3. 在 `bindRoute` 临时加只读日志（或用现有 route fixture）记录 `resolveRunForSession` 的 `source`：`binding` / `single` / error。
4. 写一页 observation 到本线程，更新 BUG-185 的 `## 根因`（trigger/mechanism/owner/boundary/falsifier），再决定 `修就绪` 还是 `需要人`。

**决策树：**

| spike 结论 | 载体 | 备注 |
|---|---|---|
| 同一个 blank 会话被复用，且 pack 能创建不复用的会话 | pack-side fix change | 优先；需确认 `sessions.create({sessionId})` 的公开语义，不伪造 DSH 行为 |
| 同一个 blank 会话被复用，但只能改 DSH 的 blank 判定 | 上游 DSH issue + `需要人` | vendor 只读；不要用本地 hack 假装修好 |
| 不同会话，working-directory projection 继承 | 上游 DSH issue + pack 侧显式绑定校验 | 卡里原假设，需先证明 |
| 产品接受“新会话回到当前 blank 案件” | 改 spec/预期（issue，不是 bug fix） | 不推荐；J12 的期望与 spec 的 no-case 冲突 |

**若走 pack-side fix：**

- 把 `resolveSessionBinding`（会话显式绑定）与 `resolveWorkspaceRun`（`?run=<workspace>` 路径推断）分开；live session 不再用 `single` fallback 当绑定；
- 保留显式 bind / `mode: view` / 多 run 的 no-run 404；
- 永久回归：`tests/lib/host/host-workspace.spec.mjs` 的新 case + route case + J12；
- 评审：state seam，独立 subagent/user。

## 4. 流程门：保证沿着我们自己的流程修

### 4.1 每张卡的状态门

| 转换 | 必须有的内容 | 命令 | 机器检查 |
|---|---|---|---|
| `调查中 → 修就绪` | 契约引用；可复现步骤；根因（trigger/mechanism/owner/boundary/falsifier）；`## 本该红的检查`；`## 修复编组`（solo/cluster + 共同契约 + 同组/不并组）；`## 修好判据`（正确 lane 的永久回归 + boundary）；P1 的 omission 非空 | `node tools/backlog/move.mjs <id> --status 修就绪` | `node checks/verify/openspec.mjs` |
| `修就绪 → 已落修` | change 已建；先红后绿；`## 红绿证据`（先红/后绿/变异 + reverse diff）；`- 永久回归: <file> :: <title>`；`## 修复关联` 有存在的 system path | `node tools/openspec/new-change.mjs <change> --issue <bug> [--carried ...]`；修完 `node tools/backlog/prove-red.mjs <id>`；`node tools/backlog/move.mjs <id> --status 已落修` | 同上 + `prove-red` RED→GREEN |
| `已落修 → 已修` | change tasks 全勾；Delivery Record；影响面与 git diff 对账；review + note；`prove-red` note | `node tools/openspec/archive-change.mjs <change> --issue <bug> --close --review ... --note "... RED then GREEN"` | 归档后 `node tools/openspec/archive-index.mjs` |

**硬规则：**

- `prove-red` 要求被修文件已 commit 且干净；反向补丁只含 fix，不含测试或无关文件；先 RED 后 GREEN，缺一不可。
- **cluster 不等于打包证据**：每个成员有自己的 `## 红绿证据`、自己的 `- 永久回归`、自己的 `prove-red`；primary 关闭时 carried 卡各自 `--close` + 自己的 `--note`，不能复制 primary 的 note。
- `修就绪` 的 gate 现在只硬检 `根因` + `修好判据`；`修复编组`、`本该红的检查`、lane 的正确性由人和 review 检查，不能因为 gate 放行就跳过。
- 不为了过测试改 contract/spec/gate 去接受行为；如果正确行为未定，停回 `调查中`/issue。
- 不 drive-by refactor；不把“重试/超时/等待”当修复；不 silently 修一个没卡的 sibling。

### 4.2 每个 change 的评审级别

| change | 级别 | 理由 |
|---|---|---|
| `test-port-isolation` | `skipped` + note | 只改测试；`skip_specs`，不碰 `src/` |
| `inline-code-shielding` | `user` 或 `reviewer: subagent:<id>` | 触碰 gate predicate / 文法共享 owner |
| `brief-readiness-attribution` | `agent` 或 subagent | contract；两个消费者 |
| `process-summary-outcome` | `agent` 或 subagent | contract |
| `retired-entry-sweep` | **user**（推荐）或独立 subagent | spec delta + decisions + 生成手册 + 公开文案 |
| `session-case-binding` | `user` 或 `reviewer: subagent:<id>` | state seam；可能牵涉上游/产品决策 |

`review: agent` 只能用于不触 `seam: gate|protocol|state`、`CHARTER.md`、`checks/gates/` 的 change；否则必须 user 或独立 subagent。

### 4.3 每个 change 的收口清单

- [ ] `## 可观察断言` 指向真实入口（CLI/`bsim`/页面/安装路径），不是单元函数的复述；
- [ ] tasks 以 red test 开头，一行一个 symptom；
- [ ] Delivery Record 的 `影响面` 与 `git diff --name-only` 双向对账；
- [ ] `证据坐标` / `先红检查` 是实际跑过的，不是模板；
- [ ] 未执行的检查写进 `未执行的检查`，不省略；
- [ ] `pnpm verify:fast`（或 `node checks/verify/verify.mjs --skip-pack`）在每个 change 收口；全量 `pnpm verify` 在最后一个 change / 归档前；
- [ ] 归档后 `node tools/openspec/archive-index.mjs`，卡归档、change 归档、status 一致。

### 4.4 每波的程序门

- 每波结束：`node checks/test/run.mjs --all`（或环境修好后 `pnpm test`）+ `node checks/verify/verify.mjs --skip-pack`；记录实际时间/结果；
- 页面证据：`node probes/e2e/journey.mjs --only J8|J10|J12`，把 KNOWN 逐条转 PASS；这是 controlled observation，不是 deterministic gate；
- `node probes/analyze/backlog.mjs` 看 live cards + next action；不要靠扫目录判断状态；
- 不把 `runtime/` 本地截图/报告写成 release 证据；L4 仍不声称。

### 4.5 环境预检（Wave 0）

当前 `.npmrc` 的 `store-dir=runtime/smoke-workspace/pnpm-store` 不存在，而 `node_modules` 来自 global store；`pnpm <script>` 会触发一次非 TTY 的 modules purge，直接失败。执行期两个选择：

1. 先 `CI=true pnpm install` 把 store 对齐（需要网络/本地镜像），之后用文档里的 `pnpm` 命令；
2. 不对齐环境，改用 `node <script>` 等价入口（`node checks/test/run.mjs --all`、`node checks/verify/verify.mjs --skip-pack`、`node tools/backlog/move.mjs`），并在 Delivery Record 的“未执行的检查/偏差”里记下。

**不要把 `.npmrc` 或 `node_modules` 的修复混进任何 bug fix change。** 这是 Wave 0 的独立环境动作。

## 5. 系统视角：为什么会一次冒出 7 个

这 7 张卡不是 7 个独立事故，而是四类结构问题的样本：

1. **一份事实，多个 carrier。**
   BUG-184 的“行内代码遮蔽元字符”在 `stripComments` 有一份、`splitRow` 没有；BUG-188/190 的“唯一入口/tab 集合”在字典、README、设计、spec、死代码、生成器里各有一份。只改症状所在的 copy，下一次退役/下一次文法扩展还会漏。**修复的判据是：删掉了哪份事实副本或调用者义务。**
2. **一个派生状态被压成一个桶。**
   BUG-186 把“不可解析”压成“缺失”；BUG-187 把“阶段结果”压成“当前 state”。读模型应让每个派生状态带 cause/durable outcome，渲染层不要从一个 null/current 猜原因。它们是同一设计原则的两个实例，但 owner 和契约不同，**不能合成一个 change**。
3. **两个问题共用一个 resolver。**
   BUG-185 的 `resolveRunForSession` 同时回答“这个会话显式绑定了哪个 run？”和“这个 workspace 路径指哪个 run？”。单 run fallback 对后者合理，对前者会造成隐式领养；再加上 DSH 的 blank 会话复用，“新会话”可能不是新会话。修复必须先把问题拆开，再谈代码。
4. **测试拥有一个它没有声明的环境假设。**
   BUG-189 把“3132 空闲”当成测试前提。测试执行打印出来的命令，就要拥有该命令的环境；否则它在 dev GUI 日常态下必红。修复应让 RED 确定，而不是靠宿主机状态。

**杠杆点：**

- 每个 change 在修 owner 的同时，加**一条机器可导出的 guard**（语法语料、readiness spec、process spec、live tab 派生、测试内占用端口）；不要新增常设 ledger 或第二个 tracker。
- 对 188/190 这种“文档 + 代码 + spec”类，guard 必须从 **live registration** 派生，而不是再写一份“允许的列表”；否则 guard 自己成为第五份副本。
- 对 184，guard 必须覆盖 `\|`、真多列、围栏、注释四条 boundary；否则“修好一个例子”会在下一个 consumer 复发。
- 对 185，guard 必须同时覆盖显式 bind / view / 多 run no-run / 单 run 新会话四种状态；只测 J12 会漏掉 route 的路径推断。

**反模式（本计划明确禁止）：**

- 一卡一 change 的默认；一个 change 装两个契约家族；
- 先修代码再补复现；`## 根因` 写“抛错的那一行”；
- 测试写在修复之后、从未红过；反向补丁带测试或无关 diff；
- 为了让旧测试过而改 contract/test/gate；把 190 做成“删掉几行文档”而没有 guard；
- 把 185 做成“在 `resolveRunForSession` 加一个 if”而没有先决定会话所有权/blank 复用；
- 把 189 做成“跳过该 case”而不制造确定的 RED。

## 6. 风险与停点

| 风险 | 触发 | 停点/动作 |
|---|---|---|
| BUG-185 机制未证明 | spike 不能区分三种来源 | 停在 `调查中`，卡 `需要人` 或开上游 issue；不建 fix change |
| BUG-185 需要改 vendor | blank 判定/投影继承只能在 DSH 修 | vendor 只读；开 DSH issue + `需要人`，不做本地 hack |
| BUG-190 变成新产品决策 | 修 spec 时发现“唯一入口”本身要改 | 停回 issue/`需要人`；bug fix 不发明新入口 |
| BUG-190 guard 误伤历史 | `docs/decisions.md` 的 Superseded 区含旧词 | guard 只扫 live 区；历史行保留 |
| BUG-184 破坏边界 | 共享扫描器改变 `\|`/围栏/注释行为 | 回到 `修就绪`；补 boundary 语料，不放松文法 |
| BUG-186/187 越界改契约 | 修 attribution 变成改 readiness/phase 语义 | 停回 issue；只修“归因”，不改状态机 |
| BUG-189 测试不稳定 | 绑定 3132 与 dev GUI/并行测试冲突 | 测试内检测 `EADDRINUSE`，不依赖固定空闲；必要时 visible skip + owner，但 skip 不是 pass |
| 生成物失配 | `client.js`、`_dist/安装手册.md`、surface snapshot 未重建 | 在 change 内重建并审 diff；`pack-install` 会抓 |
| 环境阻塞 | `pnpm` store 不一致 | Wave 0 独立处理；执行期用 `node` 等价入口并记录 |

## 7. 批准后的 goal seed

> 目标：按 `_backlog/research/2026-11-21-e2e-quality/2026-11-22-remediation-plan.md` 执行修复程序：先 Wave 0（基线、BUG-185 spike、190/188 编组确认），再按 Wave 1–4 落地 `test-port-isolation`、`inline-code-shielding`、`brief-readiness-attribution`、`process-summary-outcome`、`retired-entry-sweep`，最后处理 `session-case-binding` 或转 `需要人`。每张卡走 `调查中 → 修就绪 → 已落修 → 已修`；每个 change 一个契约家族；每个成员有自己的 red→green 与 `prove-red`；每波跑 `node checks/test/run.mjs --all` 与 `node checks/verify/verify.mjs --skip-pack`；BUG-185 在机制未证明或 remedy 未定时停在 `需要人`；只报告实际跑过的检查，页面证据标 controlled observation。

**批准后第一个动作不是写代码**，是 Wave 0：跑基线、做 185 spike、把 190/188 的 `## 修复编组` 改成 cluster 并确认 190 的 severity。

## 8. 需要用户拍板的三件事

1. **BUG-185 的预期**：新会话在没有显式打开案件时，必须是 no-case 空态（当前 J12/spec 的期望），还是可以回到当前 blank 案件？推荐前者；若选后者，这是 spec 变更，不是 bug fix。
2. **BUG-188 + 190 是否合成一个 cluster**：推荐合成 `retired-entry-sweep`（一个契约：退役入口不得有 live carrier；当前 locale 用当前入口）。若你认为中文 `Cases` 是独立问题，就把 188 的 locale 子句拆成新卡。
3. **BUG-190 是否升 P1**：推荐升，因为 README/安装手册是首装路径，当前把用户指向不存在的入口；P2 会把它排到用户可见问题之后。

## 9. 证据与参考

- 卡：`_backlog/bugs/BUG-184…190`；研究线程：`_backlog/research/2026-11-21-e2e-quality/`。
- 方法：`_backlog/methods/bug-fix.md`（ladder、cluster、red→green、stop conditions）、`_backlog/methods/issues-to-openspec.md`（change set/cardinality）。
- 合同：`openspec/specs/cockpit/spec.md`、`openspec/specs/run-gates/spec.md`；变更生命周期：`openspec/AGENTS.md`。
- 证据分级：`docs/evaluation.md`；lane：`docs/testing.md`；`prove-red`：`tools/backlog/prove-red.mjs`。
- 已复现：184（G11 最小例 + `runs/l4-lead-20261028` 两条 G11）、187（`closed.state=current`、`summary.key=closedPending`、`final.present=true`）；185 的 `single`/`binding` 分支已用临时 workspace 验证，真实 J12 待 spike。
