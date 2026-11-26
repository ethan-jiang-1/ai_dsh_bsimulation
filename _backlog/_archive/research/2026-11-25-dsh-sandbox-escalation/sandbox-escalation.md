---
topic: dsh-sandbox-escalation
intent: 解释 2026-11-25 BizSim H0 会话里"纯读命令被要求 danger-full-access"的完整成因，量化它造成的浪费，给出分层处置、零提权操作法与可验收的复现步骤。
---

# 一次“纯读命令要 danger-full-access”的完整解剖

## 结论先行

1. **不是命令需要特权。** 那条 `ls` 只读工作区内的路径；读工作区外在本机也一直可用（§3 实证）。它被要求提权，是因为**宿主进程起不了 seatbelt 子沙箱**：`sandbox-exec: sandbox_apply: Operation not permitted`。
2. **一个会话里有三条执行面，只有一条需要 seatbelt**：读（进程内策略）、写（进程内 confining filesystem）、跑（`sandbox-exec`）。所以“分析”这种读+写的工作**永远不需要** danger-full-access——这是“把内容搬进工作区、自己访问”可行的机制根据（操作法见 [zero-escalation-playbook.md](zero-escalation-playbook.md)）。
3. **弹窗会逐条出现，是设计而不是 bug**：provider 起不来 → 拒绝无约束执行（fail-closed，正确）→ 每条 bash 都失败 → agent 逐条升级 → `allowed-once` 只批一次。于是 N 条命令 = N 次打断。
4. **引号里的理由是模型写的**（`justification` 是工具参数），不是宿主断言；这次它基本属实，但措辞与范围不精确：它把“读”也一起升级了，而读根本不需要。
5. **止损点排序**：合并成一条命令（1 次批准）＞ 换 `danger-full-access`/`auto-approval` 预设（0 次，放弃约束）＞ 从非沙箱终端重启 host（恢复约束）。逐条点“允许”既救不了 agent，也训练人盲目同意。

## 1. 现象：3 次弹窗，0 条命令跑通

会话 `<operator-session>`（dev home，工作区 `<operator-workspace>`），2026-11-25 09:15Z，全量统计：

| 指标 | 值 |
|---|---|
| 工具调用 | 8 次：`bash` 4、`read` 2、`glob` 1、`skill` 1 |
| 成功的 bash | **0**（第一条即 `SANDBOX_UNAVAILABLE`，后三条都是升级重试） |
| `approval/asked` | **3 次**，全部 `escalate sandbox to danger-full-access` |
| 会话结局 | 停在 H0 之前，没有建案、没有产物 |
| 全库同类会话 | 2026-11-20 起 419 个会话日志中，**2 个**真命中（另有本分析会话因引用错误文本被误计） |

时间线：

| 时刻 (UTC) | 事件 | 关键内容 |
|---|---|---|
| 09:15:22 | 第一次 bash 失败 | `sandbox mode "workspace-write" is requested but no sandbox backend is usable on this host; refusing to run the command unconfined. … Runner failure: sandbox-exec: sandbox_apply: Operation not permitted` |
| 09:15:28 | 第 1 次升级 | `pwd && ls -la`；理由“sandbox-exec cannot start … cannot be inspected or run at all without full access” |
| 09:15:36 | 第 2 次升级 | `which bsim; bsim --version …`；理由“Workspace-write sandbox cannot start …” |
| 09:15:41 | 第 3 次升级 = 你看到的弹窗 | 纯读 `ls …/.bin/ …; ls …/dsh-bizsim-pack/`；理由“… locate the bsim CLI outside the workspace …” |

三次升级的理由是同一件事的不同措辞；第 3 次把“读”也预升级——因为在该会话里，不升级就一条命令也跑不了。

## 2. 机制（代码级，dsh 0.2.1-rc.5）

安装根：`~/.nvm/versions/node/v22.23.1/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/`

| 环节 | 位置 | 行为 |
|---|---|---|
| bash 的升级参数 | `dsh-tool-bash/lib/index.js:519-527` | 模型可传 `sandbox_permissions` + `justification`；描述写明“**one-shot retry of the exact command the sandbox just denied**” |
| 文件工具的升级参数 | `dsh-tool-fs/lib/index.js:1099-1147` | 同一套 `validateEscalationArgs`；但执行面是**进程内** confining filesystem，不是 seatbelt |
| 参数校验 | `dsh-sandbox/lib/index.js:2568` | 有 `sandbox_permissions` 必须带非空 `justification`；只给 justification 非法 |
| 真实拒绝标记 | `dsh-sandbox/lib/index.js:64` | `[sandbox: file access denied under <mode> mode]` |
| 同轮升级提示 | `dsh-sandbox/lib/index.js:3990` | `[sandbox: escalation available — retry this exact command once …]` |
| 批准请求 | `dsh-sandbox/lib/index.js`（约 :117 前后） | `approval.approver.request({ reason, displayReason: { zh: "允许本次操作使用 <mode> 权限：<justification>" } })` |
| 语义 | 同上 | 结果 `allowed-once` **只作用于本次调用** |
| 起不来 | `dsh-sandbox/lib/index.js:264-272` | `SandboxUnavailableError`：`… refusing to run the command unconfined. … otherwise switch the consumer to danger-full-access. Runner failure: …` |

