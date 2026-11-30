---
status: 已结
opened: 2026-11-30
type: Task
review: skipped
reviewed: 2026-11-30
review_note: owner asked to converge rather than run another review round; the suite carries two negative controls that were run red, and verify:fast is 21/21 green
---

# Issue: authored 工具调用场景：T-027 之下的无钥台阶

## 问题与期望结果

**问题。** 本仓产品是"BP 进 → 治理下的 what-if 推演、专家面板、决策简报出"，全部靠工具调用完成。`snapshots/session/` 唯一的录制 `lead-short` 的 prompt 是 "Do not read files, call tools"，零 `tool/call`——它证明 preset 装配到达模型，**证明不了任何 BizSim 工具流**。DSH 政策（`vendor/dsh/docs/testing.md` L55）："Every non-trivial model-, protocol-, or human-visible change adds or updates a keyless recorded-session scenario in the same PR"。

归档卡 `2026-11-30-dsh-test-doctrine-internalization` 把这件事留给 T-027，偏差理由是"需要真实密钥"。**这个理由只对 `recording: live` 成立。** DSH 自己的 `vendor/dsh/snapshots/session/skill-load/` 就是 `recording: authored`：手写的 `tool/call`、`{{message:N}}` id、手工 `stream` 数组，与 live 录制走同一条回放路径。authored 是 T-027 之下的合法台阶，**不需要密钥**。

**期望结果。** `snapshots/session/lead-bsim-init/`：用户让 Lead 建案，assistant 发一次 `bash` tool-call 跑真 `bsim init`，assistant 收尾；`workspace.final: true` + `workspace.expected/` 整树 oracle（类型化归一化后）；keyless 回放绿且有两个负控。它不证明"今天的模型会这么选"（T-027 的 live 录制），它证明"**今天的装配 + 今天的 `bsim` 在这条已知工具调用轨迹上产出已知的世界**"。

## 当前情况

- **未决 1 已解（authored stream 最小形状）**：`llm-replay` 的 `deriveReplayScript` 只读 `assistant/message.data.stream`（`test-support/llm-replay/src/index.ts` L499），经 `expandAssistantStream` 展开，最后一个 chunk 必须是 `finish`。`skill-load` 给出 8 成员模板：`block-start` → `xxx-chunks` → `block-start` → `tool-call-chunks`/`text-chunks` → `block-end`×2 → `usage` → `finish`。`replayState` 可省。
- **真实命令已核**：`start` skill 第 6 步——`node "${DSH_PROFILE_DIR:-$DSH_HOME/profiles/bizsim}/node_modules/dsh-bizsim-pack/scripts/bsim/cli.mjs" init --workspace <ws> --slug <s> --bp <file> --type <t> --question "<q>"`。路径是 env 引用，fixture 里无绝对路径。pack 无 `bin/`；`./bin/bsim` 是 init 在 run 目录里创建的解析器，init 之前不存在。
- **落盘形状已实测**（`runtime/proj/init-probe/`）：相对 `--bp sample.md --workspace .` 可用；产出 `runs/.bizsim.json`、`runs/.gitignore`（内容 `*`）、`runs/case-auth-test/` 下 ~48 个文件（含 `bin/bsim` 可执行）。6 个文件含易变内容：ISO 时间戳（`.bizsim.json`、`BP.source.json`、`checks.md`、`RUN.md`）、64-hex pack digest（`state.json`、`RUN_RECORD.md`、`RUN.md`）。任何 pack 改动都变 digest——整树字节比对会变噪音。
- **DSH 无 workspace 归一化钩子**：`captureWorkspaceSnapshot` 字节精确。
- **审批语义已核**：`ask` 下需审批的操作无人应答则 fail-closed；`never` 全拒。普通 bash 命令在 `workspace-write` 沙箱内不请求审批，无需改 policy。
- **嵌套 `.gitignore` 陷阱**：`runs/.gitignore` 内容 `*`，原样提交会让 git 忽略 `workspace.expected/runs/` 下所有兄弟文件；仓内无先例。
- 依赖：`snapshots-fixed-point`（已归档 `b184055e`）落地的不动点规则与 `tools/evidence/project-session.mjs`。

