# Design

## Context

`lead-short` 是 live 录制、零工具调用。本变更用 DSH 的 `recording: authored` 形态手写第一条工具调用场景：`llm-replay` 的 `deriveReplayScript` 只读 `assistant/message.data.stream`（`test-support/llm-replay/src/index.ts` L499），最后一个 chunk 必须是 `finish`；`skill-load` 给出 8 成员模板。真实命令来自 `start` skill 第 6 步，路径用 `${DSH_PROFILE_DIR:-$DSH_HOME/...}` env 引用，fixture 可移植。`bsim init` 落盘 ~50 文件，6 个含时间戳/pack digest；`runs/.gitignore` 内容 `*`。

## Goals / Non-Goals

**Goals.** 一条 keyless 可回放的工具调用场景，世界由整树 oracle 证明；驱动可复用于后续场景（T-027 的 live 版直接复用）。

**Non-Goals.** live 录制；`start` skill 5 步编排；`assertConsumed()` 原生调用（子进程驱动不可达）；产品代码。

## Decisions

**D1. authored，stream 8 成员，`replayState` 省。** 模板照 `skill-load`：`block-start`/`reasoning-chunks`/`block-start`/`tool-call-chunks`/`block-end`×2/`usage`/`finish{kind:'tool-calls'}`；第二步 `text-chunks` + `finish{kind:'stop'}`。`message.content` 镜像 block；`message.id` 用 `{{message:N}}`；`callId` 可读（`call_bsim_init`）。

**D2. 只钉一次 `bash init`，BP 作 seed 预置。** 真实流程是 write BP → init → working_directory → session → rm，那是 skill 编排（live 范畴）。本场景钉最小工具流：Lead → `bash` → 真 `bsim` → 世界落盘。BP 以 `workspace/sample.md` 场景本地提交（DSH："Workspace seeds stay scenario-local"），驱动拷进临时 workspace；命令用相对 `--bp sample.md --workspace .`（实测可行）。

**D3. 整树 oracle + 类型化归一化，不排除易变文件。** `normalizeWorkspaceText(text, cwd)`：临时 workspace 绝对路径 → `{{cwd}}`；ISO 时间 → `{{time}}`；64-hex → `{{digest}}`。两侧同样施加；`workspace.expected/` 以归一化形式提交并守卫幂等。这是 DSH 对 session log 的 typed-token 做法在 workspace oracle 上的延伸。排除 `state.json` 会丢掉其余字段与 `RUN_RECORD.md` 的结构。

**D4. `runs/.gitignore` 不提交，驱动内联断言 `*\n`。** 嵌套 `*` 会让 git 忽略 `workspace.expected/runs/` 下全部兄弟文件；`git add -f` 后任何 rename/`git add` 都会静默丢文件。50 个按内容 + 1 个按断言，每个路径都有着落；例外写进场景 README 与 `snapshots/AGENTS.md`。

**D5. 省略 runtime-context user message，保留 skill catalog。** 前者含 checkout 绝对路径（环境绑定，DSH chrome）；后者是 BizSim 的。

**D6. 用户任务从 fixture 读，不写进测试。** DSH："derive the user task … from that selected JSONL; do not duplicate them in an `input.json`"。驱动读 `agent/inbox/spliced.inserted[0].content[0].text`。

**D7. `assertConsumed` 的可观察代理。** 子进程驱动调不到插件实例；代理 = 活日志 `turn/end` 为 `completed` 且活 `assistant/message` 数 === fixture 的数。DSH 原生 `assertConsumed` 在 T-027 迁 `runLoaderSmoke` 时再接。

**D8. 驱动抽到 `tests/helpers/snapshot-replay.mjs`，原 e2e 改 import，断言不动。** 两个 e2e 共享一次真启动逻辑；helper 不注册用例（`tests/helpers/` 规则）。

## Alternatives

- **等 live 录制（T-027）。** 否决：需签名模型在场；authored 今天就能把覆盖从 0 变 1。
- **整树字节精确（DSH 原教旨）。** 否决：pack digest 随任何 pack 改动变、时间戳随每次运行变，整树比对变成噪音，逼人盲刷。
- **只断言 `state.json` 几个字段。** 否决：放弃"verify the world"的整树强度；归一化能保留它。
- **提交 `.gitignore` 并 `git add -f`。** 否决：维护者陷阱。
- **扩展现有 e2e 而非新建遍历套件。** 否决：现有 e2e 的断言是 `lead-short` 专用（sidecar 逐字、Mb=0）；遍历套件让每个新场景自动进 CI。
- **vitest / `defineAcpSnapshotSuite`。** 否决：纯函数够用，本仓是 `node:test`。

## Risks / Trade-offs

- **归一化正则可能误伤**：64-hex 在 BP 正文里若出现会被归一化——seed 是本仓 `tests/fixtures/bp/sample.md`，已知无此内容；`{{digest}}` 丢失"哪个 digest"的区分，但 digest 值本身不是行为，结构才是。
- **`tool/result` 文本携带 authoring 时的 pack digest**：它只是期望转录的记录，无比对读取它；live 重录时自然替换。
- **`bash` 命令依赖 `$DSH_HOME/profiles/bizsim/node_modules/dsh-bizsim-pack` 布局**：与 `start` skill 同一依赖；布局变则 skill 与场景同时红，失败方向正确。
- **env `DSH_PROFILE_DIR` 未设时回退 `$DSH_HOME`**：驱动 `cleanEnv` 已设 `DSH_HOME`。

## Migration Plan

1. 抽 helper，原 e2e 改 import → 2/2 绿（先证明抽取无损）。
2. 写 `snapshot-scenarios.e2e.mjs` 遍历套件，此时只有 `lead-short`（无 `workspace.final`，只走回放 + sidecar 借用）→ 绿。
3. 手写场景 fixture；`project-session --check`；守卫绿。
4. 真跑一次 init 收割 `workspace.expected/`，归一化，守卫幂等；回放绿。
5. 两个负控实跑红。
6. 文档登记、census、verify、lanes、审查、归档。

## Open Questions

none.
