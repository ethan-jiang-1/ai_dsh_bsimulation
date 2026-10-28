# Design

## Context

DSH 的 Workspace 是一个已存在目录的注册项（`workspaceRegistry.create(path)`）；会话挂在 Workspace 上。BizSim 的 case 就是这个目录：`state.json`、`RUN_RECORD.md`、`input/BP.md`。右侧栏投影读目录文件，与会话是否开始无关。

`bsim init` 要求 `--bp <path> --type <...>`，并会复制 BP 到 `input/`。客户端有 `workspaces.create({ path })`、`sessions.create({ workspaceId, agentPreset })`、`uiWorkspace.openSession`，但没有建目录或跑 init 的能力。

本 change 增加一个 host 写入口和客户端入口，不改变 `bsim` 的状态写入口。

## Goals / Non-Goals

**Goals**

- 一个动作：问题 + BP + 类型 → 新 case → workspace → Lead 会话。
- 新 case 在右侧栏显示 `not_ready`，不显示上一个 case 的结论。
- 旧 case、旧会话、旧目录不被修改。

**Non-Goals**

- 不做“空 case 后补 BP”。
- 不做多 case 合并、不做项目树。
- 不改 `bsim init`、`state.json`、gate。
- 不引入第二份 case 元数据或新的状态文件。
- 不自动翻译或改写旧 case 的正文。

## Decisions

### D1 — host 建目录、写 BP、调用 `initRun`，客户端只注册与开会话

`src/cockpit/new-case.mjs` 的 `createCase()`：

1. 解析 case 根目录（`BSIM_CASES`，否则 setup record 的 `casesRoot`；都没有则拒绝）。
2. 校验 slug（`[a-z0-9][a-z0-9-]{0,40}`）与目标目录不存在。
3. 把 BP 写入 `<root>/.new-<slug>-<rand>.md`（临时文件，大小 ≤ 1 MiB）。
4. 调 `initRun({ runDir: <root>/case-<slug>, bpPath: temp, runType })`。
5. 成功后删除临时文件，返回 `{ casePath, runId }`。
6. 任一步失败：删除刚创建的 case 目录（若存在）与临时文件，抛错；不留半成品。

用 `initRun` 而不是 spawn CLI：它是 `bsim init` 的实现，保持“一个状态写入口”的语义，也避免路径解析差异。

### D2 — 根目录只认部署配置

`BSIM_CASES` 优先；否则从 `$DSH_HOME/bizsim/setup.json` 的 `casesRoot` 解析（多 profile 时要求唯一）。没有配置就拒绝，提示先 `bsim setup`。**不回退到 `./runs` 或任意临时目录**——长期正确比“先跑起来”重要。

### D3 — slug 是显式字段，默认时间戳

表单收 slug（可选）；缺省 `case-${YYYYMMDD-HHmm}`。只允许小写字母、数字、连字符；冲突拒绝，不覆盖。中文问题不自动转拼音——用户可自己起短名。

### D4 — BP 用内容，不用服务器路径

浏览器读文件内容或粘贴文本，POST 给 host。host 校验大小、写入临时文件，再由 init 复制。管理者不需要知道服务器路径。

### D5 — 客户端注册 workspace 并开会话

host 返回 `casePath` 后：

```js
const workspace = await workspaces.create({ path: casePath });
const sessionId = await sessions.create({ workspaceId: workspace.id, agentPreset: 'lead' });
uiWorkspace.openSession(sessionId);
```

`workspaces.create` 是幂等的：已注册则返回已有项。失败时不打开会话，表单显示 host 错误。

### D6 — 右侧栏的“未开始”用宿主会话状态，不猜

用标准 prop（`useSession` / `useSessionStatus` 之一）判断当前会话是否已有 turn。若拿不到可靠状态，**不显示“未开始”提示**，只显示 case id；不做假状态。新 case 的 `not_ready` 空态由投影本身给出，不依赖会话状态。

### D7 — 入口位置

- Start 页右侧栏 guide 注册一个 `新建推演` 卡片（`sidebar.right.tab.guide.entry`）。
- 案件页顶部一个 `新建推演` 按钮。
- 表单是客户端 modal：问题、slug（可选）、BP（粘贴或选择文件）、类型（默认 `decision_review`）。

### D8 — 失败语义

| 情况 | 结果 |
|---|---|
| 根目录未配置 | 拒绝，提示 `bsim setup` |
| slug 非法/已存在 | 拒绝，不改旧目录 |
| BP 空/超过 1 MiB | 拒绝，不建目录 |
| `initRun` 失败 | 删除半成品目录，返回错误 |
| 客户端注册 workspace 失败 | 表单报错，不打开会话；case 目录保留（可手工打开） |

## Alternatives

- **客户端拼目录并写文件**：否决。客户端没有 host 路径权限，且会绕开唯一写入口。
- **spawn `bsim init` CLI**：可行，但多一层路径/环境解析；`initRun` 是同一实现，直接调用更窄。
- **先建空 case 后补 BP**：否决。会让 `not_ready` 长期空转，状态歧义。
- **让用户用 DSH“添加工作区”再手工 init**：否决。管理者不该理解 workspace 与 case 目录。
- **自动生成中文 slug**：否决。拼音/截断都不可预测；默认时间戳更诚实。

## Risks / Trade-offs

- **根目录未配置时不可用**：这是有意的 fail-closed；`bsim setup` 已负责记录。
- **临时文件与半成品**：init 内部有 staging，外层再兜底删除；测试覆盖失败路径。
- **workspace 注册幂等**：同名目录已注册时复用，不重复创建。
- **“未开始”状态依赖宿主 API**：拿不到就不显示提示，避免假状态。
- **旧 case 不被覆盖**：slug 冲突拒绝；测试用已有目录验证。

## Migration Plan

- 无状态迁移，无 schema 变更。
- 新入口只对配置了 case 根目录的部署可用；旧 case 继续按原方式打开。
- 回滚：移除路由与客户端入口，已有 case 不受影响。