## 未决问题

无。

## 下一步

`node tools/backlog/move.mjs 2026-11-30-authored-tool-call-scenario --status 待落地` → `node tools/openspec/new-change.mjs authored-tool-call-scenario --issue 2026-11-30-authored-tool-call-scenario --no-spec` → 按方案落地 → 审查 → 归档。

## 方案与取舍

一个 `skip_specs: true` 变更（tests/assets only，不触 `packages/bizsim-pack/src/`）：

1. **场景目录** `snapshots/session/lead-bsim-init/`：
   - `snapshot.yml`：`version: 1`、`scenario: lead-bsim-init`、`profile: web`、`recording: authored`、`header: {class: lead, systemPromptSource: lead-short, toolSchemasSource: lead-short}`（同 class 字节相同，借 pin owner）、`workspace: {final: true}`。
   - `workspace/sample.md`：场景本地 BP seed（DSH："Workspace seeds stay scenario-local"），驱动回合前拷进临时 workspace。
   - `session.v4.jsonl`：header（`{{session:1}}`/`{{cwd}}`/`agentPreset: lead`）+ `permission/preset`/`sandbox/mode`/`approval/policy`（照 `lead-short`：workspace-write/ask）+ inbox 用户任务 + `turn/start` + `step/start` + `system/message` `{{system}}` + skill-catalog user message + `request/header` `{{tools}}` + `request/context` + `assistant/message` #1（`bash` tool-call，stream 8 成员）+ `tool/call` + `tool/result`（实测 stdout）+ `step/end` + `step/start` + `assistant/message` #2（收尾文本）+ `step/end` + `turn/end`。经 `project-session.mjs --check`。
   - `workspace.expected/`：实测落盘树经归一化后的全部文件，**不含** `runs/.gitignore`。
2. **归一化** `normalizeWorkspaceText(text, cwd)`：临时 workspace 绝对路径 → `{{cwd}}`；ISO 时间戳 → `{{time}}`；64-hex → `{{digest}}`。对期望与收割两侧同样施加；守卫 `normalize(expected) === expected`。这是 DSH 对 session log 的类型化 token 做法在 workspace oracle 上的延伸。
3. **`runs/.gitignore` 例外**：不提交；驱动单独断言其活内容恒为 `*\n`。每个路径都有着落（50 个按内容 + 1 个按内联断言），理由写进场景 README 与 `snapshots/AGENTS.md`。
4. **驱动**：从 `recorded-turn-replay.e2e.mjs` 抽 `bootAndReplay` 到 `tests/helpers/snapshot-replay.mjs`，参数化 `{fixture, mountReplay, seed}`，**用户任务从 fixture 的 inbox 事件读**（DSH：不重复进 input.json）；原 e2e 改为 import。新建 `tests/evidence/snapshot-scenarios.e2e.mjs` 遍历每个带 `snapshot.yml` 的场景：回放 → 断言 `turn/end completed` 且活日志 `assistant/message` 数 === fixture 数（`assertConsumed` 的可观察代理）→ 若 class 有 pin owner，比 stable prompt / catalog / tool schemas 到 **owner** 的 sidecar → 若 `workspace.final`，归一化整树比对 + `.gitignore` 内联断言。
5. **负控 ×2**：(a) 篡改 `workspace.expected/runs/case-auth-test/state.json` 一字 → 整树比对红；(b) 篡改 fixture 里 stream 的 tool-call `args`（把 slug 换成 `auth-other`）→ 落在不同 run 目录 → 整树比对红。
6. 登记：`snapshots/session/README.md`、`snapshots/AGENTS.md`（workspace oracle 节加归一化与 `.gitignore` 例外）、`tests/README.md`、`tools/README.md` 不变；`pnpm test:census`。

