---
topic: Landing plan for the workspace product model
intent: Order the six changes across three issue cards into an executable sequence with entry conditions, verification commands, evidence, release points, and stop rules, so the researched intent can be applied without re-deciding design in flight.
---

# 落地计划

- date: 2026-11-01
- 输入：[workspace-model](workspace-model.md)（模型与契约切分）、[binding-seam](binding-seam.md)（绑定缝）、[cli-contract](cli-contract.md)（命令面）、[decision-register](decision-register.md)（拍板项）
- 性质：**执行顺序**，不是新契约。契约仍由 `openspec/changes/*` 拥有；本页只回答"先做什么、什么时候算完、失败退到哪"。

## 0. 一张图

```text
P0 探针（不改产品）           证 U-1/U-2/U-3/U-5
      │  通过 → 绑定缝成立
      │  失败 → 止损选项 B（workspace 根即 run）
      ▼
P1 数据面   change 1 workspace-placement   ┐
            change 2 workspace-creation    ┘→ 0.2.0（破坏性：数据落点）
      ▼
P2 生命周期 change 3 workspace-lifecycle    → 0.2.x
      ▼
P3 运行时   change 4 workspace-session      → 0.2.x
      ▼
P4 界面     change 5 workspace-entry        → 0.2.x
      ▼
P5 发行面   change 6 workspace-launch       → 0.2.x 终版（`bsim start` + README + `_dist` 手册）
```

## 1. 阶段表

| 阶段 | 入口条件 | 产出 | 验收（全部要真跑） | 回退点 |
|---|---|---|---|---|
| **P0 探针** | 无（不依赖拍板） | **已完成 2026-11-01**：[证据](2026-11-01-p0-probe-evidence.md)；binder 原型在 `runtime/p0/`（不进 pack） | 3 条 PASS、1 条 PARTIAL（沙箱后端缺失）、1 条 PASS；止损未触发 | 见 §6 |
| **P1 数据面** | D89 批准；DR-1/2/3/6/7/9/10 拍板 | change 1、2 落地并归档 | `pnpm verify`、`pnpm test`、`pnpm openspec:check`；placement 卡的验收 1–13 | 两个 change 独立可回退；未归档前不删旧路径 |
| **P2 生命周期** | P1 归档 | change 3 落地并归档；数据卡主体 | 同上；archive/adopt/index 的测试组 | 归档命令只动 `.archive`，可反手 restore |
| **P3 运行时** | P0 证据 + DR-5 | change 4 落地并归档；`workspace-session` 页面行为 | 同上 + 探针复跑（现在走真实路线，不再是 overlay） | 删掉 enter route 与绑定行，会话回落 legacy 分支 |
| **P4 界面** | P3 归档 | **已完成**：change 5 归档（onboarding 走 DSH picker、新建带 workspace、投影/终稿按 session 解析） | 同上；页面探针未跑（无 built client），真实路由探针未跑 | 关掉 onboarding，回到「列 registry」旧首页 |
| **P5 发行面** | P4 归档 + DR-4 | change 6 落地并归档；README 与 `_dist/安装手册.md` 一次写准 | 同上 + 干净临时 home 上逐字跑 Quick start + `pnpm export-dist` 后手册校验 | 手册是生成物，回滚 = 回滚模板并重生成 |

## 2. P0 探针：先证什么、怎么证

**目标**：把 [binding-seam](binding-seam.md) §6 的 5 条断言变成运行证据。

| # | 断言 | 判定 |
|---|---|---|
| 1 | 会话创建后 `workingDirectory.set` 生效 | session log 出现 `working-directory/change`，`cwd` = run 绝对路径 |
| 2 | 首个请求的指令链落在 run 上 | baseline 消息含 run 的 `AGENTS.md` 与 `CURRENT.md` |
| 3 | 写根是整个 workspace | `<ws>/runs/case-x/tmp.txt` 与 `<ws>/note.md` 可写，`<ws>/../outside.txt` 被拒 |
| 4 | 用户自带 `AGENTS.md` 不会被吞 | 两份都出现在 baseline，run 手册在最具体层级 |
| 5 | 失败态不伤会话 | 把 run 目录搬走后再开，会话仍可用，错误可见 |

