---
topic: dsh-sandbox-escalation
intent: 解释 2026-11-25 BizSim H0 会话里"纯读命令被要求 danger-full-access"的完整成因，给出分层处置与可验收的复现步骤，避免把宿主环境故障误读为命令本身需要特权。
---

# 一次“纯读命令要 danger-full-access”的完整解剖

## 结论先行

1. **不是命令需要特权。** 那条 `ls` 只读工作区内的路径；读外部路径在本机也一直可用（实证见 §4）。它被要求提权，是因为**宿主进程自己起不了 seatbelt 子沙箱**：`sandbox-exec: sandbox_apply: Operation not permitted`。
2. **触发链是确定的**：`workspace-write` provider 启动失败 → 宿主**拒绝无约束执行**（fail-closed，这是对的）→ 该会话里**每一条** bash 调用都失败 → agent 逐条升级 → 每次升级只批一次（`allowed-once`）→ 你看到的是“每执行一条就弹一次”。
3. **引号里的理由是模型写的**，不是宿主断言（`justification` 是工具参数）。但这一次它基本属实：宿主确实报告了 `SANDBOX_UNAVAILABLE`。不精确的是措辞（“cannot start” vs 官方 `no sandbox backend is usable`）和范围（它把“读”也一起升级了）。
4. **正确的修法在环境层/预设层，不在逐条点“允许”。** 逐条批准既救不了 agent，也训练人盲目点同意；把整轮工作合并成**一条**升级命令，或换一个不需要 seatbelt 的预设，才是止损点。

## 1. 现象与时间线

会话 `a6efe71b-c999-4563-8e97-eb0bb5eec1e5`（dev home，`<operator-workspace>`），2026-11-25 09:15Z：

| 时刻 (UTC) | 事件 | 关键内容 |
|---|---|---|
| 09:15:22 | 第一次 bash 调用失败 | `Error: sandbox mode "workspace-write" is requested but no sandbox backend is usable on this host; refusing to run the command unconfined. … Runner failure: sandbox-exec: sandbox_apply: Operation not permitted` |
| 09:15:28 | 第 1 次升级 | `pwd && ls -la` + `sandbox_permissions: danger-full-access`；理由“sandbox-exec cannot start … cannot be inspected or run at all without full access” |
| 09:15:36 | 第 2 次升级 | `which bsim; bsim --version …`；理由“Workspace-write sandbox cannot start …” |
| 09:15:41 | 第 3 次升级 = 你看到的弹窗 | `ls …/node_modules/.bin/ …; ls …/dsh-bizsim-pack/`；理由“need to locate the bsim CLI outside the workspace to run the H0 case-creation step” |

三次升级的理由**是同一件事的不同措辞**；第 3 次把“读”也预升级了——因为在该会话里，不升级就一条命令也跑不了（见 §3）。

## 2. 机制（代码级，dsh 0.2.1-rc.5）

安装在 `~/.nvm/versions/node/v22.23.1/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/`：

| 环节 | 位置 | 行为 |
|---|---|---|
| 工具参数 | `dsh-tool-bash/lib/index.js:519-527` | 模型可传 `sandbox_permissions` + `justification`；描述写明“**one-shot retry of the exact command the sandbox just denied**，retry asks the user” |
| 参数校验 | `dsh-sandbox/lib/index.js:2568`（`validateEscalationArgs`） | `sandbox_permissions` 必须带非空 `justification`；只给 justification 是非法的 |
| 拒绝提示 | `dsh-sandbox/lib/index.js:64`、`:3990` | 真被拒时同一个 tool-result 里带 `[sandbox: file access denied under <mode> mode]` + `[sandbox: escalation available — retry this exact command once …]` |
| 升级裁决 | `dsh-sandbox/lib/index.js:117` 附近 | 调 `approval.approver.request({ reason, displayReason: { zh: "允许本次操作使用 <mode> 权限：<justification>" } })`；结果 `allowed-once` **只作用于本次调用** |
| 起不来 | `dsh-sandbox/lib/index.js:264-272` | `SandboxUnavailableError`：`sandbox mode "…" is requested but no sandbox backend is usable on this host; refusing to run the command unconfined. … otherwise switch the consumer to danger-full-access. Runner failure: …` |

