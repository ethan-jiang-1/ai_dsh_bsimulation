---
topic: e2e-quality
intent: 把第二轮 e2e 产出的 7 张缺陷卡收敛成有次序、可机械验证的修复程序，作为 goal 的执行依据
---

# 修复程序（第二轮）：7 个新缺陷 → 5 个 fix change + 1 个人类决策

> 状态：**计划，已按本机 HEAD 复验**。本文件不是授权；每个 change 仍走
> `_backlog` → `openspec` 生命周期。执行由 goal 驱动，执行边界见 §7。
> 依据：`_backlog/AGENTS.md`、`_backlog/methods/bug-fix.md`、`openspec/AGENTS.md`、
> `docs/testing.md`、`docs/evaluation.md`、`docs/spec-trace.md`。
> 盘点日期：2026-11-22。基线：HEAD `14f44ed`，工作树干净。

> **执行结果（2026-11-22）**：本计划已按 goal 执行完毕——5/5 change 归档、7/7 新卡归档
> （193、192、198、194、195、197、196），`verify` 21 gates 与 `test` 182 files 全绿；
> BUG-185 仍 `需要人`（只读诊断 + 三选一备忘已补进卡内）。结果与残差见
> [README](README.md) 的「第二轮结果」。

## 0. 结论先行

1. **7 张新卡不是 7 个补丁。** 按契约家族收敛为 **5 个 fix change**（7 张卡全数携带）；
   卡片数量不是边界，契约家族是。
2. **次序：P1 两个 change 先进，P2 三个 change 随后。** 同严重度内按
   “爆炸半径从窄到宽 + 共同 owner 的依赖”排序，而不是严重度单轴：
   `workspace-runset-containment`(193) → `case-read-containment`(192+198) →
   `read-failure-attribution`(194+195) → `case-row-error-visibility`(197) →
   `retired-entry-carrier-guard`(196)。
3. **第 8 张卡 BUG-185 保持 `需要人`。** 它是产品/上游决策，不是本程序的修复目标；
   本程序只做一次只读诊断，把三个选项收成一张可拍板的对比表。
4. **系统视角：7 个缺陷是 3 类结构问题的样本。** 每类只在“删掉了哪份事实副本或
   调用者义务”这个判据下才算修完；每个 change 留一条从单一 owner 派生的机器 guard，
   不新增常设台账、不新增第二 tracker。
5. **基线健康，没有 Wave 0 环境债。** `pnpm verify` 21 gates PASS（含 pack），
   `pnpm test` 1557/1557（181 files / 48.9s），`pnpm verify:fast` 19 gates PASS。
   上一轮 `.npmrc` store 的问题已不存在。

## 1. 盘面：7 张卡 + 1 张阻塞卡

### 1.1 我在 HEAD `14f44ed` 上实际跑过的复验

不引用卡片的历史观察，只记录本次执行的结果；命令与输出就是计划的地基。

| 卡 | 严重度 | 状态 | 复验（命令 → observed） |
|---|---|---|---|
| [BUG-192](../../_archive/bugs/BUG-192-final-containment-gate.md) | P1 | 调查中 | `cp -R runs/case-c2-e2e /tmp/…/case-final`，`deliverables/` 移到案例外再 symlink 回来，`bsim check --gate final` → **`PASS final`, exit 0** |
| [BUG-193](../../_archive/bugs/BUG-193-workspace-runs-symlink-escape.md) | P1 | 调查中 | `ws/runs -> /tmp/…/outside`，`bsim init --workspace ws …` → **exit 0**，`outside/case-symlink-write` 出现 |
| [BUG-194](../../_archive/bugs/BUG-194-corrupt-settings-overwrite.md) | P2 | 调查中 | 截断的 `_run-settings.json`，`readRunSettings(ws)` → **默认对象（`pace:"auto"`）**；读取本身不改字节，覆盖发生在页面挂载的 locale handoff |
| [BUG-195](../../_archive/bugs/BUG-195-null-brief-reported-missing.md) | P2 | 调查中 | `DECISION.json` 内容 `null`，`buildProjection()` → **`completeness:"missing:brief"` + `why:"… is not written"`**，`errors: []` |
| [BUG-196](../../_archive/bugs/BUG-196-retired-entry-sweep-leftovers.md) | P2 | 调查中 | `openspec/specs/cockpit/spec.md` Purpose 仍列 `新建推演`；`client/README.md` 仍写 “the create form”；`surfaces/cases.mjs` 无 `NewCaseForm`/`NewCaseTab` |
| [BUG-197](../../_archive/bugs/BUG-197-malformed-case-card-hides-error.md) | P2 | 调查中 | 代码读证：`cockpit/cases.mjs` 的 row 保留 `error`；`client/surfaces/cases.mjs` 的 `CaseCard` 不读它；`cockpit-client.spec.mjs` 无该断言 |
| [BUG-198](../../_archive/bugs/BUG-198-g18-read-containment.md) | P1 | 调查中 | `assessment/DECISION.json` 叶子 symlink 到案例外，`bsim check --gate brief` → **`PASS brief`, exit 0**；`buildProjection()` → `ready_with_gaps conditional_go []`（读了外部 brief） |
| [BUG-185](../../_archive/bugs/BUG-185-new-session-inherits-case.md) | P1 | **需要人** | 阻塞于 blank-session 复用/产品预期三选一；本程序不做状态变更 |