**做法**：临时 home + 临时 workspace；用今天的 `bsim init <runDir>` 造 run（位置参数形式今天还在）；用一个**临时 overlay 行**挂一个 30 行的绑定插件（`agent/created` → `set`），profile 用 `link:` 指向它。overlay 不进 pack、不进 git 的 `packages/`。

**成本上限**：两个半天。若两天内证不出 1–3 条，直接进 §6 止损，不再加码。

## 3. 每个 change 的完成定义（DoD）

统一四条，缺一条不算完：

1. **契约**：`openspec/changes/<id>/` 四件套齐全，`pnpm openspec:check` 绿；requirement 归属与 [workspace-model](workspace-model.md) §7 的矩阵一致（不改 header 名、不改别家的 requirement）。
2. **行为**：卡上的验收逐条可复现；拒绝路径与失败态有测试，不只测 happy path。
3. **证据**：Delivery Record 只写实际跑过的；未跑项显式列在「未执行的检查」。
4. **文档**：本 change 触碰的文档在同一 commit 更新；`docs/spec-trace.md` 每条改动的 requirement 恰好一行。

## 4. 发布点与时序

| 时点 | 版本 | 为什么在这里 |
|---|---|---|
| P5 归档时 | **0.2.0** | 2026-11-01 修正：手册是生成物且必须与行为同时换代，提前 bump 会让 tracked 手册说谎；W1–W4 保持 0.1.6、不 tag |
| P2–P4 | 0.2.x | 增量：归档位置、绑定、界面；每个 change 可独立回退 |
| P5 归档后 | 0.2.y 终版 | `bsim start`、doctor 数据卡、README、`_dist` 手册一次写准 |

三条纪律：

- **手册只在 P5 写一次终稿**。中间阶段手册仍描述旧模型会误导用户；但 P1 的升级段（`adopt`）必须在 0.2.0 就写，否则破坏性变更没有说明——所以 P1 允许**局部重写**手册的升级与排障两节，P5 再整体重排。
- **一个 change 一个 commit（开、落、归档共三次）**，不把两个 change 折进一个 commit。
- **README 的产品叙事在 P5 改**；P1–P4 只改 README 里会被行为直接打脸的行（如 Quick start 的 `--data`）。

## 5. 决策门（卡在这里，不硬闯）

| 门 | 何时 | 谁 | 不通过的后果 |
|---|---|---|---|
| D89 | P1 开工前 | 人 | `workspace-placement` 打不开（protected） |
| DR-1 / DR-2 | P1 开工前 | 人 | 目录形态与术语会贯穿 6 个 change，改一次等于返工一次 |
| DR-3 / DR-9 / DR-10 | P1 开工前 | 人 | 兼容策略与迁移默认值；可用推荐值先落，在 proposal 里记明 |
| DR-6 / DR-7 | P1 开工前 | 人 | 包内改名与记录字段；都可在 change 内定，不影响契约 |
| P0 证据 + DR-5 | P3 开工前 | 证据 + 人 | 绑定方式若被否，P3/P4 全部重估 |
| DR-4 | P5 开工前 | 人 | 没有 `bsim start` 就退回「环境变量 + 文档」，验收弱一档 |
| DR-8 | P1 归档前 | 人 | 决定 0.2.0 切在哪一步 |
| journey L4 | P5 之后 | 人（管理者 + 两位业务同事） | 基线换代后仍没跑真人，整件事就只是技术上落地 |

## 6. 止损选项（P0 失败时）

绑定缝有三种结局，按代价排序：

- **A（当前设计）**：`header.cwd` = workspace，工作目录 = run。全部能力覆盖整个项目。
- **B（止损）**：**一个 workspace 就是一个 run**——`<workspace>` 本身即 run bundle，`runs/` 消失；`header.cwd` = run = workspace，三条约束自动同时满足。代价：用户必须为每次评审开一个目录，项目里的其它文件仍在（只读可读、可写），但"一个项目多份评审"不支持。
- **C（最小）**：绑定失败就留在 workspace，用显式 run 参数投影；模型靠首步 sourced 指针找到 run。代价：多一条产品自造消息，`./bin/bsim` 相对路径要改成绝对。

P0 只要证明 1–3 条成立就走 A；只有 A 完全站不住才退 B（B 要重开 DR-1，等于重规划）。**C 不是独立方案，是 A 的降级行为**，不触发重规划。

## 7. 三个主线与卡的关系

