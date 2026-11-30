# Design

## Context

- persona 文本随每次 Lead 会话注入；`reference/COMMUNICATION.md` 由 `bsim init` 从 `scaffold/templates/run/reference/` 随案发牌，建案前不存在。
- 冻结面：`snapshots/session/lead-short/`（system-prompt/tool-schemas/skill-catalog sidecars）被 `recorded-turn-replay.e2e.mjs` 与 `snapshot-manifests.spec.mjs` 逐字断言；persona 任何改动都要 `BSIM_SNAPSHOT_REFRESH=1` 重写并人工过目 diff。
- 字节面：`agent/orchestration` 的 "Resident prompt … byte ceilings"（lead patchBytes ≤ 6200，当前 5420）。
- 模型可见 agent 平面（persona 是提示，不是代码）。

## Goals / Non-Goals

- Goals：Lead persona 的 `reference/...` 指针在两个阶段都有明确落点（建案后 = run 内文件；H0 = `start` 技能第 4 步的 H0 卡骨架）；契约用例锁住全部 shipped prompt/manual 的 `reference/...` 可解性；冻结快照同步刷新。
- Non-Goals：不改 H0 卡骨架内容；不改 init 发牌；不动 subagent/skill/scaffold 指针的语义（用例只锁住它们可解）。

## Decisions

- 选 `修好判据` 的第二分支：**显式声明 run 相对 + H0 前案回退**（不是把包内模板路径写进 persona——见 Alternatives）。
- persona 末句改为："阶段简报与决策卡格式：建案后读当前 run 的 reference/COMMUNICATION.md；H0 未建案时用 `start` 技能第 4 步的 H0 卡骨架，不要另找格式文件。"——同一句内含声明（建案后/当前 run）与回退（H0/start）两个标记，契约用例按标记断言。
- 契约用例的判定分支：每个 `reference/...` token (a) 必须在 `scaffold/templates/run/` 下存在（随每个 run 发牌）；(b) 若出现在 Lead persona（唯一前案阶段 preset），同行必须含 `建案后` 与（`H0` 或 `start`）标记。subagent 预设、Lead skills、scaffold manuals 只受 (a) 约束——它们的读者都在建案后。
- sidecar 刷新用 `BSIM_SNAPSHOT_REFRESH=1` 驱动既有 replay 写侧边车，diff 人工过目后提交；`assembled.json` 由 `pnpm surface:record` 重录。

## Alternatives

- 把包内模板路径（`node_modules/dsh-bizsim-pack/scaffold/templates/run/reference/COMMUNICATION.md`）写进 persona：拒绝——persona 无 `DSH_PROFILE_DIR` 之类的环境知识（start 技能里的 `${DSH_PROFILE_DIR:-…}` 写法是技能职责，不是 persona 职责）；绝对安装路径不可移植；dev `link:` 下 `find` 都不下降，等于把断点换成更长的断点。
- 让 `bsim setup`/init 预发一份 `reference/` 到 workspace：拒绝——违反"case data stays outside the pack"的精神与现有 phase-aware init 结构（reference 随案，不随 workspace）。
- 只改 start 技能、不动 persona：拒绝——H0 的失败链起点是 persona 指针；技能骨架早已存在，缺的是"在 H0 用骨架而不是找文件"这句话在注入提示里。

## Risks / Trade-offs

- persona 字节增长（≈+121 bytes → lead patchBytes ≈5541/6200）：预算内，`surface:record` 重录 + 预算门复核。
- 冻结 sidecar 的 diff 需要人工过目：一行 persona 改动 → prompt sidecar 一行 diff，评审里逐字核对。
- 契约用例按标记断言（`建案后`/`H0`/`start`）是文本契约——preset 行的最低证据本就是结构契约（testing.md "preset / skill / scaffold" 行），逐字冻结面（replay）保证模型真的收到这句话。

## Migration Plan

- none: 无运行/档案迁移；已建案的 run 不受影响（声明只写明既有语义）。

## Open Questions

- none
