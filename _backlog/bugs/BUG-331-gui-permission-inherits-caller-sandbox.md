---
status: 修就绪
opened: 2026-12-01
severity: P1
fix: gui-permission-effective
---

# BUG-331: gui.sh 报告 danger-full-access，宿主实际只是调用方沙箱的写域

## 症状

### 现场

2026-12-01 01:06 CST，一个 agent 会话里的 bash 执行

```sh
bash tools/dev/gui.sh --restart --json --verify
```

（cwd = 本仓根；该 agent 会话的 DSH 文件策略是 `workspace-write`，workspace = 本仓根。）输出：

```json
{"status":"started","port":3132,"pid":63721,"mode":"built",
 "workspace":"<repo>/runtime/default-bsim-workspace",
 "permission":"danger-full-access"}
```

`runtime/gui.state` 同步记下 `GUI_PERMISSION=danger-full-access`。

随后**在这个宿主上**开的 BizSim 会话（`session-196d17c9-…`，cwd =
`~/Documents/deepseek-harness/default-bsim-workspace`）里，写自己的 workspace 直接失败：

```text
touch: runs/.wtest: Operation not permitted
bsim: EPERM: operation not permitted, open '…/default-bsim-workspace/runs/.gitignore'
write tool: EPERM: operation not permitted, mkdir '…/runs/..probe2.63721.….tmpdir'
```

同一会话逐目录实测写域（2026-11-30T17:11Z，`touch` 探针）：

| 路径 | 可写 |
|---|---|
| `/Users/bowhead` | no |
| `~/Documents`、`~/Documents/deepseek-harness`、其中的 workspace | no |
| `~/ai_tool_bsimulation`、`~/bo_business_haitai` | no |
| `/Users/Shared`、`~/Library/Application Support` | no |
| `runtime/harness-home`、`runtime/`（本仓） | **WRITABLE** |
| `/tmp` | **WRITABLE** |

写域的形状（本仓 + /tmp 可写、其余全 no）正是**启动 gui.sh 那个 shell 的
workspace-write 断面**，不是 `danger-full-access` 的断面，也不是 macOS TCC 的断面
（TCC 不会放过 `/Users/Shared` 却拦住 `~/ai_tool_bsimulation`）。同一进程里
`sandbox-exec -p '(version 1)(allow default)' /bin/echo ok` 返回 `71`、
`sandbox_apply: Operation not permitted`——宿主继承了一个 seatbelt，子沙箱无法嵌套。

### 契约 vs 实际

`docs/engineering/dev-environment.md#permission-mode-of-the-dev-host`：

> The dev host's DSH file policy is a **launch decision**, not a per-command one,
> and the wrapper now names it on every start (`permission <mode>` in the status
> line and `"permission"` in `--json`).
>
> | `danger-full-access` | danger-full-access | never | DSH adds no restriction and asks nothing |

`openspec/specs/platform/host-boundary/spec.md` 还要求宿主把默认 workspace 引导到
`<Documents>/deepseek-harness/<leaf>`。

实际：wrapper 记的、报的、`gui.state` 里留的都是 `danger-full-access`，而这个宿主连
spec 指定的默认 workspace 都写不了。两条事实同时为真，读 `gui.state` 的 agent、
operator 和 `probe` 都会把前者当成能力事实。

### 影响

这次是真实损失：Lead 在该工作区 `bsim init` 三次 EPERM，只能把 case 建到仓内
`runtime/bsim-staging/`；但 `bsim session` 要求 session.cwd == case 的 workspace，
两次都拒绝（`refusing to link two projects to one session`），`check --gate trace`
永远 `session_id not linked`，`publish` 不可达——整个 run 卡在 `framed`，goal 记 blocked。

## 根因

机制（owner：`tools/dev/gui.sh` 的 `start_server`，`spawn(..., { detached: true, env: {...process.env} })`）：

1. `gui.sh` 用 `node -e spawn(...)` 起宿主；`detached: true` 只换进程组/会话
   （setsid），**不重置继承的 seatbelt**——macOS 的 sandbox profile 跨 fork/exec 继承。
