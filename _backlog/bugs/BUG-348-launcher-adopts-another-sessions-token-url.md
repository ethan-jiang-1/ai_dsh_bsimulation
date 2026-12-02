---
status: 调查中
opened: 2026-12-02
severity: P1
fix: none
---

# BUG-348: two launchers share runtime/gui.log, so one records the other's URL and verifies the wrong workspace

## 症状

`BSIM_GUI_STATE` 的"每会话隔离"没有覆盖日志：`LOG="$ROOT/runtime/gui.log"` 是固定路径，每次 `start` 先 `: >"$LOG"` 截断，再从同一个文件里 `grep -o 'http://127.0.0.1:…/?token=…' | tail -1` 取 URL。两个 launcher 并发（本机 9 个探索会话的真实条件）时，后来的那个会采纳别人刚打印的 URL。

实测（两个不同 `BSIM_GUI_STATE` 并发 `start --port 3151/3152 --workspace a/b`）：

```text
B 的 state: GUI_PORT=3152  GUI_PID=78749  GUI_URL=http://127.0.0.1:3151/?token=…   ← URL 是 A 的
lsof:       78749 监听 3152；3151 属于 A 的 78753
```

于是：

- `status --json` 报 `running`，记录的 port/pid 指向 B、URL 指向 A；
- `start --verify` 打印 "page 200; /bizsim/workspace ok"，但它 curl 的是 A 的 workspace；
- state 是 `stop` 的唯一依据 → stop 会停 B，留下 A；或按 URL 操作 A 而记录说 B。

即四元组（pid/port/url/workspace）自相矛盾，verify 验的是别人。

契约出处：`tools/dev/gui.sh` 头部把 `runtime/gui.state` 定义为"a healthy server recorded"的记录，并能被 `status`/`stop` 复用；`BSIM_GUI_STATE` 的意义是每会话隔离。

同族：BUG-338（记录指向未验证的 pid）、BUG-340（换 workspace 丢弃旧记录）。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号； -->

## 复现

```sh
export BSIM_GUI_STATE=$PWD/runtime/explore/c4-2026-12-02/guiA.state
bash tools/dev/gui.sh start --port 3151 --workspace runtime/explore/c4-2026-12-02/a/ws --json
# 另一个 shell：
export BSIM_GUI_STATE=$PWD/runtime/explore/c4-2026-12-02/guiB.state
bash tools/dev/gui.sh start --port 3152 --workspace runtime/explore/c4-2026-12-02/b/ws --json
# 比较 guiB.state 的 GUI_PORT 与 GUI_URL 的端口；lsof -nP -iTCP:3151 -iTCP:3152 -sTCP:LISTEN
```

证据：`runtime/explore/c4-2026-12-02/evidence/11-*`（两个 state、lsof、各自 `/bizsim/workspace` 响应）。

## 本该红的检查

- **并发入口**：launcher 没有"两个 launcher 同时启动"的测试；`BSIM_GUI_STATE` 隔离只验了 state，没验日志。
- **verify**：`start --verify` 只验"200 + 有 workspace"，不验"这个 workspace 是我要求的那一个"。

## 修复编组

- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

- 永久回归: <file> :: <test title>

## 红绿证据

- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。 -->