**取舍。**
- authored 不等 live：live 需 maintainer 有签名模型且在场；authored 今天就把"工具流被组装转录钉住"从 0 变 1。live 来时用 `project-session.mjs` 投影替换。
- 只钉一次 `bash init`，不重演 `start` skill 的 5 步（write BP → init → working_directory → session → rm）：那些是 skill 编排，属 live 范畴；本场景钉的是"Lead → bash → 真 bsim → 世界落盘"这一条最小工具流。
- 归一化而非排除易变文件：排除会丢掉 `state.json` 的其余字段与 `RUN_RECORD.md` 的结构；归一化保留它们。
- `.gitignore` 不提交而非 `git add -f`：强制加入后任何 `git add`/rename 都会静默丢文件，是维护者陷阱。
- 省略 DSH 的 runtime-context user message（含 checkout 绝对路径，环境绑定，非 BizSim 契约）；保留 skill catalog（是 BizSim 的）。
- 不引入 vitest / `defineAcpSnapshotSuite`：纯函数够用。

## 验收标准

- **AC1（结构）**：`snapshots/session/lead-bsim-init/` 经 `tests/evidence/snapshot-manifests.spec.mjs` 全部守卫绿（manifest 闭集、世代、不动点、`workspace.final` 配 oracle、pin owner 唯一且 sidecar 存在）；`node tools/evidence/project-session.mjs --check` 报 fixed point。
- **AC2（回放）**：`tests/evidence/snapshot-scenarios.e2e.mjs` 对 `lead-bsim-init` 绿——真 Loader 启动、无 provider I/O、活日志含 `tool/call` 且 `name: bash`、`runs/case-auth-test/state.json` 真落盘、归一化整树与 `workspace.expected/` 相等、`runs/.gitignore` 内容 `*\n`、活 `assistant/message` 数 === fixture 数；stable prompt / catalog / tool schemas 与 `lead-short` 的 sidecar 逐字相等（借用的 class 成立）。
- **AC3（负控）**：(a) 改 `workspace.expected` 一字 → 红；(b) 改录制 tool-call 的 slug → 红。两条实跑。
- **AC4（不回退）**：`recorded-turn-replay.e2e.mjs` 改为 import helper 后仍 2/2；`snapshot-manifests.spec.mjs` 10/10；`node checks/verify/verify.mjs --skip-pack` 全绿；spec + checks lane exit 0；census 同步；独立审查 APPROVE。
- **AC5（收口）**：变更归档；本卡 `已结` 逐项核销；`openspec/triggers.md` T-027 行改为"authored 台阶已落地，live 待签名模型"。

## Change map
- change_count: 1
- changes: authored-tool-call-scenario
- why_this_many: one tests/assets-only landing — the authored fixture, its workspace oracle, the shared driver extraction, and the iterating e2e are one "first tool-calling scenario" asset; none of them is verifiable without the others.
- not_split_because: the driver extraction exists only so the new scenario can replay; the scenario exists only to be replayed by it; the oracle exists only to be compared by the same test.
- landing_order: single change.

## 落地关联

- change: `authored-tool-call-scenario` (archived 2026-11-30)
- AC1: `snapshots/session/lead-bsim-init/snapshot.yml` + `node tools/evidence/project-session.mjs --check` 报 fixed point；`tests/evidence/snapshot-manifests.spec.mjs` 10/10
- AC2: `tests/evidence/snapshot-scenarios.e2e.mjs` 第 1 条——活日志含 `tool/call name: bash`、`state.json` 落盘、整树相等、`runs/.gitignore` 为 `*\n`、借用的 lead sidecar 逐字相等
- AC3: `tests/evidence/snapshot-scenarios.e2e.mjs` 第 3 条（期望改一字 → 红）与第 4 条（slug 改 `auth-other` → 红），实跑
- AC4: `tests/evidence/recorded-turn-replay.e2e.mjs` 2/2（改用 helper 后断言未变）；`node checks/verify/verify.mjs --skip-pack` 21 门 PASS；census 222
- AC5: 变更归档；`openspec/triggers.md` T-027 行改为"authored 台阶已落地，等签名模型做 live 重录"