两个后果：

- **`workspace-write` 是 fail-closed 的**：起不了沙箱就拒绝执行，不会偷偷裸跑。这次它守住了。
- **`allowed-once` 不记忆**：批准不是“本会话信任”，而是“这一次”。所以只要 provider 仍不可用，下一条命令必然再弹。

## 3. 根因：宿主进程已在 seatbelt 里，子沙箱无法嵌套

**直接证据**（本机，2026-11-25）：

```console
$ sandbox-exec -p '(version 1)(allow default)' /bin/echo sandbox-ok
sandbox-exec: sandbox_apply: Operation not permitted
# exit 71
```

`/usr/bin/sandbox-exec` 存在、可执行，但 `sandbox_apply` 被拒绝。seatbelt 不允许“沙箱里再套沙箱”——宿主进程若继承了一个 profile（从沙箱化的终端/父进程启动），它的每个子 `sandbox-exec` 都会得到 EPERM。

侧证：同会话里 `/bin/ps` 直接 `Operation not permitted`（受限 profile 常见症状），而读文件、`ls` 正常。

**为什么是 dev home 那个 host**：dev home 的 `bizsim` profile 组合了强制沙箱的 bash：

```text
$ DSH_HOME=runtime/harness-home dsh --profile bizsim --dump-config | grep -n sandbox
134:  id: sandbox      name: '@deepseek-ai/dsh-sandbox-local'
136:  id: sandbox-policy
141:  id: bash-sandbox  name: '@deepseek-ai/dsh-bash-sandbox'
146:  id: pwsh-sandbox
160/163/166: presets read-only / workspace-write / danger-full-access
```

一旦这个 host 是在**沙箱化上下文里**被拉起的（例如由某个 agent 的 bash 工具启动，或从被 sandbox 的终端/IDE 启动），它自己就再也起不了子沙箱。**这是“启动方式”问题，不是“命令路径”问题。**

> 在无沙箱终端里跑同一条探针应当成功；那才是区分“嵌套”与“macOS 26 整体禁用 sandbox-exec”的判别实验（本次未做，见 §9）。

## 4. 为什么那条命令是“读”，读本来不需要权限

`workspace-write` 的策略文本（`dsh-sandbox-policy/lib/index.js:75`）只限制**文件修改**；读没有限制。实证：本会话（workspace-write）里 `ls ~/.dsh/profiles` 成功；写工作区外 `mkdir ~/.dsh-sandbox-probe` 被拒（`Operation not permitted`）。

所以“located outside the workspace”不是理由：**读外部路径一直合法**。第 3 次弹窗之所以存在，只是因为它紧跟在第 1、2 次失败之后——agent 学到了“不升级就跑不了”，于是把读也一起升级。

## 5. 成本：不是一条弹窗，是审批疲劳

- **打断**：provider 不可用期间，N 条命令 = N 次人工中断（`allowed-once`）。
- **上下文丢失**：批准面板只显示模型写的一句话；人无法从 UI 判断“上一次是否真的被拒”。
- **行为塑形**：agent 学到“升级—批准—继续”，下次遇到任何阻碍都会先升级；人学到“点同意就能过”（habituation），这是审批机制最危险的退化。
- **审计稀释**：`~/.dsh/auto-approval-llm/audit.jsonl` 里只有插件自己的决策；沙箱升级的批准不在其中，事后追责只能翻 session log。

## 6. 处置（按层，含验收）