2. 启动前脚本 `export DSH_PERMISSION_MODE=$permission_mode`，子进程继承它；DSH 读这个
   开关决定"**自己**加不加约束"。
3. `danger-full-access` 的语义是"DSH 不加约束"，它没有任何能力去**放宽**父进程已有的
   profile。于是宿主拿到的仍然是调用方的 workspace-write 断面。
4. 脚本自己的假设写在同一文件里：外层 macOS 沙箱是机器级、静态的（"this machine's
   outer sandbox cannot host seatbelt: the default workspace-write would fail on every
   bash call"）。当调用方是被 DSH 沙箱化的 agent shell 时，这个"外层"其实是**调用方
   的 workspace 断面**，与宿主要跑的 workspace 可以完全无关。
5. `runtime/gui.state` 与 `--json` 只记请求值 `GUI_PERMISSION`，没有任何"实测有效断面"
   的字段或探测；契约里"names it on every start"被实现成"打印请求值"。

证伪观察：如果从同一个受约束调用方启动、仍标 `danger-full-access` 的宿主能写
`~/Documents`（或任何调用方 workspace 之外的路径），本条根因不成立。

相邻路径必须不受影响（boundary）：reuse 已记录健康宿主的分支、四种 mode 的前缀校验、
`--check`、从非沙箱 Terminal 启动的既有行为，以及"不写 `~/.dsh`、不绑 3080"。

## 复现

真实入口，两步：

```sh
# 1) 从一个受约束的调用方启动（本机上一个 workspace-write 会话的 bash，
#    其 workspace = 本仓根；seatbelt 会跨 spawn 继承）
cd "$(git rev-parse --show-toplevel)"   # 本仓根
bash tools/dev/gui.sh --restart --permission-mode danger-full-access --json
# → "permission":"danger-full-access"；runtime/gui.state 同

# 2) 在该宿主上开会话（workspace = 一个仓外目录，例如
#    ~/Documents/deepseek-harness/default-bsim-workspace），执行写
touch ~/Documents/deepseek-harness/default-bsim-workspace/runs/.probe
# → touch: …: Operation not permitted
touch runtime/.probe && echo repo-ok && rm runtime/.probe
# → repo-ok
```

对照：同一台机器上从**非沙箱** Terminal 执行第 1 步（此时
`sandbox-exec -p '(version 1)(allow default)' /bin/echo ok` 打印 `ok` 而不是 71），
第 2 步的仓外写入成功——说明差异来自调用方的继承断面，不是 workspace 权限位。

## 本该红的检查

`tests/checks/dev/gui-permission-mode.test.mjs` 只断言三件事：未知 mode 被拒、flag 压过
本地文件、`--help` 里有四个 mode；它从不检查"报出来的 mode 是不是宿主实际拿到的"。
现有检查面里没有任何一条把 **status line / `gui.state` 的声明**与**宿主实测写断面**对起来，
所以这次是"可见性"面缺失：声明被当成事实，且没有任何探针能让它红。

## 修复编组

- 编组: solo
- 共同契约: 启动器不得把无法交付的 mode 记为事实；记录值必须等于（或显式注明偏离）宿主实测断面。
- 不并组: 无（宿主侧"`danger-full-access` 不放宽继承 profile"是 vendor 行为，按 AGENTS.md 记 issue，不并入本条）

## 修好判据

- 永久回归: `tests/checks/dev/gui-permission-mode.test.mjs` :: `a confined caller downgrades or refuses the recorded mode`
  （探针可注入，测试让探针报"继承断面比请求窄"时，`--json`/`gui.state` 不得再写
  `danger-full-access` 而不加旁注；或在启动前拒绝并给出"从非沙箱 Terminal 启动"的
  可执行指引。）
- 必须保持绿色：reuse 分支、四种 mode 的校验、`--check` 无副作用、仓内默认 workspace
  `runtime/default-bsim-workspace` 的冷启动、`tests/checks/dev/fresh-start.test.mjs`。

## 红绿证据

<!-- 已落修时补：先红/后绿/变异 + 反向 diff。 -->

## 修复关联

<!-- 已落修时补：至少一个系统路径 + fix change。 -->
