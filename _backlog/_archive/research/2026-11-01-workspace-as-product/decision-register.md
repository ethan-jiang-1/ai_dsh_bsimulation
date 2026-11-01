---
topic: Human decision register for the workspace move
intent: Put every product choice that changes observable behavior in one place, with options, a recommendation, and the consequence of each choice, so the three issue cards can graduate on one reply.
---

# 待拍板项

- date: 2026-11-01
- 非权威：本页只准备选项；决定落 `docs/decisions.md`（D89+）或 change 的 `design.md`
- 每项格式：**问题 / 选项 / 推荐 / 影响 / 谁定**

## 0. 最小拍板包

只回答这四项，三张卡就能从 `需要人` 走到 `已完备`：

1. **DR-1** run bundle 放哪；
2. **DR-2** 术语怎么让位；
3. **DR-3** `BSIM_CASES` 什么时候退；
4. **DR-8** 发版节奏。

其余（DR-4..DR-7、DR-9、DR-10）可以按推荐值先落，实现里再调；只有 DR-5 建议在探针（U-1）之后确认。

## 1. 登记表

| ID | 问题 | 推荐 | 阻塞的卡 | 状态 |
|---|---|---|---|---|
| DR-1 | run bundle 在 workspace 里的位置 | A：`<ws>/runs/case-<slug>/` | placement | open |
| DR-2 | 术语让位方式 | A：workspace=用户项目，`runs/` 改称「推演集」 | placement | open |
| DR-3 | 旧根命令的兼容（`BSIM_CASES` / `--data`） | B：`BSIM_CASES` 只读兼容到 0.3.0；`--data` 在 0.2.0 直接移除并给可执行错误 | placement | open |
| DR-4 | 启动入口 | A：新增 `bsim start [--workspace]` | launch | open |
| DR-5 | 会话绑定主路径 | A：`agent/created` + `workingDirectory.set` | session | open（等 U-1） |
| DR-6 | 包内 `workspace/` 改名 | A：改 `scaffold/` | placement | open |
| DR-7 | setup 记录的 workspace 字段 | A：schema 2 上新增可选 `workspace {path}` | placement | open |
| DR-8 | 发版节奏 | B：W1+W2 落完发 0.2.0，其余 0.2.x | 全部 | open |
| DR-9 | `adopt` 默认动作 | A：默认 copy，`--move` 显式 | placement | open |
| DR-10 | workspace 不存在时是否代建 | A：不代建（`--create` 才建） | placement | open |

## 2. 逐项

### DR-1 · run bundle 放哪

| 选项 | 形态 | 代价 |
|---|---|---|
| **A（推荐）** | `<workspace>/runs/case-<slug>/` | 用户项目里多一个 `runs/` 目录 |
| B | `<workspace>/case-<slug>/` | 结构上最贴近「产物在项目里」，但会在项目根散文件，且 `INDEX.md` 无处安放 |
| C | `<workspace>/.bizsim/runs/case-<slug>/` | 隐藏目录；用户看不见 FINAL，`present` 的可见性打折 |

推荐 A 的理由：复用现有 `runs/<slug>` 路径与全部 gate；产品在用户项目根**只创建一个目录**，归属规则最干净；`INDEX.md`、`.archive/` 都有自然位置；未来要做「一个 workspace 多个 run」不需要再搬。

影响：`runs/` 与用户自己的同名目录可能撞名；由标记文件 + 「目录里必须有带 `state.json` 的 run」区分，`bsim list` 跳过非 run 目录（现有规则）。

### DR-2 · 术语让位

现在 `docs/CONTEXT.md` 写「`runs/` 是 workspace」，`CONTEXT-MAP.md` 与 `10-architecture.md` 同义。

| 选项 | 含义 |
|---|---|
| **A（推荐）** | workspace = 用户项目；`runs/` 改称 **推演集（run set）**；run bundle / case 不变 |
| B | 保留旧义，用户项目改叫「项目根」 |
| C | 不再给 `runs/` 起产品词，文档里只写路径 |

推荐 A：和 DSH 的 Workspace 术语一致，和你这次的说法一致；代价是三处定义 + 两条 spec requirement 要改名。B 会长期和 DSH 文档打架；C 会让「一个 workspace 里有几个 case」这句话没有名词可用。

### DR-3 · 旧根的兼容（`BSIM_CASES` / `--data`）

| 选项 | `BSIM_CASES` | `--data` |
|---|---|---|
| A | 0.2.0 直接移除 | 直接移除 |
| **B（推荐）** | 0.2.x 保留为「run set 覆盖」，打印一次弃用提示；0.3.0 移除 | 0.2.0 直接移除，错误里给出 `--workspace <项目目录>` |
| C | 永久保留为别名 | 映射成 `--workspace dirname(--data)` |

推荐 B。`BSIM_CASES` 是只读的"根在哪"，语义还能平移；`--data` 是"把 case 放这里"，与 `--workspace`（"项目在这，runs 在项目里"）语义不同，强行映射会造出一个 `dirname` 谎言。所以一个兼容、一个立刻报错——报错信息必须能直接照抄成正确命令。

### DR-4 · 启动入口