### 1.2 每张卡离 `修就绪` 还差什么

7 张新卡的 `## 根因`（trigger/mechanism/owner/boundary/falsifier）与 `## 修好判据`
都已成形，`## 本该红的检查` 也都回答了。缺的是**可机器落地的一致性**：

| 缺项 | 影响卡 | Wave 0 动作 |
|---|---|---|
| `## 修好判据` 一行写两个“以及”的永久回归 | 192 / 193 / 194 / 195 / 198 | 只保留一条 `- 永久回归: <file> :: <title>`（gate 与 `prove-red` 只读第一条）；第二条改为 `- 附加判据: <file> :: <title>` |
| 194/195 的 `## 修复编组` 仍是 solo | 194 / 195 | 改为 cluster：194 primary 命名 195，195 写 primary；共同契约 = 一个存在但不可用的文件是读失败，不是缺失/默认 |
| BUG-185 正文含真实 session id | 185 | 换占位符（`session-<id>`），消掉 `hygiene` warning；状态不改 |
| guard 的 carrier 清单本身是手写副本 | 196 | 编组改为“派生 guard”，在 change 里替换清单（见 §5.5） |

## 2. 系统视角：为什么会一次冒出 7 个

### 2.1 三个类，不是七个事故

| 类 | 卡 | 被复制的事实 | 现在每个调用者各自承担的义务 | 修复后删掉的副本/义务 | 机器 guard |
|---|---|---|---|---|---|
| **A. 边界谓词** | 192, 198, 193 | “这个路径在 X 之内” | 每个读入口自己决定是否 `assertContainedPath`；每个写入口自己拼 `<workspace>/runs` | `read.mjs` 的绑定读者 + 一个 `runSetDir()` 解析器 | 静态 gate：gates/cockpit 不得裸读 case 路径；`runs` 只能经解析器 |
| **B. 读失败归因** | 194, 195, 197 | “存在但不可用 ≠ 不存在” | 每个读者把 read/parse 失败折成默认值、`null` 或丢掉 `row.error`；客户端再从 `null` 猜原因 | `catch { return default }`、`brief:null` 当缺省、`row.error` 只留在宿主 | 读者返回可区分结果；客户端渲染状态而非猜；规范场景 + 客户端契约测试 |
| **C. carrier 派生** | 196 | “live tab 集合 / 唯一入口” | 文档、README 模块表、spec Purpose 各抄一份；guard 再抄一份 7 文件清单 | 手写 carrier 清单（改为扫描 tracked tree + 从 registration/字典派生标签） | `cockpit-client.spec.mjs` 的派生断言 |

### 2.2 A 类：边界谓词是每个调用者的义务

同一句 G18 有四个 FINAL 消费者（gate / route / projection / process），只有 route 调用了
`assertContainedPath`；同一句“产品状态在 `<workspace>/runs`”有 14 处
`path.join(…, 'runs')`，只有 workspace 根被 canonicalize。上一轮 `cockpit-single-owner`
只把 containment 接到了 **route**，这一轮暴露的是**gate 和 read helper**；这不是修漏，
而是 owner 没完成：写路径有 owner（`write.mjs`），读路径没有。

**杠杆点：** 让“读”也有一个 owner。`read.mjs` 从“两个裸 fs 函数”变成“一个绑定到 case
root 的读者”；`workspace.mjs` 从“只校验 workspace 根”变成“`runs` 也由一个解析器给出”。
之后新加一个 gate 或新加一个 workspace 消费者，默认就是受保护的；静态 gate 只允许
一个合法入口，防止下一个人再抄一份。

### 2.3 B 类：读失败被折成缺失/默认，或被丢掉

三个消费者，三种折法，同一个错误：

- `readRunSettings`：`catch { return defaultRunSettings() }` —— 读失败伪装成“没有设置”；
- `readBrief`：`null` 返回 —— “解析成功但不是 brief”伪装成“文件没写”；
- `CaseCard`：row 带着 `error`，卡片不渲染 —— “读不了”伪装成“还没开始”。

BUG-186 的修复已经建立了“unreadable ≠ missing”的 readiness 形状，但没有把它推广成
**读入口的返回形状**。所以下一次（`null`、坏 settings、坏 row）还会各补一次。

**杠杆点：** 一个显式的读结果（absent / unreadable / invalid-shape / ok），宿主只产生它，
客户端只渲染它；“自动写回”必须建立在“读成功”的条件上。`null` 与 `{` 的区别不再是
两个分支，而是同一结果形状的两个值。

### 2.4 C 类：guard 自己成为第二份清单

`retired-entry-sweep` 把“入口”从 13 个 carrier 扫到 11 个，留下的两份恰恰是
spec Purpose 和 README 模块表；而 guard 自己是一份**手写 7 文件清单**。清单是第三份副本：
它知道“哪些文件该扫”，但不知道“新文件也该扫”。

**杠杆点：** 断言从唯一 owner（registration + 字典）派生，扫描集合从 tracked tree 派生
（排除历史与台账），这样“新增一个 carrier”默认会红，而不是默认被漏掉。

### 2.5 明确不做的事

- 不新设 ledger / tracker / 第二套状态；guard 用现有 gate 或现有 suite 的一条断言。
- 不为“统一”去重写所有 `path.join(…, 'runs')` 的无关语义；只让**消费者**走解析器。
- 不把 194/195/197 合成一个“归因大 change”：它们共享原则，但 owner、规范、证据面和
  回滚边界不同（详见 §3 的证伪步骤）。