| 卡 | 覆盖阶段 | change | 依赖 |
|---|---|---|---|
| [workspace-placement](../../_archive/issues/2026-11-01-workspace-placement.md) | P1 + P2 | 1、2、3 | D89 + DR-1/2/3/6/7/9/10 |
| [workspace-session](../../_archive/issues/2026-11-01-workspace-session.md) | P3 + P4 | 4、5 | P1/P2 归档 + P0 证据 + DR-5 |
| [workspace-launch](../../_archive/issues/2026-11-01-workspace-launch.md) | P5 | 6 | P4 归档 + DR-4 + DR-8 |
| [2026-10-29-bizsim-product-journey](../../issues/2026-10-29-bizsim-product-journey.md) | P5 的验收方 | —（不拥有 change） | 产品定义与 H0/H1/H2 语义；L4 真人走查基线由 P4/P5 改写，P5 之后才跑 |

## 8. 什么时候算"整个事情落地"

- 三张卡都 `已结`，六个 change 都归档；
- `README` 的 Quick start 在干净 home 上逐字可跑，`_dist/安装手册.md` 由生成器产出且校验通过；
- **`2026-10-29-bizsim-product-journey` 的 L4 真人走查（新基线）**：选项目目录 → 建 run → 走完 H0/H1/H2 → FINAL → present → publish；证据分开标注 operator 与 human。这张卡是整件事的验收方：它不关闭，整件事就只是技术上落地；
- 旧 case root 的用户有一条走得通的 `adopt` 路径，且手册里能查到。

## 9. 测试计划

按「谁证明什么」分层；每层只证它自己能证的东西，不越级宣称。

### 9.1 七层与边界

| 层 | 命令 | 证明什么 | 节奏 | 不能证什么 |
|---|---|---|---|---|
| L0 结构门 | `pnpm verify`（13 gates） | 仓库结构、契约形状、链接、发布面一致 | 每次提交 | 行为 |
| L1 无钥匙行为 | `pnpm test`（106 文件） | CLI / lib / host / client 的契约行为 | 每次提交 | 真实模型、真实页面 |
| L2 本程序新增 | 见 §9.2 | 解析、创建、绑定、归档、启动 | 每个 change | 组合时序 |
| L3 宿主机制 | `node_modules/.bin/vitest run <pkg>/tests/...`（只读 vendor） | `set` / 指令链语义在这一版宿主成立 | DSH pin 变动时 | 我们的组合 |
| L4 组合探针 | `node probes/e2e/workspace-session.mjs` | 真实 profile + 真实模型下令牌链、写边界 | P0、P3 复跑 | 人类体验 |
| L5 页面 | `pnpm test:page:dsh` + 真 Chrome | onboarding、取消、首页分组 | P4、P5 | 模型判断 |
| L6 发布 | `pnpm release:preflight`、`pnpm export-dist`、干净临时 home | 安装、手册、版本一致 | P1、P5 | 用户体验 |
| L7 真人 | journey L4 脚本 | 整件事 | P5 之后 | 自动化的替代 |

### 9.2 每个 change 要加的测试

| change | 新测试文件 | 关键断言 |
|---|---|---|
| 1 placement | `tests/cli/workspace-resolve.test.mjs` | 9 行命中表逐行；嵌套取最近；symlink 归一；多 profile 报错；无匹配报错含三条命令；`BSIM_CASES` 兼容读 |
| 2 creation | `tests/cli/setup-workspace.test.mjs`、`tests/installation/workspace-boundaries.test.mjs` | `--workspace` 记录；`--create`；`--data` 报错文案；受保护根逐个拒绝；`runs/.gitignore` 在 `git init` 项目里生效；`init` 产物清单；slug 冲突拒绝；记录新旧并存可读 |
| 3 lifecycle | `tests/cli/adopt.test.mjs`、扩展 `tests/cli/archive.test.mjs` | copy 默认、源哈希不变；move 校验后才删；同名拒绝；`migrated_from` 审计；archive 落 `<ws>/runs/.archive`；index 所有权保护不覆盖手工文件 |
| 4 session | `tests/lib/host/host-bind.test.mjs`、`tests/lib/host/host-workspace.test.mjs` | `agents.get` 命中/落空；enter 校验包含关系；`set` 失败不伤会话；legacy cwd=run 仍工作；projection 用绑定 run，缺省单 run |
| 5 entry | `tests/lib/cockpit/workspace-home.test.mjs`、`tests/contracts/cockpit-first-screen.test.mjs` | 无 workspace → onboarding；取消不写；幂等 create；多 run 选择；**D88 三行陈述仍在** |
| 6 launch | `tests/cli/start.test.mjs`、扩展 `tests/cli/setup-data.test.mjs` | 解析优先级；假 dsh 断言 env/argv/退出码/信号；doctor 每种失败一行；`--data` 行；手册章节齐全 |