调用链：

```text
model ──bash(cmd, sandbox_permissions, justification)──▶ tool-bash
tool-bash ──confine(workspace-write)──▶ sandbox provider ──spawn──▶ sandbox-exec ✗ EPERM
provider ──SandboxUnavailableError──▶ tool-bash ──tool/result(error)──▶ model
model ──retry 同一条 + sandbox_permissions──▶ tool-bash
tool-bash ──approval.request(displayReason.zh)──▶ approver ──allowed-once──▶ 无约束执行
```

两个后果：**fail-closed 是对的**（起不了沙箱不裸跑），**`allowed-once` 不记忆**（下一条命令必然再弹）。

## 3. 根因：宿主进程已在 seatbelt 里，子沙箱不能嵌套

直接证据（本机，2026-11-25）：

```console
$ sandbox-exec -p '(version 1)(allow default)' /bin/echo sandbox-ok
sandbox-exec: sandbox_apply: Operation not permitted
# exit 71
```

`/usr/bin/sandbox-exec` 存在且可执行，但 `sandbox_apply` 被拒。seatbelt 不允许嵌套；宿主若继承了一个 profile（从沙箱化的终端/父进程启动），它的每个子 `sandbox-exec` 都会 EPERM。

侧证：受限 profile 里 `/bin/ps` 也是 `Operation not permitted`，而读文件、`ls` 正常。

**为什么是 dev home 那个 host**：dev home 的 `bizsim` profile 组合了强制沙箱的 bash：

```text
$ DSH_HOME=runtime/harness-home dsh --profile bizsim --dump-config | grep -n sandbox
134:  id: sandbox       '@deepseek-ai/dsh-sandbox-local'
136:  id: sandbox-policy
141:  id: bash-sandbox  '@deepseek-ai/dsh-bash-sandbox'
146:  id: pwsh-sandbox
160/163/166: presets read-only / workspace-write / danger-full-access
```

一旦这个 host 是在**沙箱化上下文里**被拉起的（agent 的 bash、被 sandbox 的终端/IDE、或由另一个沙箱 host 启动），它自己就再也起不了子沙箱。**这是启动方式问题，不是命令路径问题。**

两个 host 的对照（同机、同 dsh 版本）：

| host | 组合 | `sandbox-exec` | bash 行为 |
|---|---|---|---|
| dev home `bizsim` | 含 `bash-sandbox` | 起不来 | 每条 bash 都 `SANDBOX_UNAVAILABLE` |
| 全局 `web`（本分析所在） | 未组合强制 bash（或走别的执行面） | 同样起不来 | bash 正常；写外部被拒是**外层** profile 的效果 |

所以“`workspace-write` 起不来”不是全机故障，而是**该 host 的组合 + 它的启动上下文**共同决定的。修的时候要先分清是哪一种（§6）。

## 4. 为什么逐条批，而不是一次做完

- **没有会话级记忆**：provider 每次都要重新尝试 `sandbox-exec`，失败就抛；宿主不会把“本会话沙箱不可用”缓存下来。
- **`allowed-once`**：批准只覆盖一次调用；agent 若把工作拆成 4 条命令，就要 4 次批准。
- **agent 没有“批处理”指令**：它看到的是“沙箱拒绝 → 升级提示”，于是逐条重试；`ls`/`which` 这类探索因此也被升级。
- **探索式 bash**：`pwd && ls`、`which bsim`、`ls .bin` 三条都在回答“CLI 在哪”。这些用 `read`/`glob`/运行手册的固定路径就能答，不需要 bash。

> 这一节是产品/prompt 可改的部分：Lead 的 skill 可以明确写“bash 返回 SANDBOX_UNAVAILABLE 时，停止逐条重试，把整轮命令合并成一条；读用文件工具”。

## 5. 成本