- 不为系统视角新增 `docs/decisions.md` 行：这条判据已经由
  [bug-fix](../../methods/bug-fix.md) 的 “删掉了哪份事实副本或调用者义务”拥有，
  再加一行就是 CHARTER §8 说的重复载体。

## 3. 编组：5 个 fix change

### 3.1 编组通过（Step 4 的六步）

**Inventory：** 192/193/194/195/197/198 六张卡全部引用了契约并有可复现步骤；196 是
carrier 漂移，契约（四个 live tab + 唯一入口）同样已存在。
**Normalize：** 每张卡写成“trigger → path → expected vs observed”后，期望只有五个词：
G18 拒绝、`runs` 拒绝、读失败可区分、卡片显示错误、carrier 与 registration 一致。
**Hypothesize：** A 类的单一规则是“case 内读经 realpath 且出界即 G18，workspace 的 `runs`
是真实目录”；B 类是“存在但不可用 = 读失败，不是缺失/默认，不得自动覆盖”；C 类是
“入口与 tab 集合是一份事实，所有 live carrier 从它派生”。
**Falsify：** 拿最不同的一条验证分组——197（客户端卡片）是否被 B 类规则解释？**不能**：
宿主已经正确返回 `error`，坏的是客户端渲染。同原则、不同规则实例、不同 owner，必须拆。
193 是否被 A 类 case 读规则解释？**不能**：root 不同（workspace vs case），owner 不同。
**Bound：** 每组的非成员写在 §5 各 change 的“不并组”。
**Decide：** 5 个 change；7 张卡全数携带。

### 3.2 编组表

| # | change | 卡（primary ← carried） | 共同契约（一句话） | 主要 owner | seam | delta | 评审 |
|---|---|---|---|---|---|---|---|
| 1 | `workspace-runset-containment` | 193 solo | `<workspace>/runs` 是 workspace 内真实目录；任何消费者不得跟随 symlink 读写到外面 | `lib/workspace.mjs` + `lib/case-create.mjs` | state | deployment MODIFIED ×2 | 独立 subagent |
| 2 | `case-read-containment` | **192 primary ← 198 carried** | case 内每次读经 realpath，出界即 G18；FINAL 的四个消费者必须给同一个答案 | `lib/read.mjs` + `lib/gates/*` + `cockpit/{projection,process}.mjs` | gate | run-gates MODIFIED ×1 + cockpit ADDED ×1 | 独立 subagent |
| 3 | `read-failure-attribution` | **194 primary ← 195 carried** | 存在但不可用的文件是读失败，不是缺失/默认；不得被自动写回 | `lib/run-settings.mjs` + `lib/brief-core.mjs` + `lib/brief-readiness.mjs` | protocol | cockpit MODIFIED ×2 | 独立 subagent |
| 4 | `case-row-error-visibility` | 197 solo | 一个读不了的 case row 是卡片上的可见状态，不是未开始的正常卡片 | `client/surfaces/cases.mjs` + 客户端字典 | ui | cockpit ADDED ×1 | 独立 subagent |
| 5 | `retired-entry-carrier-guard` | 196 solo | 入口与 tab 集合是一份事实；live carrier 从它派生，guard 不另写清单 | spec Purpose + client README + `tests/contracts/cockpit-client.spec.mjs` | ui | 无（skip_specs；Purpose 直接改） | 独立 subagent |

### 3.3 非成员（防止 change 变成 bucket）

- 192/198 不包含 193：root 不同（case vs workspace）。
- 194/195 不包含 197：197 的宿主行已经正确，修的是客户端渲染。
- 197 不包含 196：196 是 spec/README 的漂移，没有运行时行为。
- 185 不进任何 change：它是产品/上游决策，见 §5.6。

## 4. 次序：为什么是这个顺序

| 波次 | change | 为什么现在 | 依赖 | 退出证据 |
|---|---|---|---|---|
| **W0** | 无代码：基线 + 卡片诊所 + 每 change 的 design 决定 | 先把可机器检查的形状补齐，避免开工后返工 | 无 | §6.6 清单通过 |
| **W1** | `workspace-runset-containment`（193，P1） | 爆炸半径最小（1 个解析器 + 4 个消费者）；先验证“containment 下沉到解析器”这个模式，再由它审查过的词汇去支撑 W2 的大扫 | 无 | `init`/new-case/settings/cases 四个入口拒绝；普通 workspace 全绿 |
| **W2** | `case-read-containment`（192+198，P1） | 最大、最结构；但它的一次机械扫需要一个已审过的 containment 模式，否则 review 无从下手 | W1 的模式（非代码依赖） | gate FAIL 命名 G18；projection/process 与 route 一致；静态 gate 变红 |
| **W3** | `read-failure-attribution`（194+195，P2） | 与 W2 共用 `brief-core`/读路径，放在 W2 之后避免同一文件两次改形；它是 B 类的宿主半 | W2（文件相邻） | 坏 settings 返回读失败且不被重写；`null` brief 不是 `missing` |
| **W4** | `case-row-error-visibility`（197，P2） | 客户端半；与 W3 同属 B 类，但 owner/证据不同，放 W3 之后避免同时改 cockpit 规范 | W3（规范同文件） | 坏 row 在列表里显示读失败，Open 不可用 |
| **W5** | `retired-entry-carrier-guard`（196，P2） | 纯 carrier + guard；放在所有 cockpit 规范 delta 之后，避免 delta 互相踩 | W3/W4（spec 同文件） | Purpose/README 与 registration 一致；guard 从清单改为派生 |
| **W6** | BUG-185 只读诊断 + 程序收口 | 机制未定/需产品拍板；诊断让决策变薄，但不越权 | — | 卡保持 `需要人`，附决策对比 |

