---
status: 调查中
opened: 2026-12-01
severity: P1
fix: none
---

# BUG-332: gui.sh 记的 workspace 在已有历史的 home 上被宿主静默忽略，案件页永远看不到

## 症状

`bash tools/dev/gui.sh --json` 与 `runtime/gui.state` 都报同一个 workspace 事实：

```json
{"status":"reused","port":3132,"pid":63721,
 "workspace":"<repo>/runtime/default-bsim-workspace", ...}
```

`gui.state` 同值 `GUI_WORKSPACE=<repo>/runtime/default-bsim-workspace`。

但宿主的注册工作区集里没有这条路径（2026-12-01T07:2xZ，`runtime/harness-home/storages/workspace.json`）：

```text
tables.workspaces = [
  <Documents>/deepseek-harness/default-workspace,
  <Documents>/deepseek-harness/default-bsim-workspace
]
```

于是按 `--json` 报的路径建案，案件页永远看不到它：

```text
bsim init --workspace runtime/default-bsim-workspace --slug bh-a-case ...
# rc=0；case-bh-a-case 落盘在 <repo>/runtime/default-bsim-workspace/runs/
```

页面「案件」刷新后仍只有 1 个案件：`case-overseas-expansion`（来自
`.../Documents/deepseek-harness/default-workspace`），新案不在列表里；页脚只写
`另有工作区不是案件: 1`。

另有独立的可观测混淆点：两条路径的 basename 都是 `default-bsim-workspace`，而页面的
workspace chip 只显示 basename，操作者无法分辨自己看的是哪一条。仓内那条正是
`gui.sh --json` 报的那条。

被违反的契约：`tools/dev/gui.sh` 头部注释与 `--help`——`--workspace <dir>` 是
"BizSim workspace（默认 runtime/default-bsim-workspace）"，且 `start:` 行写明
"`BSIM_WORKSPACE` is set"，即该值被当作启动通道交付给宿主。没有任何一处说明
"home 非空时该值不生效"。

## 根因

机制（owner：`packages/bizsim-pack/src/host/default-workspace.mjs` 的
`bootstrapDefaultWorkspace`）：

1. 引导函数先判 `hasExistingHostHistory(ctx, registry)`；为真时**在读取
   `configuredStartupWorkspace(env, home)` 之前**直接 `return { reason: 'not-empty' }`。
2. `BSIM_WORKSPACE` 唯一的消费点就在 `configuredStartupWorkspace` 里，所以它只在
   **空 home 的首次引导**上生效；任何已有 workspace/session 历史的 home（本仓
   `runtime/harness-home` 自 2026-11-26 起就有）都会把 gui.sh 传入的 workspace
   静默丢弃，且日志里只有一条 `bootstrap skipped` 级别的 note，不会出现在
   `--json`/`gui.state` 里。
3. 案件页只渲染**宿主已注册**的工作区：`packages/bizsim-pack/src/client/cases.mjs` 的
   `joinCases` 用 `posted[path]`（注册集）过滤，未注册的 workspace 不可能进列表，
   最多被计成 `cases.notRun`（"另有工作区不是案件"）。所以"建案成功"与"页面可见"
   是两个不相交的事实。
4. `tools/dev/gui.sh` 只记录并回报**请求值**，没有任何"宿主实际注册集"的核对或旁注
   ——这与 BUG-331 的形状同构（报请求值当能力事实），但机制不同：那条是权限断面，
   这条是 workspace 注册。

证伪观察：在一个**已有历史**的 dev home 上、以
`--workspace <repo>/runtime/default-bsim-workspace` 启动后，若宿主注册集里出现该路径
（或案件页显示该路径下的案件），本条根因不成立。

边界（必须不受影响）：空 home 的首次引导、`BSIM_AUTO_DEFAULT_WORKSPACE=off`、
`bsim setup` 记录过 workspace 的 home、`--check`、reuse 已记录健康宿主的分支。

## 复现

真实入口，三步：

```sh
cd <repo>

# 1) 启动器报一个 workspace
bash tools/dev/gui.sh --json            # → "workspace":"<repo>/runtime/default-bsim-workspace"

# 2) 在该路径下建案（rc=0，文件确实落盘）
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace runtime/default-bsim-workspace --slug bh-a-case \
  --bp tests/fixtures/bp/sample.md --type quick_review

# 3) 对比宿主注册集与页面
node -e 'const d=require("./runtime/harness-home/storages/workspace.json");
console.log(Object.values(d.tables.workspaces).map(w=>w.path))'
# → 只有 <Documents>/deepseek-harness/{default-workspace,default-bsim-workspace}
# 页面「案件」→ 刷新 → 只有 case-overseas-expansion，case-bh-a-case 不出现
```

对照（排除"案件页坏了"）：注册集里的
`<Documents>/deepseek-harness/default-workspace` 下的 `case-overseas-expansion`
是能正常显示的，说明渲染链路本身没问题，差异只在"是否注册"。

## 本该红的检查

现有检查面里没有任何一条把 **`--json`/`gui.state` 声明的 workspace** 与
**宿主注册集**对起来：

- `tests/checks/dev/*` 只覆盖权限 mode 的解析、`--check` 文本与 fresh-start；
- `probes/e2e/journey.mjs` / `page-replay.mjs` 都用 `--workspace` 自己走 CLI 读盘，
  绕过了案件页的注册集过滤，所以探针和产品可以同时"绿"。

缺失面：**可见性**（声明 → 事实的对齐），不是逻辑、类型或执行面。

## 修复编组

- 编组: solo
- 不并组: BUG-331（权限断面 vs workspace 注册集，两条不同契约；同样的"报请求值"形状，不共用一个 fix change）

## 修好判据

- 永久回归: `tests/lib/host/host-default-workspace.spec.mjs` :: `bootstrap registers an explicit BSIM_WORKSPACE on a populated home without re-defaulting`
  （已落：有历史的 home 上，显式 `BSIM_WORKSPACE` 必须被注册且不得改写用户默认 workspace；
  重复启动只允许 `already-registered`，不得重复登记。）
- 必须保持绿色: 空 home 首次引导、`BSIM_AUTO_DEFAULT_WORKSPACE=off`、
  `bsim setup` 记录的 workspace、`--check` 无副作用、reuse 分支、
  `tests/checks/dev/fresh-start.test.mjs`。

## 红绿证据

<!-- 已落修时补：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

<!-- 已落修时补：至少一个系统路径 + fix change。 -->
