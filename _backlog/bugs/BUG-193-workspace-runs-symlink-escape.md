---
status: 修就绪
opened: 2026-11-22
severity: P1
fix: workspace-runset-containment
---

# BUG-193: A workspace with a symlinked runs directory escapes the project for init, settings, cases, and adopt

## 症状

一个 workspace 的 `runs/` 是指向 workspace 外目录的符号链接时，产品把“产品状态在
`<workspace>/runs/`”当成字面路径，实际写/读都落到链接目标：

```text
$ mkdir ws outside && ln -s "$PWD/outside" ws/runs
$ bsim init --workspace ws --slug cli-symlink-write --bp bp.md --type quick_review
exit 0
$ ls outside
case-cli-symlink-write

POST /bizsim/cases/new {workspace: ws, slug: "symlink-write-probe", ...}
201 { "casePath": ".../ws/runs/case-symlink-write-probe", ... }
$ ls outside
case-symlink-write-probe

POST /bizsim/run-settings {workspace: ws, settings: {pace: "slow", ...}}
200
$ ls outside
_run-settings.json
```

读侧同样：`POST /bizsim/cases {paths:[".../leak-ws"]}` 在 `leak-ws/runs` 指向另一个
workspace 的 `runs` 时，返回 9 个案例，路径前缀是 `leak-ws/runs/...`，实际文件在另一个
workspace。`bsim adopt` 走同一个 `ensureRunsDir`/`copyCaseInto` 路径（本轮未单独执行，
代码路径相同）。

这违反本仓的单写者/单布局不变式（AGENTS：产品状态是
`<workspace>/runs/case-<slug>`），并让 `bsim archive`/`export`/备份工具看到的是
workspace 内的链接，而真实数据在别处。

## 根因

触发：workspace 的 `runs` 子目录是一个 symlink（用户为了共享卷/迁移而建，或误建）。
机制：`assertWorkspace` 只 canonicalize 并检查 **workspace 根**，没有检查 `runs` 子路径；
所有消费者随后直接用 `path.join(workspace, 'runs')`，跟随 symlink：

- `packages/bizsim-pack/src/lib/case-create.mjs` 的 `ensureRunsDir`（`bsim init`、
  `POST /bizsim/cases/new`、`bsim adopt`）；
- `packages/bizsim-pack/src/lib/run-settings.mjs` 的 `writeRunSettings`（`POST /bizsim/run-settings`）；
- `packages/bizsim-pack/src/cockpit/cases.mjs` 的 `readWorkspace`（`POST /bizsim/cases` 读侧）。

`paths.mjs` 有 `assertContainedPath`/`insidePath`，但这条写入/读取链没有调用它；route 的
`workspaceOfRequest` 只调用 `assertWorkspace`，看不到 `runs` 链接。若链接目标是 DSH home
或 pack root，`refuseProtected`/`assertCaseRoot` 只看到 workspace 根，写入会绕过本仓的
global-home/pack 保护（本轮没有实际写全局 home；这是代码路径推出的机制，不是执行证据）。
owner：`packages/bizsim-pack/src/lib/workspace.mjs`（`assertWorkspace`，首个应该拒绝/规范化
`runs` 链接的地方）+ `packages/bizsim-pack/src/lib/case-create.mjs`（`ensureRunsDir`）。
boundary：普通 workspace 仍正常创建/读取；`runs` 是普通目录或不存在时行为不变；
`runs` 是 symlink 时应拒绝（或明确 canonicalize 到用户可见的目标并让 UI 显示真实路径），
不能静默写到 workspace 外；`assertWorkspace` 对 run/run-set/pack/home 的拒绝不变。
证伪：若 `ensureRunsDir`/`writeRunSettings`/`readWorkspace` 对 symlink 的 `runs` 返回拒绝，
且 workspace 外没有新文件，本判断不成立。

## 复现

```sh
mkdir -p /tmp/ws /tmp/outside
ln -s /tmp/outside /tmp/ws/runs
node packages/bizsim-pack/scripts/bsim/cli.mjs init \
  --workspace /tmp/ws --slug symlink-write --bp /tmp/bp.md --type quick_review
ls /tmp/outside        # case-symlink-write
```

路由复现（dev GUI 已启动）：

```sh
node probes/e2e/journey.mjs --url "$GUI_URL" --cdp http://127.0.0.1:9333 \
  --workspace runtime/e2e-operator/project --out runtime/e2e/journey2   # 仅作入口
```

或直接向页面同源 `fetch('/bizsim/cases/new', ...)` / `fetch('/bizsim/run-settings', ...)`
传上面的 workspace；Observed 见“症状”。

## 本该红的检查

`tests/cli/init-workspace.e2e.mjs`、`tests/lib/cockpit/new-case.e2e.mjs`、
`tests/lib/run/run-settings.spec.mjs` 都用普通目录，没有一条“workspace 的 `runs` 是 symlink”
的夹具；`assertWorkspace` 的 containment 测试只覆盖 run/run-set/pack/home，不覆盖
workspace 内部的 `runs` 子路径。`cockpit-cases.e2e.mjs` 测了 posted path 的 run/非 run，
没测 workspace 的 `runs` 链接。检查面停在“workspace 根合法”，没覆盖“状态子目录仍在
workspace 内”。

## 修复编组

- 编组: solo
- 共同契约: the run set is a real directory inside the workspace; no consumer may follow a symlinked `runs` to write or read outside it.
- 同组: —
- 不并组: —

## 修好判据

- 永久回归: `tests/cli/init-workspace.e2e.mjs` :: `a symlinked runs directory is refused before the first write`
- 附加判据: `tests/lib/cockpit/new-case.e2e.mjs` :: `cases/new does not write through a symlinked runs`
- 必须覆盖：`bsim init`、`POST /bizsim/cases/new`、`POST /bizsim/run-settings`、`POST /bizsim/cases`
  对 symlink `runs` 的拒绝（或真实目标被显式记录），且 workspace 外无新文件。
- boundary: 普通 workspace 的 init/new-case/settings/cases 全部不变；缺失 `runs` 仍自动创建；
  `runs` 是文件仍报错；pack/home/run-set 的拒绝不变。

## 红绿证据

（待修；本卡只登记，不修。）

## 修复关联

- 首个 owner: `packages/bizsim-pack/src/lib/workspace.mjs`（`assertWorkspace`）
- 写路径: `packages/bizsim-pack/src/lib/case-create.mjs`（`ensureRunsDir`）、
  `packages/bizsim-pack/src/lib/run-settings.mjs`（`writeRunSettings`）
- 读路径: `packages/bizsim-pack/src/cockpit/cases.mjs`（`readWorkspace`）
- 相邻 CLI: `packages/bizsim-pack/scripts/bsim/commands/adopt.mjs`（同一 `ensureRunsDir` 路径）
- containment: `packages/bizsim-pack/src/lib/paths.mjs`
- 本地证据: `runtime/e2e-quality/write-leak/`、`runtime/e2e-quality/write-leak-outside/`、
  `runtime/e2e-quality/cli-write-leak/`（gitignored）