**为什么 193（P1）先于 192（P1）：** 两者同严重度，但 193 的 owner 集是 1 个解析器 +
4 个消费者，192 是 ~15 个模块 + 一个静态 gate。先窄后宽让第一个独立评审成为第二个的
模板；这不是把 P1 往后排——两个 P1 都在 W1–W2 内完成。
**如果更想“先修用户可见”：** 可把 192 提到 W1、193 到 W2；唯一代价是第一个 change 的
评审重量更大。除此之外次序不变。
**为什么 196（docs）最后：** 它没有运行时风险，但它要改 spec Purpose 与一个 guard；
等 cockpit 的两个 delta 归档后再动同一文件，git 与 review 都更干净。

## 5. 每个 change 的执行卡

> 每张卡的 `## 修好判据` 已有 boundary；这里只落**新的**设计决定、delta、guard 和停点。
> 每个 change 的 `design.md` 用 bug-fix 方法里的 member table（一卡一行）展开。

### 5.1 `workspace-runset-containment` — BUG-193（solo，P1）

- **契约引用：** deployment “One resolver decides what a workspace input is” + “A workspace
  write refuses a run set”；AGENTS “产品状态是 `<workspace>/runs/case-<slug>`”。
- **设计决定（写进 design.md）：**
  1. **拒绝，不 canonicalize。** `runs` 是 symlink（无论指向内还是外）或非目录 → 拒绝，
     消息命名 workspace、`runs` 路径与链接目标；路由返回 400 + 可读 code。
  2. **一个解析器：** `runSetDir(workspace)` 放在 `lib/workspace.mjs`，校验
     “缺失 = 允许（按需创建）/ 目录 = 允许 / 其他 = 拒绝”，返回真实目录。
     `assertWorkspace`、`workspaceOfInput`、`ensureRunsDir`、`runSettingsPath`、
     `readWorkspace`、`adopt` 全部改走它；其余 `path.join(…,'runs')` 就地收口或记入
     `## 修复关联` 的“已扫/不扫”。
  3. **读侧同样拒绝：** `POST /bizsim/cases` 对 posted workspace 走同一解析器；拒绝时返回
     400（不是静默返回外部 9 个案例，也不是把该 workspace 悄悄丢掉）。客户端现有
     `cases.error` + “保留上次好行”的路径负责显示失败。**已知取舍：** 一个坏 workspace
     会让整次 cases 读取失败；这是 fail-closed 的代价，写进 design 的“rejected option”。
  4. **不做客户端改动、不加新文案。**
- **永久回归：** `tests/cli/init-workspace.e2e.mjs :: a symlinked runs directory is refused before the first write`
  **附加：** `tests/lib/cockpit/new-case.e2e.mjs :: cases/new does not write through a symlinked runs`
  （同一 change 的 tasks 再覆盖 `run-settings` 与 `cases` 两个入口）。
- **delta：** deployment MODIFIED “One resolver …” + “A workspace write refuses a run set”
  （各加一个 symlink `runs` 场景）。
- **guard / graduation：** 解析器是唯一 owner；`assertWorkspace` 不再自己拼 `runs`。
- **证据面：** L0 deterministic（e2e/route）；`bsim init` 的真实退出码与“外部零新文件”是
  反例断言的核心。
- **停点：** 若发现“拒绝”会破坏既有合法夹具（例如 setup 对不存在 `runs` 的 workspace
  执行 create），停回设计：允许“缺失”，只拒绝“存在且非目录”；不改 spec 去接受。
- **不并组：** 192/198（case 内读）、194/195（读失败）。

### 5.2 `case-read-containment` — BUG-192 primary ← BUG-198（P1）

- **契约引用：** run-gates G18 “the read or write fails naming G18”；cockpit “The FINAL read
  route serves a regular file inside the case”。
- **设计决定：**
  1. **绑定读者：** `read.mjs` 导出 `caseFiles(runDir)` →
     `{ exists, read, list }`，每次调用 `assertContainedPath(root, rel)`（不 `rejectSymlinks`：
     case 内合法链接仍可用；出界即 G18；`..` 出界即 G17）。裸 `exists/read` 不再导出
     给 case 读者。
  2. **消费者迁移：** `lib/gates/**`、`cockpit/{projection,process}.mjs`、
     `lib/{state,brief-core,brief-readiness,posture,navigation}.mjs` 的 case 读全部走读者；
     `readState`/`readBrief` 各自 contain 自己的文档；`fs.readdirSync` 改 `list`。
  3. **失败形状：**
     - gate：抛 `GrammarError` → `evaluateGate` 已把它转成失败 gate 并命名 G18；
     - projection/process：catch → 该文档“不可读/不存在于 case 内”，`final.exists=false`，
       process `closedPending`，`errors[]` 留一条；**不 500**；
     - brief：containment 失败走既有 `briefError` 分支 → `unreadable:brief`（BUG-186 的
       客户端渲染直接复用）；
     - route：400 不变。
  4. **静态 gate（graduation）：** 扩展 `checks/gates/document-only.mjs`（或同族新 gate）：
     在 gates/cockpit 里对 `runDir` 路径裸用 `fs.readFileSync/existsSync/readdirSync` 必须红；
     非 case 读（`package.json`、HTTP body）有明确豁免。**这条会触发 `checks/gates/`
     的独立评审要求。**