| 层 | 动作 | 验收 | 取舍 |
|---|---|---|---|
| **环境（首选）** | 从**非沙箱**终端启动 host（Terminal 直接 `dsh --profile bizsim --port 3132`，或用户手动跑 `tools/dev/gui.sh`）；不要从 agent 的 bash 工具里拉起 host | 在该 host 里 `sandbox-exec -p '(version 1)(allow default)' /bin/echo ok` 打印 ok | 需要人做一次；之后 workspace-write 恢复 |
| **预设** | 该 profile 用 `danger-full-access`（`approval: never`）或 `auto-approval`（`danger-full-access` + 插件仲裁） | 不再出现逐条弹窗；`--dump-config` 里 preset 是所选档 | 放弃 seatbelt 约束；auto-approval 的拒绝率/审计要接受 |
| **Agent 行为** | provider 起不来时：把整轮动作拼成**一条**升级命令（一次批准），或改用 `read`/`write` 文件工具（不经过 bash-sandbox） | 同一轮从 N 次弹窗降到 1 次 | 命令可读性下降；需在 justification 里写清整批目的 |
| **产品（BizSim）** | H0 建案合并成一条 `bsim init …`（一次批准）；Lead 的读用文件工具；减少“先 `ls` 再 `which` 再 `node …`”的探索式 bash 链 | 新 run 的 H0 阶段 ≤1 次升级 | 需要调 skill/prompt 的调用风格 |
| **上游 DSH（建议）** | ① 会话级缓存 `SANDBOX_UNAVAILABLE`，直接提示“本会话请切预设”，而不是每条命令重试；② 批准面板标注“本条是否紧随一次真实拒绝”；③ 允许 `allowed-once` 升为 `allowed-session`（显式选项） | 三个行为都可写测试 | 要上游接受；本仓只能记录 |

## 7. “把内容搬进可控工作区”的具体配方

前提：**读外部是免费的，写外部才要权限**；bash 不可用时文件工具仍可用（该会话里 `read` 成功）。

1. **读路径直接读**：`ls`/`read` pack、profile、session log，无需任何升级。
2. **要落盘到工作区**：用 `write`/`edit` 写工作区内文件；或先 `cp`（若能起 bash）把外部文件复制进工作区，再在本地处理。
3. **把 home 放进工作区**：`DSH_HOME=runtime/harness-home`（本仓 `tools/dev/env.sh` 已如此），profile/session/storage 全部在可写根内。
4. **把项目放进工作区**：`<workspace>/projects/acme`，session 开在项目上（BizSim 合同：session 在项目 workspace，run 是绑定的工作目录），`<project>/runs` 的写就在根内。
5. **不要用软链绕**：seatbelt 按 realpath 判定，软链到外部仍会被拒（G18 类规则同理）。

这套配方的价值：它把“需要提权”的写操作降到零；但它**治不了 §3 的嵌套故障**——每个 bash 调用仍要先起沙箱。两者是不同层次的问题，别混为一谈。

## 8. 复现与验收

```sh
# 1) 复现根因（在任何“宿主内”会话里跑）
sandbox-exec -p '(version 1)(allow default)' /bin/echo ok
#   期望：sandbox-ok；若 EPERM(exit 71) → 宿主被嵌套，workspace-write 不可用

# 2) 读外部不需要权限（workspace-write 下应成功）
ls ~/.dsh/profiles | head -3

# 3) 看一次真实的失败 + 升级序列
node --input-type=module -e '…readSessionText(<local session log>)…'
#   或：grep -a 'SANDBOX_UNAVAILABLE' <session log>（zstd，需先解帧）

# 4) 修好后验收
DSH_HOME=runtime/harness-home dsh --profile bizsim --dump-config | grep -c bash-sandbox
#   + 在该 host 的会话里执行任意 bash，确认无 approval/asked 事件
```

## 9. 未决（需要人或上游）

- **全局 `web` profile 是否也组合了 `bash-sandbox`**：`--dump-config` 要写 `~/.dsh/profiles/web/cordis.yml`，被只读 home 拒绝；本会话的 bash 能跑，说明它走的是别的执行面（或没组合强制沙箱）。要在可写 home 里 dump 才能定论。
- **macOS 26 是否整体禁用 `sandbox-exec`**：需要一条“确定未沙箱”的终端做对照；本次只在宿主内测，结论限定为“至少存在嵌套失败”。
- **是否给 DSH 提 issue**：建议的三条（会话级缓存不可用、面板标注是否紧随拒绝、`allowed-session` 选项）都属上游行为；本仓可先产出 issue 卡，但需要确认投递地址与是否已被上游覆盖。
- **auto-approval 插件为何没接管**：它只在 `auto-approval` 预设（`danger-full-access` + `approval: ask`）里做唯一仲裁；该会话是 `workspace-write`，所以走裸审批。若要它接管，必须换预设——这是产品取舍，不是 bug。
