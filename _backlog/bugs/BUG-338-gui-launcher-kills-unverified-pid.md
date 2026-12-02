---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-338: dev GUI launcher reports and kills a recorded pid it never verified is the host

## 症状

`tools/dev/gui.sh` 把 `runtime/gui.state` 里的 `GUI_PID` 当成"本启动器起的宿主"直接使用：`healthy()` 只做 `kill -0 $GUI_PID` 加 `curl $GUI_URL`，不校验该 pid 是否真的在监听记录的端口、是否真是该宿主进程。

- `gui.sh status --json` → `{"status":"running","pid":35541,...}`；35541 实测是无关进程（`sleep 300`，`lsof` 报 `COMMAND=sleep`），真实宿主是另一个 node pid。
- `gui.sh stop` → `tools/dev/gui.sh: stopped dev GUI pid 35541`，真的向该无关进程发 SIGTERM 并删除 state；真实宿主继续监听，启动器从此失去对它的追踪。

即"报告的 pid"不是权威事实，"stop 的作用对象"也落在未验证的目标上。同类：BUG-331/332 都是"报告的事实 ≠ 权威事实"。契约出处：`tools/dev/gui.sh` 头部注释把 `runtime/gui.state` 定义为"a healthy server recorded"的记录，记录必须能指向真实宿主。

同族：BUG-340（同一 state 信任缺口：记录不完整）、BUG-348（同一记录不可靠：记录指向别人的 URL）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
BD=$(mktemp -d)
sleep 300 & SPID=$!                         # 任一无辜的活进程
URL="http://127.0.0.1:<port>/?token=<token>" # 任一台正在运行的 dev host 的 token URL
printf 'GUI_PID=%s\nGUI_PORT=<port>\nGUI_URL=%q\nGUI_GROUP=1\n' "$SPID" "$URL" > "$BD/gui.state"

BSIM_GUI_STATE="$BD/gui.state" bash tools/dev/gui.sh status --json
#   {"status":"running","pid":<sleep 的 pid>,...}          ← 报告的 pid 不是宿主
BSIM_GUI_STATE="$BD/gui.state" bash tools/dev/gui.sh stop
#   tools/dev/gui.sh: stopped dev GUI pid <sleep 的 pid>    ← 真杀了无关进程
kill -0 "$SPID" 2>/dev/null || echo "unrelated process killed"
lsof -nP -iTCP:<port> -sTCP:LISTEN 2>/dev/null                # 真实宿主仍在监听
```

会话证据：`runtime/explore/c4-2026-12-02/evidence/04-*`（含 `lsof` 的 `COMMAND=sleep` 读数、`status --json`、`stop` 输出）。

## 本该红的检查

- **入口**：`gui.sh` 只有"复用已记录宿主"的 happy path（`status: reused`），没有"记录里的 pid 不是宿主"的负例。
- **可观测性**：`status --json` 把 `kill -0` 当成"宿主活着"的充分条件，没有用 `lsof`/端口归属做交叉验证。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