- **永久回归：**
  - 192：`tests/lib/gates/artifact-gates.spec.mjs :: the final gate refuses a FINAL outside the case`
  - 198：`tests/lib/gates/artifact-gates.spec.mjs :: a brief symlink outside the case fails G18`
  - 附加：`tests/lib/cockpit/cockpit.e2e.mjs` 的两条一致性用例（route 400 / projection 不渲染 /
    process `closedPending`）。
- **delta：** run-gates MODIFIED “The artifact grammar is one contract”（加一条 gate 读的
  G18 场景）；cockpit ADDED “Every FINAL consumer gives the same answer”（gate/projection/
  process/route 四处一致）→ 新 trace 行。
- **反例（可观察断言）：** 恢复 `exists/read` 的裸读或去掉 `caseFiles` 的 containment，
  对应 gate 测试必须红；给 `deliverables/` 换回 symlink，`bsim check --gate final` 必须 FAIL
  并打印 `G18:`。
- **扫尾清单（change tasks 逐项）：** FINAL 四消费者；brief/basis/assessment 三类；
  目录读（`panel/verdicts`、`pev/a/iter-*`）；`state.json`；本地 `runtime/` 夹具不作为
  证据。若发现非 verdict/render 路径的兄弟（例如 `bsim status` 的诊断读）在本 change 内
  机械可修就修；否则在卡里写“不扫 + 理由”，不静默留。
- **证据面：** L0 deterministic（gate spec + cockpit e2e）；L1 可选 controlled observation
  （J9/J17，需要 dev GUI + CDP；不可用就记“未执行页面面”，不声称）。
- **停点：** 若某个 gate 的合法 fixture 依赖“读 case 外文件”（例如模板/参考文件），
  回设计：该路径显式声明为非 case 读，而不是放松 containment。
- **不并组：** 193（workspace 边界）。

### 5.3 `read-failure-attribution` — BUG-194 primary ← BUG-195（P2）

- **契约引用：** cockpit “The composer settings entry names the current pace”（读失败不得
  声称一个 pace）+ “An unreadable brief is named as unreadable”。
- **设计决定：**
  1. **一个读结果：** `readRunSettingsResult(workspace)` → `{ok:true, settings, absent}`
     或 `{ok:false, error}`；缺失 = `ok:true, absent:true`（默认值，入口显示 `设置 · 自动`），
     损坏/不可读 = `ok:false`。`readRunSettings` 只作为内部便利包装，不再吞错。
  2. **路由：** GET 对 `ok:false` 返回 500 + `code: 'settings-unreadable'`；客户端既有
     失败路径把 entry 置为 `设置 · 未读取`，且 `persisted` 保持 `null`，locale handoff
     **不会**自动写回（现有 `!current.persisted` 早退）。POST 是显式保存，允许替换坏文件；
     它用结果读 locale，读不到就用请求/default。
  3. **brief：** `readBrief` 对“解析成功但顶层非对象”（`null`/`[]`/`"x"`）抛可区分错误；
     `briefStatus` 走既有 `unreadable:brief` 分支；客户端既有的“读取失败”渲染复用。
     这比“只修 null”多统一了一格：`[]`/`"x"` 也不再走字段级 missing。
  4. **不做：** 不改 `resolveDeliveryLanguage` 的回退（它是读，不是自动写）；不改 entry
     文案；不加新 key。
- **永久回归：**
  - 194：`tests/lib/run/run-settings.spec.mjs :: an unreadable settings file is not replaced by defaults`
  - 195：`tests/lib/cockpit/brief-readiness.spec.mjs :: a null brief is unreadable, not missing`
  - 附加：`tests/contracts/cockpit-settings-client.spec.mjs :: the entry falls back after a corrupt read`
    （并断言没有 POST 发生）；`tests/contracts/cockpit-documents.spec.mjs` 的 Brief 文案。
- **delta：** cockpit MODIFIED “Run settings persist as one workspace file”（加“不可读 =
  读失败、不得自动覆盖”场景）+ MODIFIED “An unreadable brief …”（加“非对象 JSON”场景）。
- **guard / graduation：** 删除 catch-all；删除 `brief:null` 作为“缺失”的哨兵。
- **停点：** 若“非对象 → unreadable”与某条既有 v8/legacy 夹具冲突，保留 legacy 行为，
  在场景里写清只对当前 schema；不为了让测试过而把 `[]` 继续当字段级。
- **不并组：** 197（客户端渲染）、192/198（路径 containment）。

### 5.4 `case-row-error-visibility` — BUG-197（solo，P2）

- **契约引用：** `cockpit/cases.mjs` 的 row 契约（“degrades one bad bundle as a row and never
  throws”，`error` 是给 UI 的诊断）；这是**契约补全**：把“卡上要显示”写成要求。
