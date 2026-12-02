---
status: 调查中
opened: 2026-12-02
severity: P2
fix: none
---

# BUG-349: gui.sh accepts and reports a run set or run bundle as a workspace that the host refuses to register

## 症状

`gui.sh --workspace <ws>/runs`（run set）或 `<ws>/runs/case-x`（run bundle）会被接受并报告为 workspace，但产品其余入口说它不是：

| 入口 | 结果 |
|---|---|
| `gui.sh start --workspace …/a/ws/runs --json` | `workspace=…/a/ws/runs`，`status: started` |
| `gui.sh --check --workspace …/a/ws/runs` | `launch: ready` |
| `GET /bizsim/workspace` | `{"source":"env","exists":true}`（`exists` 只表示目录存在） |
| 宿主 bootstrap 的 `assertWorkspace` | 拒绝 → 不注册到 `storages/workspace.json` |
| `bsim doctor --workspace …/a/ws/runs` | `is a run set, not a project directory` |
| `bsim init --workspace …/a/ws/runs` | exit 2 |

即"报告可用 workspace"与"权威入口拒绝它"同时成立；用户看到启动成功，实际案件列表来自别的（或没有）工作区。对照：不存在的路径倒是诚实地 rc=1。

与 BUG-332 同一契约（"报告的 workspace 必须能被权威入口接受"），这是 run set / run bundle 这个边角。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号； -->

## 复现

```sh
export BSIM_GUI_STATE=$PWD/runtime/explore/c4-2026-12-02/gui.state
bash tools/dev/gui.sh start --workspace runtime/explore/c4-2026-12-02/a/ws/runs --json
curl -s "<url>/bizsim/workspace"                        # exists:true, source:env
cat <DSH_HOME>/storages/workspace.json                   # 该路径未注册
pnpm -s bsim doctor --workspace runtime/explore/c4-2026-12-02/a/ws/runs   # is a run set, not a project directory
```

证据：`runtime/explore/c4-2026-12-02/evidence/06-*`（`--json`、registry、`/bizsim/workspace`、doctor）。

## 本该红的检查

- **入口**：launcher 的 workspace 校验只有 `-d`（目录存在），没有与宿主 `assertWorkspace` 同一判据。
- **共享判据**：`qualifiesAsWorkspace` 已存在于 `src/lib/workspace.mjs`，launcher 没有消费它。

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
