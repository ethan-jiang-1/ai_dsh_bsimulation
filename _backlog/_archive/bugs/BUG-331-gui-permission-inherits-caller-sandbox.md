---
status: 已修
opened: 2026-12-01
severity: P1
fix: gui-permission-effective
review: agent
reviewed: 2026-12-01
reviewer: agent
review_note: backlog:prove-red BUG-331-gui-permission-inherits-caller-sandbox RED then GREEN. Self-review after three independent rounds (subagent:c75027eb, REJECT twice): both blocking items are fixed (the reverse patch keeps the vendor gate so the RED is the missing permission-effective line; the state writer is observed by the fresh-start start), and the census phantom row is gone. Task 2.3 is not run here (this session cannot produce an unconfined shell) and is recorded in 未执行的检查.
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
- 同组: none
- 不并组: 宿主侧"`danger-full-access` 不放宽继承 profile"是 vendor 行为，按 AGENTS.md 记在
  [_backlog/issues/2026-12-01-danger-full-access-inherits-caller-profile.md](../issues/2026-12-01-danger-full-access-inherits-caller-profile.md)，不并入本条

## 修好判据

- 永久回归: `tests/checks/dev/gui-permission-mode.test.mjs` :: `a confined caller is named instead of being reported as the requested mode`
  （探针可注入，测试让探针报"继承断面比请求窄"时，`--json`/`gui.state` 不得再写
  `danger-full-access` 而不加旁注；配套用例 `a caller that can write outside its
  workspace reports the mode as delivered` 守住不受约束的一侧。）
- 必须保持绿色：reuse 分支、四种 mode 的校验、`--check` 无副作用、仓内默认 workspace
  `runtime/default-bsim-workspace` 的冷启动、`tests/checks/dev/fresh-start.test.mjs`。

## 红绿证据

- 先红: 在未加探针的树上跑
  `node --import ./checks/test/preload.mjs --test tests/checks/dev/gui-permission-mode.test.mjs`
  -> 6 pass / 1 fail（`a confined caller is named instead of being reported as the
  requested mode`：`permission-effective:` 行不存在）
- 后绿: 同一命令 -> 9/9 pass（含 `status`/`--json` 的"记录值优先"与"没有字段就不猜"两条）；
  `bash tools/dev/gui.sh check --permission-mode danger-full-access` 在本轮受约束 shell 里打印
  `permission-effective: caller-sandbox`
- 变异: `pnpm backlog:prove-red BUG-331-gui-permission-inherits-caller-sandbox`
  —— 下面的反向补丁作用在 `tools/dev/gui.sh` 上（测试留在树里）；应用后该用例因缺少
  `permission-effective:` 行而 RED，干净树 GREEN。`check` 在缺 vendor 子模块的
  throwaway worktree 里也会给出同样的权限行（不再提前 die），所以 RED 是探针的、不是环境的