- **设计决定：**
  1. `CaseCard` 渲染 `row.error`：错误标签 + 一行可读文案（zh/en 同 change 加
     `cases.unreadable`），原始路径/解析文本只放 `title` 作为诊断；
  2. 有 `error` 的 row：Open 禁用（`openSelected` 也短路，防绕）；
  3. 正常/legacy/not-ready 卡片不变；宿主 row 形状不变；不加路由。
  4. `pnpm build:client` 重建 `client.js`（`client-modules.spec.mjs` 会验新鲜度）。
- **永久回归：** `tests/contracts/cockpit-client.spec.mjs :: a malformed case row renders its error and does not offer a failing open`
- **delta：** cockpit ADDED “An unreadable case row is named on its card” → 新 trace 行。
- **guard / graduation：** 客户端消费宿主已保证的字段；不再有“error 只给宿主”的隐含契约。
- **证据面：** L0 deterministic（客户端契约）；L1 可选 J16 截图（controlled observation）。
- **停点：** 若审阅认为“禁用 Open”改变产品行为（例如应允许打开后修复），保留渲染错误 +
  不在本卡决策承载，转 issue；本 change 仍可只做“渲染错误”这一半并携带卡。
- **不并组：** 194/195。

### 5.5 `retired-entry-carrier-guard` — BUG-196（solo，P2，skip_specs）

- **契约引用：** cockpit 的 tab 列表要求（四个 live tab）+ “one entry”；Purpose 与要求
  矛盾。
- **设计决定：**
  1. 直接改 `openspec/specs/cockpit/spec.md` 的 **Purpose**（schema 明确：既有 capability
     的 Purpose 直接编辑，不走 delta）：`BizSim Cockpit / Cases / Process / Run settings`；
  2. 改 `packages/bizsim-pack/src/client/README.md` 模块表：`surfaces/cases.mjs` = the Cases
     page（删 “and the create form”）；
  3. **guard 派生：** 把手写 7 文件清单换成 tracked-tree 扫描（`git ls-files` 中含
     `新建推演`/`New simulation` 的文件），排除历史与台账：
     `_backlog/**`、`openspec/changes/archive/**`、`docs/decisions.md`、guard 自身；
     命中即红。标签集合从 `boot().types` + 字典派生，断言 spec Purpose、client README、
     design doc 各含四个 live 标签、不含退役入口。
  4. `skip_specs: true`（只动 spec/README/测试/guard，不碰 `packages/bizsim-pack/src/` 运行时；
     `client/README.md` 是文档路径，不算 runtime）。
- **永久回归：** `tests/contracts/cockpit-client.spec.mjs :: the retired entry has no live carrier`
  （扩展为派生扫描）。
- **delta：** 无（Purpose 直接改；requirements 已由 `retired-entry-sweep` 写对）。
- **guard / graduation：** 删除手写 carrier 清单——guard 不再知道“该扫哪些文件”，只知道
  “除历史外都不许出现”。
- **停点：** 若 tracked-tree 扫描把合法的历史/台账文件扫红，先修排除规则（按目录，不按
  文件名白名单）；不要为了绿而把清单加回来。
- **不并组：** 无（docs/spec only）。

### 5.6 BUG-185：只读诊断，不改状态

不做 fix change，也不动 `需要人`。只做一次可复跑的诊断，把三个选项压成一张对比表：

1. 跑 `probes/e2e/journey.mjs --only J12`（若 dev GUI + CDP 可用），记录“打开案件时的
   session id”与“点新会话后的 session id”是否相同；
2. 读该 session 的 projection cache：`identity.cwd`、`workingDirectory.val`、
   `sessionListMetadata.blank`；
3. 按结论把 `## 根因` 的证据补全，附“上游 DSH / pack-side / 接受预期”三行的代价与
   反例；卡状态保持 `需要人`（只有用户能选）。

## 6. 流程保障：每个 change 的 runbook

### 6.1 状态门（机器判定）

| 转换 | 前置内容 | 命令 | 自动检查 |
|---|---|---|---|
| `调查中 → 修就绪` | 根因、修好判据、修复编组、P0/P1 的本该红的检查 | `pnpm backlog:move <id> --status 修就绪` | `pnpm openspec:check` |
| `修就绪 → 已落修` | change 已建、先红/后绿/变异 + reverse diff、`- 永久回归`（文件与标题真实存在）、修复关联有系统路径 | `pnpm openspec:new …`；修完 `pnpm backlog:prove-red <id>`；`pnpm backlog:move <id> --status 已落修 --change <ch>` | 同上 + `prove-red` RED→GREEN |
| `已落修 → 已修` | change 归档、review + note（含 prove-red 结果） | `pnpm openspec:archive <ch> --issue <id> --close --review agent --reviewer subagent:<id> --note "…"` | `pnpm openspec:archive` 内的 gate；归档后 `pnpm openspec:index` |

### 6.2 五次提交的节奏（照上一轮已归档 change 的做法）

1. `openspec:new` 产出 + 先红测试 → `test(<area>): reproduce <symptom> (BUG-NNN)`
2. 修复（先不提交）→ 生成反向补丁 `git diff -R -- <修复文件>` → 修复 + `pnpm test:census`
   （计数变了）+ `docs/spec-trace.md`（requirement 的 proof 行变了）一起提交 → `fix(<area>): …`