| 选项 | 形态 |
|---|---|
| **A（推荐）** | 新增 `bsim start [--workspace <dir>] [--port] [--profile]`：解析 workspace → 设 `BSIM_WORKSPACE` → exec 原生 `dsh --profile bizsim` |
| B | 不加命令；文档教用户 `export BSIM_WORKSPACE=... && dsh --profile bizsim` |
| C | 新增，但只作为 shell wrapper 脚本，不进 CLI |

推荐 A：让「启动时知道 workspace」变成一条可测的命令；实现仍只是 exec 原生 CLI，不引入第二 runtime。B 把产品契约漏给用户的 shell 史；C 在 Windows 上要再写一份。

### DR-5 · 会话绑定主路径

| 选项 | 机制 | 风险 |
|---|---|---|
| **A（推荐）** | `agent/created` 里 `workingDirectory.set(agent, runDir)`；意图表按 session id，失败重试一次 | 只剩时序与失败态要实测（U-1/U-2） |
| B | 会话 cwd = run bundle（今天的做法） | 用户项目其它位置不可写，产品能力只覆盖 run |
| C | 首轮注入 sourced 指针（不用 working directory） | 多一条产品自造的消息；相对路径仍在 workspace 根 |

推荐 A。**代码路径已读实**（机制 M15–M17：投影初值 = header.cwd；`set` 提交事件并入队通知；pre-step 用当前目录展开指令链），所以这不是「能不能做」而是「这版宿主上时序是否如预期」。U-1/U-2 仍要跑，但只用于把「C」升级成「T」，不再是决策前置条件。若运行证据与预期不符，退 C（不是 B，因为 B 放弃写根）。

### DR-6 · 包内 `workspace/` 改名

| 选项 | 影响 |
|---|---|
| **A（推荐）** | 改 `scaffold/`：`files`、`ASSETS_SURFACE`、`checks/gates/workspace.mjs`、测试、文档同步 |
| B | 保留名字，只在文档解释 |

推荐 A：`packages/bizsim-pack/workspace/` 与用户 workspace 同名，是本轮最容易制造误解的地方；`assetsDigest` 本来就会因为模板改动而变化，改名不再增加额外代价。

### DR-7 · setup 记录的 workspace 字段

```json
{ "schema": 2, "profiles": { "bizsim": {
  "home": "...", "profile": "bizsim", "workspace": { "path": "..." },
  "casesRoot": "…（legacy，只读，可缺省）", "port": 3132, "pack": {…}, …
} } }
```

推荐：**不升 schema**。schema 2 的按 profile registry 形状不变，每条记录新增一个可选 `workspace`；`casesRoot` 从必需改为可选（旧记录照读）。**写者只有 `bsim`**：`bsim setup --workspace` / `bsim workspace use` 写它；页面里选目录只写 DSH workspace registry 与浏览器记忆。理由：升 schema 只会制造一次不必要的格式迁移和一处新增校验；需求本身（「按 profile 存一条记录」）没有变，正好把 `deployment` 的 registry requirement 留成不改。

### DR-8 · 发版节奏

| 选项 | 节奏 |
|---|---|
| A | 六个 change 全落完再发 0.2.0 |
| **B（推荐）** | W1+W2（数据模型 + CLI）落完发 **0.2.0**；W3..W6 走 0.2.x |
| C | 每个 change 一个 patch 版本 |

推荐 B：0.2.0 的破坏性只来自「数据位置」，这部分 W1+W2 就完整了；后续是启动/UI/生命周期，按 0.2.x 前进不破坏已迁移用户。C 会让手册每两周重生成一次，没有收益。

**2026-11-01 修正（执行中）**：`_dist/安装手册.md` 是生成物且仍描述旧模型，提前 bump 0.2.0 会让仓库里躺着一份说谎的手册。改为**在 P5（`workspace-launch`）一次性 bump 0.2.0 并重生成手册**；W1–W4 期间版本保持 0.1.6、不 tag。理由：版本号承诺的是「用户拿到的那份说明与行为一致」，不是「代码里改了几次数据路径」。

### DR-9 · `adopt` 默认动作

| 选项 | 行为 |
|---|---|
| **A（推荐）** | 默认 `--copy`，`--move` 才搬；写入 `migrated_from` |
| B | 默认 move |
| C | 只 copy，不提供 move |

推荐 A：FAQ 15 的纪律是产品不擅自处置用户数据；copy 可逆，move 需要显式。代价是旧目录会留一份重复，由手册提示用户自行删除。

### DR-10 · workspace 缺失

| 选项 | 行为 |
|---|---|
| **A（推荐）** | 不代建；`--create` 才建；Web 里重新选择 |
| B | 自动 `mkdir -p` |

推荐 A：FAQ 16 明确「路径缺失要重新选择，不要在旧路径造空目录」；自动建目录会让「选错盘符」变成一份空项目。

## 3. 决定之后

- 每项决定 → 一条 `docs/decisions.md` 行（D89+），或写进对应 change 的 `design.md`（不影响契约的技术选择）。
- `workspace-placement` 是 protected：需要 **D89** 一行 `approver: human: <name>` 才能开 change。
- 三张卡的 `## Change map` 已按推荐值写好；任一项改选，改 map 即可，不需要重写研究。