```diff
diff --git a/tools/dev/gui.sh b/tools/dev/gui.sh
--- a/tools/dev/gui.sh
+++ b/tools/dev/gui.sh
@@ -166,48 +166,9 @@
 esac
 export DSH_PERMISSION_MODE="$permission_mode"
 
-# The host is spawned by this shell, and a macOS sandbox profile crosses fork/exec
-# even through `detached: true`: a confined caller hands its own profile to the
-# host. The mode can then only ever mean "DSH adds no confinement" — it cannot
-# widen what the caller already had. Probe the caller once, only for the actions
-# that start or describe a launch, and name the reach instead of reporting the
-# request as delivered (BUG-331).
 permission_effective=""
 caller_sandbox=""
-probe_caller_reach() {
-  local dir="${BSIM_GUI_PROBE_DIR:-${HOME:-}}" file
-  if [ -z "$dir" ] || [ ! -d "$dir" ]; then
-    permission_effective="unknown"
-    return 0
-  fi
-  file="$dir/.bsim-gui-probe.$$"
 
-  if ( : >"$file" ) 2>/dev/null; then
-    rm -f "$file" 2>/dev/null
-    permission_effective="$permission_mode"
-    return 0
-  fi
-  caller_sandbox="caller-sandbox"
-  permission_effective="$caller_sandbox"
-}
-case "$action" in
-  start|restart|check) probe_caller_reach ;;
-esac
-
-# A recorded host is described by its own state, never by this shell's probe: an
-# unconfined terminal can serve a GUI this shell could not have started. A record
-# without the field says nothing rather than guessing.
-adopt_recorded_effective() {
-  caller_sandbox=""
-  permission_effective=""
-  if [ -n "${GUI_PERMISSION_EFFECTIVE:-}" ]; then
-    permission_effective="$GUI_PERMISSION_EFFECTIVE"
-    if [ "$permission_effective" = "caller-sandbox" ]; then
-      caller_sandbox="caller-sandbox"
-    fi
-  fi
-}
-
 read_state() {
   [ -f "$STATE" ] || return 1
   # shellcheck disable=SC1090
@@ -263,11 +224,6 @@
   local profile="$DSH_HOME/profiles/bizsim" launch=0 vendor="$ROOT/vendor/dsh/apps/cli/src/bin.ts"
   printf 'DSH_HOME=%s\n' "$DSH_HOME"
   printf 'permission: %s\n' "$permission_mode"
-  if [ -n "$caller_sandbox" ]; then
-    printf 'permission-effective: %s (the host inherits this shell'"'"'s sandbox and can only write where this shell can)\n' "$permission_effective"
-  elif [ "$permission_effective" = "unknown" ]; then
-    printf 'permission-effective: unknown (no writable probe directory to measure the caller)\n'
-  fi
   if [ -f "$vendor" ]; then
     printf 'vendor: present\n'
   else
@@ -318,7 +274,7 @@
   local status="$1" url="$2" p="$3" pid="$4" perm="${GUI_PERMISSION:-$permission_mode}"
   perm="${perm:-workspace-write}"
   if [ "$json" = "1" ]; then
-    GUI_STATUS="$status" GUI_URL_VALUE="$url" GUI_PORT_VALUE="$p" GUI_PID_VALUE="$pid" GUI_WORKSPACE_VALUE="$workspace" GUI_MODE_VALUE="${cli_mode:-source}" GUI_PERMISSION_VALUE="$perm" GUI_EFFECTIVE_PRESENT="${permission_effective:+1}" GUI_PERMISSION_EFFECTIVE_VALUE="$permission_effective" node -e '
+    GUI_STATUS="$status" GUI_URL_VALUE="$url" GUI_PORT_VALUE="$p" GUI_PID_VALUE="$pid" GUI_WORKSPACE_VALUE="$workspace" GUI_MODE_VALUE="${cli_mode:-source}" GUI_PERMISSION_VALUE="$perm" node -e '
       const o = {
         status: process.env.GUI_STATUS,
         url: process.env.GUI_URL_VALUE,
@@ -328,16 +284,12 @@
         mode: process.env.GUI_MODE_VALUE,
         permission: process.env.GUI_PERMISSION_VALUE,
       };
-      if (process.env.GUI_EFFECTIVE_PRESENT) o.permissionEffective = process.env.GUI_PERMISSION_EFFECTIVE_VALUE;
       process.stdout.write(JSON.stringify(o) + "\n");
     '
     return 0
   fi
   printf 'dev GUI (%s): %s\n' "$status" "$url"
   printf '  pid %s  port %s  mode %s  permission %s  workspace %s\n' "$pid" "$p" "${cli_mode:-source}" "$perm" "$workspace"
-  if [ -n "$permission_effective" ] && [ "$permission_effective" != "$perm" ]; then
-    printf '  permission-effective %s (the host can only write where the shell that started it can)\n' "$permission_effective"
-  fi
   printf '  state %s\n' "$STATE"
 }
 
@@ -372,7 +324,6 @@
         else
           if [ "$verify" = "1" ]; then verify_gui "$GUI_URL" || return 1; fi
           cli_mode="${GUI_MODE:-source}"
-          adopt_recorded_effective
           emit reused "$GUI_URL" "$GUI_PORT" "$GUI_PID"
           return 0
         fi
@@ -468,7 +419,6 @@
     printf 'GUI_WORKSPACE=%q\n' "$workspace"
     printf 'GUI_MODE=%s\n' "$cli_mode"
     printf 'GUI_PERMISSION=%s\n' "$permission_mode"
-    printf 'GUI_PERMISSION_EFFECTIVE=%s\n' "$permission_effective"
     printf 'GUI_STARTED=%q\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)"
     printf 'GUI_GROUP=1\n'
   } >"$STATE.tmp"
@@ -483,7 +433,6 @@
     say "no recorded dev GUI; run: pnpm dev:gui"
     return 1
   fi
-  adopt_recorded_effective
   workspace="${GUI_WORKSPACE:-$workspace}"
   cli_mode="${GUI_MODE:-source}"
   if healthy; then
```

## 修复关联

- `tools/dev/gui.sh`：调用方写域探针 + `permission_effective` 的四条出证路径
  （`check`、`--json`、状态行、`runtime/gui.state` 的 `GUI_PERMISSION_EFFECTIVE`），
  `status`/reuse 只读记录值、没有字段就不出字段；`check` 不再因缺 vendor 子模块提前 die
- `tests/checks/dev/gui-permission-mode.test.mjs`：四条具名用例（受约束/不受约束/
  记录值优先/没有字段不猜）
- `tests/checks/dev/fresh-start.test.mjs`：真实 start 之后断言 state 里写下了
  `GUI_PERMISSION_EFFECTIVE`
- `openspec/changes/archive/2026-12-01-gui-permission-effective/`：fix change（`skip_specs`，tooling-only）
- `docs/engineering/dev-environment.md`：`permissionEffective` 与"请求 vs 实际断面"
- `_backlog/issues/2026-12-01-danger-full-access-inherits-caller-profile.md`：宿主侧缺口
- 扫过未改：vendor 的 `danger-full-access` 语义、四种 mode 的校验、`--check` 的既有行