3. 卡里写 `先红`/`后绿`/`变异` + ```diff 反向补丁 → `backlog:move 已落修`（guard 校验证据）
   → `pnpm backlog:prove-red <id>`（要求补丁涉及的代码在 HEAD 干净）→ 卡与 change tasks
   一起提交 → `test(<area>): record the BUG-NNN prove-red result`
4. 独立 subagent 评审 → 归档（change + primary 卡） → `openspec: <ch> and close <cards>`
5. carried 卡各自 `--close --note`（不复制 primary 的 note）

> 反向补丁的方向是 `git diff -R`（`--- b/…` / `+++ a/…`），它应用到 HEAD 就是重新引入缺陷；
> 补丁只含修复，不含测试或无关文件。若补丁不 apply，用
> `git diff -R <fix-commit>^..<fix-commit> -- <修复文件>` 重新生成，不手改。

### 6.3 命令清单（逐字）

```sh
# 0 基线（每个 change 开始前）
pnpm backlog:status
pnpm verify:fast

# 1 就绪 + 建 change
pnpm backlog:move BUG-193 --status 修就绪
pnpm openspec:new workspace-runset-containment --issue BUG-193
#   cluster: pnpm openspec:new case-read-containment --issue BUG-192 --carried BUG-198

# 2 先红：写测试，跑命名用例，记录实际失败文本
node --test tests/cli/init-workspace.e2e.mjs
git add -A && git commit -m "test(cli): reproduce a symlinked runs escape (BUG-193)"

# 3 修复 + 收口
pnpm test:census            # 仅当 case 计数变化
pnpm verify:fast
git add -A && git commit -m "fix(cli): refuse a symlinked runs before the first write (BUG-193)"

# 4 证据 + 变异（补丁来自第 3 步提交前的 git diff -R，已随 fix 提交）
#   卡里写 先红/后绿/变异 + ```diff 反向补丁
pnpm backlog:move BUG-193 --status 已落修 --change workspace-runset-containment
pnpm backlog:prove-red BUG-193
git add -A && git commit -m "test(cli): record the BUG-193 prove-red result"

# 5 全量门 + 归档
pnpm verify                  # 21 gates，含 pack-install
pnpm test                    # 全 lane
pnpm openspec:check
pnpm openspec:archive workspace-runset-containment --issue BUG-193 --close \
  --review agent --reviewer subagent:<id> \
  --note "prove-red BUG-193 RED then GREEN; review <verdict>"

# cluster carried
pnpm openspec:archive case-read-containment --issue BUG-198 --close \
  --review agent --reviewer subagent:<id> \
  --note "prove-red BUG-198 RED then GREEN"
pnpm openspec:index
pnpm backlog:status
```

### 6.4 评审：独立 subagent 是默认，不是例外

- 192/193（gate/state seam）、写 `checks/gates/` 的 change 都**必须** `reviewer: subagent:<id>`
  或 user；本程序统一用独立 subagent，避免“自审”。
- subagent 的输入：卡、change 目录、`git diff <base>..HEAD`、契约引用、本篇 §5 的停点。
- subagent 必须实际做：重跑命名测试、重跑 `pnpm backlog:prove-red <card>`、回答
  [bug-fix](../../methods/bug-fix.md) Step 8 的七个问题（复现是否只靠卡、根因是否机制、
  反向补丁是否只含修复、测试是否断言契约、兄弟是否扫、有没有改 spec/gate 去接受行为、
  diff 是否夹带重构），cluster 再加五个问题。
- 评审结论 + `<id>` 写进 `review_note`；`review: agent` 不等于“agent 自审”。

### 6.5 生成物与登记（容易漏的四项）

1. `checks/test/suite-census.json`：新增/改名/计数变化后 `pnpm test:census`；
2. `docs/spec-trace.md`：ADDED requirement 加一行；MODIFIED 若 proof 变了改该行
   （`tests/contracts/spec-trace.spec.mjs` 要求“每 requirement 恰好一行”）；
3. `packages/bizsim-pack/src/client/client.js`：改客户端后 `pnpm build:client`；
4. `_dist/安装手册.md`：本程序不动生成器；若审阅发现 carrier 漂移，只记录不重生成
   （那是 release 动作，不在本程序）。

### 6.6 每个 change 的收口核对

- [ ] 先红是实际跑出来的失败文本，不是“预期会失败”；
- [ ] `## 红绿证据` 的 diff 只含修复，不含测试/无关文件；
- [ ] `- 永久回归` 的文件存在、标题在文件里逐字出现；
- [ ] `## 修复关联` 含一个真实系统路径（代码/测试/文档/gate）；
- [ ] 同一机制扫过兄弟，或写明不扫理由；
- [ ] 没有为了绿而放松 test/spec/gate；
- [ ] `pnpm verify:fast` 每个 commit；`pnpm verify` + `pnpm test` 在归档前；
- [ ] `pnpm openspec:check` 在归档前；
- [ ] carried 卡各有自己的 `prove-red` RED/GREEN 与 note；
- [ ] 归档后 `pnpm openspec:index` + `pnpm backlog:status` 一致。

## 7. 静默自主执行协议

**可以自行决定（不问）：**