- **打断 3 次，产出 0**：会话在 H0 之前结束；人得到的是三次“要不要给全权”。
- **审批疲劳**：面板只展示模型写的一句话；人无法从 UI 判断“这是不是紧跟在一次真实拒绝之后”。
- **行为塑形**：agent 学到“升级—批准—继续”，下次遇到任何阻碍都会先升级；人学到“点同意就能过”。
- **审计稀释**：沙箱升级的批准不进 `~/.dsh/auto-approval-llm/audit.jsonl`（那只是插件自己的决策），事后只能翻 session log。

## 6. 处置（分层，含验收）

| 层 | 动作 | 验收 | 取舍 |
|---|---|---|---|
| **环境（首选）** | 从**非沙箱**终端启动 host（Terminal 直接 `dsh --profile bizsim --port 3132`，或人手动跑 `tools/dev/gui.sh`）；不要从 agent 的 bash 里拉起 host | 在该 host 里 `sandbox-exec -p '(version 1)(allow default)' /bin/echo ok` 打印 ok | 需要人做一次；之后 workspace-write 恢复 |
| **预设** | 该 profile 用 `danger-full-access`（`approval: never`）或 `auto-approval`（`danger-full-access` + 插件仲裁） | 不再出现逐条弹窗；`--dump-config` 里 preset 是所选档 | 放弃 seatbelt 约束；auto-approval 的拒绝率/审计要接受 |
| **Agent 行为** | 见 [playbook](zero-escalation-playbook.md)：读/写用文件工具；必须跑的合并成一条；或写 `handoff.sh` 给人跑 | 本轮 `approval/asked` ≤1 | 命令可读性下降；justification 要写清整批目的 |
| **产品（BizSim）** | H0 建案合并为一条 `bsim init` + `status`；Lead 的探索用 `read`/`glob`；长期可把 `bsim init` 做成 host 工具行 | 新 run 的 H0 阶段 ≤1 次升级 | 需要改 skill/prompt；工具行是更大改动 |
| **上游 DSH（建议）** | ① 会话级缓存 `SANDBOX_UNAVAILABLE`，直接提示切预设；② 面板标注“本条是否紧随一次真实拒绝”；③ 提供 `allowed-session`（显式选项）；④ bash 失败时返回“改用文件工具或一次性升级”的明确 hint | 四条都可写测试 | 要上游接受 |

## 7. 本次分析如何做到零提权

这轮调查本身没有用过一次 `sandbox_permissions`：

- 读 `~/.dsh` 下的会话/配置（`read`/`ls`，工作区外读允许）；
- 用仓内 `packages/bizsim-pack/src/lib/session-log.mjs` 解 zstd 帧、在 `node` 里扫 419 个会话（bash 在本 host 可用；若不可用，可把日志 `cp` 进工作区再扫）；
- 用 `write` 把时间线、机制、playbook 写进本题目录；
- 全程产物只落在仓库工作区，`git status` 可核。

结论：**“把内容弄到可控工作区”在机制上成立**——读外部免费、写工作区免费；需要 seatbelt 的只有“跑”，而它可以用一次批准或人工代跑解决。

## 8. 复现与验收

```sh
# 1) 复现根因（在任何“宿主内”会话里跑）
sandbox-exec -p '(version 1)(allow default)' /bin/echo ok
#   期望：ok；若 EPERM(71) → 宿主被嵌套，workspace-write 不可用

# 2) 读外部不需要权限
ls ~/.dsh/profiles | head -3

# 3) 扫一遍哪些会话真的撞上 SANDBOX_UNAVAILABLE
node _backlog/_archive/research/2026-11-25-dsh-sandbox-escalation/candidates/scan-sandbox-failures.mjs

# 4) 修好后验收
DSH_HOME=runtime/harness-home dsh --profile bizsim --dump-config | grep -c bash-sandbox
#   + 在该 host 的新会话里执行任意 bash，确认没有 approval/asked 事件
```

## 9. 未决

- **全局 `web` profile 的完整组合**：`--dump-config` 要写 `~/.dsh/profiles/web/cordis.yml`，被只读 home 拒绝（EPERM）；本会话 bash 可用说明它不走强制 bash 面，但确切组合要在可写 home 里 dump。
- **macOS 26 是否整体禁用 `sandbox-exec`**：需要一条“确定未沙箱”的终端做对照；本次只证明了“至少存在嵌套失败”。
- **`write` 在坏 host 里是否也不受 seatbelt 影响**：机制上（进程内 confining fs）应当是，但本次只在好 host 上验证；坏 host 里只有 `read` 的确证。
- **是否给上游提 issue**：四条建议都属上游行为；本仓可先产出 issue 卡，但要确认是否已被上游覆盖。
