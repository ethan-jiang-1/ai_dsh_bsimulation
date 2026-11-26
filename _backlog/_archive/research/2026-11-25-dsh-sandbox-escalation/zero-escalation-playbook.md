---
topic: dsh-sandbox-escalation
intent: 给出“bash 沙箱起不来”时的操作手册：哪些面不需要提权、怎样把外部内容搬进工作区、怎样把必须跑的命令压到一次审批；目标是 0 次或 1 次 approval 完成一轮工作。
---

# 零提权 / 一次提权：坏沙箱里把活干完

## 0. 先分清三条执行面

同一个会话里，“读 / 写 / 跑”走的是**三套不同的机制**（0.2.1-rc.5）：

| 面 | 谁在执行 | 依赖 seatbelt？ | 沙箱起不来时 |
|---|---|---|---|
| 读（`read` / `ls` / `grep` / `glob`） | 宿主进程内的文件系统策略 | 否 | **可用**；读工作区外一直可用 |
| 写（`write` / `edit`） | 进程内 “confining filesystem”（`ctx.sandboxPolicy`） | 否 | **工作区内可用**；写外部 → 拒绝 + 升级选项 |
| 跑（`bash` / `pwsh`） | `dsh-bash-sandbox` → `sandbox-exec` | **是** | **不可用**，每次调用都会失败并给升级提示 |

这正是“分析工具不需要 danger-full-access”的根据：**分析 = 读 + 写**，两面都不经过 seatbelt。只有“跑”要，而且一次性就够。

> 本节可复验：在 `sandbox-exec` 已坏的会话里，`read` 外部文件、`write` 工作区内文件都成功（本仓 2026-11-25 的分析全程如此），`bash` 失败。

## 1. 决策树

```text
bash 返回 SANDBOX_UNAVAILABLE
├─ ① 只用 read/write 能完成吗？
│    └─ 能 → 直接做。0 次审批。把外部内容读进来、写到工作区。
├─ ② 必须跑命令？
│    └─ 把“这一轮所有要跑的命令”合并成 ONE 个 bash 调用 + 一句 justification，申请一次。
├─ ③ 连一次也不想批？
│    └─ 把命令写成 <workspace>/handoff.sh（write 工具），让人在普通终端执行；
│       agent 用 read 检查产物。0 次审批，代价是一次人工执行。
└─ ④ 要长期解决？
     └─ 从非沙箱终端重启 host，或把该 profile 换成 danger-full-access / auto-approval 预设。
        （见 sandbox-escalation.md §6）
```

## 2. 三个配方

### 2.1 把外部内容搬进工作区（0 审批）

```text
read  /outside/path/file          # 读外部：允许
write <workspace>/notes/file.md   # 写工作区：允许
```

- 小文件直接 read → write。
- 大文件（日志、压缩包）不必进模型：**要么**并进 §2.2 的那一条命令里 `cp`，**要么**在 §2.3 里让人 `cp`。
- 目标不是“复制一切”，而是**让证据落在工作区**，后续复跑、评审、归档都不依赖外部路径。

### 2.2 一条命令完成 H0 建案（1 审批）

把探索（`ls`、`which`、`node -v`）全部去掉——它们用 `read`/`glob` 就能答；只留**会改变状态**的那一条：

```sh
set -e
cd "$WORKSPACE"
node "$PACK/scripts/bsim/cli.mjs" init \
  --workspace . --bp ./bp.md --slug h0 \
  --type decision_review --question "<question>"
node "$PACK/scripts/bsim/cli.mjs" status runs/case-h0
```

`justification` 一句话：**“本轮只需要这一条命令创建 run；产物全部落在工作区 `runs/`，pack 只读。”**
`allowed-once` 只批这一次，但**这一次就把活干完了**——这是把 N 次弹窗压成 1 次的关键。

### 2.3 完全零审批：把命令交给人的终端

1. 用 `write` 在工作区生成 `handoff.sh`（含注释：做什么、期望输出）。
2. 人在普通终端执行（不经过 DSH 的沙箱）。
3. agent 用 `read`/`glob` 检查 `runs/case-h0/state.json` 与日志。

适用：人就在机器旁、且不想再开一个高权会话。命令留在工作区，也是下一次复跑的脚本。

## 3. 反模式（2026-11-25 那次会话实际踩的）

| 反模式 | 为什么错 | 替换 |
|---|---|---|
| 为 `ls`/`which` 申请 danger-full-access | 读不需要权限 | 直接 `read`/`glob` |
| 每条命令单独升级 | `allowed-once` → N 次弹窗 | 合并成 1 条（§2.2） |
| 同一失败命令反复重试 | 宿主不会自愈；每次重试都重新失败 | 第一次失败就转决策树 |
| 在 justification 里写“cannot start”却不说是哪一条命令 | 人只看到一句模型自述，无法判断 | 写明“整批只有这一条、产物在工作区” |
| 假设“批准一次就长期有效” | 语义是 per-call | 要么一次做完，要么换预设 |

## 4. 验收清单

- [ ] 本轮 `approval/asked` 次数 ≤ 1（理想 0）。
- [ ] 所有产物（run、日志、笔记）在 `<workspace>/` 下，`git status` 或 `ls` 可验证。
- [ ] 没有任何命令写工作区外。
- [ ] justification 能让人在 10 秒内决定（做什么 / 为什么必须提权 / 产物在哪）。

## 5. 与产品的关系（BizSim）

BizSim 的 H0 建案天然是“一条命令 + 一个状态副作用”，所以它**天生适合 §2.2**：一次批准即可完成；真正需要避免的是“先 `ls` 找 CLI、再 `which`、再 `node`”的探索链——那些都能被 `read`/`glob` 和运行手册里的固定路径替代。若后续把 `bsim init` 做成 host 工具行（不经 bash），则连这一次审批也不需要——那是产品侧的容量选项，不是 prompt 能解决的。

## 6. 本机的持久选择（2026-11-25 定型）

dev host 的权限模式现在是**启动参数**，不再靠临时环境变量：

```sh
bash tools/dev/gui.sh restart --permission-mode danger-full-access --verify
# 或写一次本地默认（gitignored），以后 pnpm dev:gui 都生效：
printf 'danger-full-access
' > runtime/dev-permission-mode
```

优先级 `--permission-mode` > `runtime/dev-permission-mode` > `workspace-write`；`gui.sh status --json` 会返回 `permission` 字段。模型侧仍以会话横幅 `Current DSH file policy: …` 为准——内容来源（粘贴、文件、网页）不会改变模式；`danger-full-access` 只解除 DSH 层，外层 macOS 沙盒仍在。细节与四种模式的取舍见 [63-dev-environment § Permission mode](../../../../docs/guides/63-dev-environment.md#permission-mode-of-the-dev-host)。