- 卡片内实现形状、测试放在卡里点名的 lane、卡片证据/编组文本的修正；
- 在 change 内补一个 mechanical 的兄弟（同一机制、同一 owner），只要卡/证据跟着写；
- 发现“契约未定”或“需要产品/上游决策”时，把该卡转 `需要人` 或开 issue，然后继续下一波；
- 独立 subagent 评审的发起与记录。

**必须停/不自行决定：**

- BUG-185 的预期（no-case 空态 vs 回到 blank 案件）——只有用户能选；
- 编辑 `vendor/dsh`（只读）；
- 写 `~/.dsh` / 全局 profile / 3080；
- 放松任何 spec/gate/test 去接受行为；
- 发明新入口/新模式/新契约；
- push 远端、rebase/force、删除分支（本程序只做本地提交）；
- 把某个 change 拆成两个契约家族（先停，回 §3 重新编组）。

**遇到困难时的次序：** 先回卡片补证据 → 再回 `调查中` 换一个候选根因 → 仍不行就
`需要人`/issue 并把其余 change 做完；不空转、不猜、不“重试当修复”。

**上报格式（每波结束一段）：** 波次 / change / 卡 / 红绿坐标 / `prove-red` 结果 /
评审 id / 归档与否 / 全量门结果 / 下一波。

## 8. 预算与检查点

- **goal 轮次上限：60。** 5 个 change ×（红/修/证据/评审/归档）+ W0 + 收口；每个 change
  4–8 轮，留一倍余量给 `prove-red` 失败回修与评审意见。
- **每 1 个 change = 1 个检查点：** `pnpm verify:fast` 绿 + 该 change 的永久回归绿 +
  `prove-red` RED→GREEN，才进下一个。
- **每 2–3 个 change = 1 次全量：** `pnpm verify`（21 gates）+ `pnpm test`。
- **上下文预算：** 每轮只读当前卡 + 当前 change + 本篇对应小节；`pnpm backlog:status`
  看全局；不重读整个 `_backlog`。
- **失败预算：** 同一 change 的 `prove-red` 连续 2 次失败 → 回设计；连续 3 次 → 停该
  change，记录并转 issue/`需要人`，继续下一个。

## 9. 风险与停点

| 风险 | 触发 | 停点/动作 |
|---|---|---|
| C1 爆炸半径大（~15 模块） | 某个 gate 的合法夹具依赖 case 外读 | 显式声明该路径为非 case 读；不放松 containment |
| 静态 gate 误伤 | 合法非 case 读（package.json/HTTP body）被判红 | 豁免按“读的来源”而非文件名白名单 |
| `runs` 拒绝破坏 setup/create | 不存在的 `runs` 被当成拒绝 | 允许“缺失”，只拒绝“存在且非目录/symlink” |
| 194 的 GET 500 被客户端当网络错 | 客户端把 500 当 HTTP 错显示 | 既有 `settingsFailure` 已处理非 2xx；契约测试断言没有 POST |
| brief 非对象改归因影响 legacy | v8 夹具 | 只对当前 schema 生效；legacy 行为不改 |
| 197 的“禁用 Open”被审阅拒绝 | 产品希望可打开 | 只做“渲染错误”半，决策转 issue |
| 196 的树扫描扫到历史 | 归档/台账命中 | 按目录排除；不把清单加回来 |
| 生成物失配 | `client.js`/census 未重建 | 在 change 内重建并审 diff |
| 环境 | 全量 verify 需要 pack | 本机已 PASS；若未来失败，`DSH_BIN="$(type -P dsh)" pnpm verify`，并记录 |
| 185 又变成“顺手修” | 有人想在 197/194 里捎带 | 明确不做；卡保持 `需要人` |

## 10. 完成判据

程序完成 = 以下全部为真，缺一项就不算：

1. 7 张新卡全部 `已修` 并归档，5 个 change 全部归档，`pnpm openspec:index` 已跑；
2. 每个 change 的 carried 卡各有自己的 `prove-red` RED/GREEN 与 review note；
3. `pnpm verify`（21 gates）与 `pnpm test`（全 lane）全绿，无新增 warning；
4. 每个 change 至少一条 machine guard（静态 gate / 契约测试 / 派生断言），且**删掉了**
   对应的事实副本或调用者义务；
5. 本线程 README 记录结果与残差；BUG-185 仍是 `需要人`，附三选一对比表（或用户已拍板）；
6. 没有未记录的兄弟修复，没有改 spec/gate 去接受行为，没有 vendor/全局/3080 改动。

**不声称：** L4、release、clean-machine、第三次 e2e、模型行为。页面级观察一律标
controlled observation。

## 11. 参考

- 卡：`_backlog/bugs/BUG-192…198`、`BUG-185`；上一轮计划：[remediation-plan](2026-11-22-remediation-plan.md)。
- 方法：[bug-fix](../../methods/bug-fix.md)、[issues-to-openspec](../../methods/issues-to-openspec.md)。
- 合同：`openspec/specs/run-gates/spec.md`（G17–G20）、`openspec/specs/cockpit/spec.md`、
  `openspec/specs/deployment/spec.md`。
- 证据分级：[evaluation](../../../docs/evaluation.md)；lane：[testing](../../../docs/testing.md)。
- 工具：`tools/backlog/prove-red.mjs`、`tools/openspec/new-change.mjs`、
  `tools/openspec/archive-change.mjs`、`checks/gates/document-only.mjs`。
- 本地复验残留：`/tmp/bsim-bugprobe/`（不属于证据，可删）。
