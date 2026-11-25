---
topic: dsh-sandbox-escalation
intent: 保存 2026-11-25 那次“纯读命令被要求 danger-full-access”的原始观测（会话事件、探针输出、代码坐标），供后续复核与上游投递引用；结论在 sandbox-escalation.md。
---

# 2026-11-25 审批弹窗：原始观测

## 环境快照

| 项 | 值 |
|---|---|
| 时间 | 2026-11-25 09:15Z（17:15 +08） |
| 宿主 | `dsh 0.2.1-rc.5`（全局安装，node 22.23.1） |
| 错误宿主 home | `runtime/harness-home`（dev home），profile `bizsim` |
| 会话 | `runtime/harness-home/sessions/--private-tmp-bizsim-operator-project--/session-<operator-run>` |
| 工作区 | `<operator-workspace>` |
| 系统 | macOS 26.6.2（25G83），arm64 |
| 升档 | `approval_policy: ask`；session 报错原文见下 |

## 事件序列（原文摘录，路径已保留原样）

```text
1) 09:15:22  tool/result
Error: sandbox mode "workspace-write" is requested but no sandbox backend is usable on this host;
refusing to run the command unconfined. Install bubblewrap or run a Landlock-enforcing kernel (Linux),
ensure sandbox-exec is usable (macOS), or ensure the ACL restricted-token runner can start (Windows)
— otherwise switch the consumer to danger-full-access.
Runner failure: sandbox-exec: sandbox_apply: Operation not permitted

2) 09:15:28  tool/call → approval/asked
bash: pwd && ls -la
sandbox_permissions: danger-full-access
justification: "The configured workspace-write sandbox backend (sandbox-exec) cannot start on this host,
so the BizSim CLI cannot be inspected or run at all without full access to the project workspace."
approval reason: escalate sandbox to danger-full-access: <同上>

3) 09:15:36  tool/call → approval/asked
bash: which bsim; bsim --version 2>&1 | head -5; echo "---"; echo "DSH_SESSION_ID=$DSH_SESSION_ID"; ls -la runs/
justification: "Workspace-write sandbox cannot start on this host; need full access to locate the bsim CLI
and workspace contents."

4) 09:15:41  tool/call → approval/asked   ← 用户引用的那条
bash: ls ~/ai_dsh_bsimulation/runtime/harness-home/profiles/bizsim/node_modules/.bin/ | head -20;
      echo "---pack---";
      ls ~/ai_dsh_bsimulation/runtime/harness-home/profiles/bizsim/node_modules/dsh-bizsim-pack/
justification: "Workspace-write sandbox cannot start; need to locate the bsim CLI outside the workspace
to run the H0 case-creation step."

5) 09:15:35（同一会话）read 工具成功读取
<operator-workspace>/runs/_run-settings.json
→ 文件工具不经过 seatbelt；bash 才需要
```

## 直接探针（本会话，workspace-write）

```console
$ sandbox-exec -p '(version 1)(allow default)' /bin/echo sandbox-ok
sandbox-exec: sandbox_apply: Operation not permitted
# exit 71

$ ls ~/.dsh/profiles | head -3     # 读外部：成功
deckline
headless
node_modules

$ mkdir -p ~/.dsh-sandbox-probe   # 写外部：被拒
mkdir: ~/.dsh-sandbox-probe: Operation not permitted

$ /bin/ps                                       # 受限 profile 的侧证
bash: /bin/ps: Operation not permitted
```

## 代码坐标（dsh 0.2.1-rc.5 安装树）

安装根：`~/.nvm/versions/node/v22.23.1/lib/node_modules/@deepseek-ai/dsh/node_modules/@deepseek-ai/`

| 事实 | 文件:行 |
|---|---|
| `sandbox_permissions` + `justification` 的模型可见语义 | `dsh-tool-bash/lib/index.js:519-527`（“one-shot retry of the exact command the sandbox just denied”） |
| 参数校验 | `dsh-sandbox/lib/index.js:2568` `validateEscalationArgs` |
| 真实拒绝标记 | `dsh-sandbox/lib/index.js:64` `sandboxDenialMarker` |
| 同轮升级提示 | `dsh-sandbox/lib/index.js:3990` `escalationHintMarker` |
| `SANDBOX_UNAVAILABLE` 文案 | `dsh-sandbox/lib/index.js:264-272` |
| 批准请求与 zh 文案 | `dsh-sandbox/lib/index.js`（`displayReason.zh: "允许本次操作使用 <mode> 权限：<justification>"`） |
| `allowed-once` | `dsh-sandbox/lib/index.js:117` |
| `workspace-write` 只限制修改 | `dsh-sandbox-policy/lib/index.js:75` |
| dev home 组合了强制 bash | `DSH_HOME=runtime/harness-home dsh --profile bizsim --dump-config` → 行 134/136/141/146（sandbox / sandbox-policy / bash-sandbox / pwsh-sandbox） |

## 未验证

- 无沙箱终端里的 `sandbox-exec` 探针（判别“嵌套”vs“macOS 26 整体禁用”）。
- 全局 `~/.dsh` web profile 的完整组合：`--dump-config` 需写 `profiles/web/cordis.yml`，被只读 home 拒绝（EPERM）。
- 该会话里 `write`/`edit` 文件工具是否全部可用（会话过短，只有 `read` 成功与 bash 失败的确证）。