补充约定：

- 所有新测试进 `pnpm test` 的通配范围，不建第二套 runner；
- 每条新增/修改的 requirement 在 `docs/spec-trace.md` 恰好一行，由 `tests/contracts/spec-trace.test.mjs` 校验；
- 手册与 README 的断言放 `tests/contracts/doc-contract.test.mjs`（章节存在、命令与 CLI 一致）。

### 9.3 必失败矩阵（反例优先）

每个 change 至少覆盖这些"应当拒绝"的输入，且错误信息可照抄成正确命令：

| 场景 | 期望 |
|---|---|
| `--workspace` 指向不存在 / 文件 / 受保护根 | 非零退出，点名路径与原因，不创建任何东西 |
| `--data`（旧旗标） | 非零退出，给出 `--workspace <项目目录>` 示例 |
| `init` 目标已存在 | 拒绝，不覆盖 |
| `adopt` 源不是 run / 目标已存在 / 源在受保护根 | 拒绝，两侧都不动 |
| enter 一个 run 不在该 workspace 内 | 拒绝，不 `set` |
| enter 一个不存在的 session | 4xx，不建会话 |
| onboarding 取消 | 零写入（前后目录快照一致） |
| workspace 目录被删 | doctor FAIL + 可执行修复；list 不静默换根 |
| 归档同名文件不是生成物 | 拒绝覆盖 |

### 9.4 环境与数据纪律

- 测试只用 `fs.mkdtempSync(os.tmpdir())`；**不碰 `~/.dsh`，不碰 `runtime/harness-home`**（除 P0/P3 探针显式用独立临时 home）。
- 无钥匙测试不联网；L4 探针是唯一允许调模型的路径，且证据放 `_backlog/research/...`（不把 session log 复制入库）。
- 探针与临时 overlay 住 `runtime/`（gitignored）；不进 `packages/`。
- tracked 文本不写绝对路径、session id（`hygiene` gate 兜底）；证据里的机器路径用 `.` / `$DSH_HOME` / `~`。

### 9.5 每阶段的"绿"

| 阶段 | 归档前必须全绿 |
|---|---|
| P0 | 探针 5 条断言有实际输出；证据材料落库；失败则触发 §6 止损并记结论 |
| P1 | `pnpm verify` + `pnpm test` + `pnpm openspec:check`；本 change 的 L2 组；干净临时 home 上 `setup --workspace` → `init` → `list` → `doctor` |
| P2 | 同上 + adopt 的哈希比对 + archive/restore/purge 往返 |
| P3 | 同上 + L4 探针复跑（真实路线，不再是临时 overlay）+ 探针证据更新 |
| P4 | 同上 + `pnpm test:page:dsh` + 真 Chrome 的取消分支截图/日志 |
| P5 | 同上 + `pnpm export-dist` 后 `release` 门 + README Quick start 逐字实跑记录 + `release:preflight` |

### 9.5.1 已知 flake（观察记录）

- `tests/lib/cockpit/new-case.test.mjs :: two concurrent same-slug creates produce exactly one committed case`：单跑 5/5 通过；**全量套件高负载时约 1/3 概率失败**（第 10/15/20 轮各见一次）。与 workspace 改动无因果关系（第 10 轮即出现，早于 create 路由改动）。
- 处理：不猜改产品代码；用「全量多次跑」观察。**2026-11-01 收尾观察**：连续两次全量（791 pass）均 0 失败；此前出现次数为 4 次 / 约 12 次全量，未定位到固定触发条件，仍未改产品代码。

### 9.6 证据纪律

- 每个 change 的 `Delivery Record` 只写**实际跑过**的命令与结果；没跑的在「未执行的检查」里点名。
- 功能"能跑"与"用户体验被验证"分开：L4 之前，任何文档不得写「体验已验证」。
- 静态检查永远不替代行为断言；宿主机测试（L3）不替代组合探针（L4）。
