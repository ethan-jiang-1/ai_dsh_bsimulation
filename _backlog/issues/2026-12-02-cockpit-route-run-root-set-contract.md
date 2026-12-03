---
status: 推敲中
opened: 2026-12-02
type: Task
---

# Issue: no written contract for which run roots /bizsim/* accepts; read routes reach any run bundle on the machine

## 问题与期望结果

**问题**。`/bizsim/projection?run=<绝对路径>`、`/bizsim/final?run=…`、`/bizsim/run-settings?workspace=…` 的路径来自客户端查询参数，产品只校验"绝对目录 + `state.json` + `RUN_RECORD.md`"（`routes.mjs::runFrom` → `isRunDir`），**没有**"run 必须在已注册工作区内"的规则，也没有任何文档写清楚允许的根集合。

实测（无 cookie 即可）：`?run=` 指向**另一个 home** 的 run bundle → 200 + 完整投影。按产品目前的实现，这是"本机任意 run bundle 可读"。按章程 C2：**没有成文约束本身就是一条发现**，记 issue 而不是 bug。

**期望结果**。把"哪些根可被路由接受"写成契约，并与威胁模型一致。三选一（见「方案与取舍」）：

1. 明确写"localhost 单用户本机任意合法 `isRunDir` run bundle 可读"并给出威胁模型（localhost、单用户、不做多租户），写侧继续保持严格的鉴权 + `assertWorkspace` + `enterSession` 约束；
2. 把读路由也限定为"DSH workspace registry 中已注册的工作区 + 当前会话绑定的 run"——需要处理独立"单 run 会话"与非 registry 书签兼容性。

## 当前情况

- 写侧现状（已在 `BUG-339` / `BUG-368` / `BUG-379` / `BUG-380` / `BUG-383` / `BUG-406` 修复归档）：所有写路由（`POST /bizsim/cases/new`、`POST /bizsim/run-settings`、`POST /bizsim/workspace/default`、`POST /bizsim/session/enter`）均已执行 `callerRefusal` 鉴权，并经 `assertWorkspace` / `enterSession` 拒绝相对路径、保护根、DSH `default-workspace`、归档/嵌套/legacy cwd 案件及 symlink 覆写。
- 读侧现状：`packages/bizsim-pack/src/cockpit/routes.mjs::runFrom` 对 `/bizsim/projection?run=<绝对路径>` 与 `/bizsim/final?run=...` 仍只检查 `isDirectoryPath` + `hasDirectStateFile` + `isRunDir`（产物读取受 `G17`/`G18` 约束），不要求 `run` 位于 DSH workspace registry 内；`POST /bizsim/cases` 只读客户端传入的 `paths`。
- 成文：`docs/architecture/cockpit.md`（"Every run path must be an absolute directory with `state.json` and `RUN_RECORD.md`"）描述的是**格式**而非**根集合**，也未明确写出 localhost 单用户读路径威胁模型；`openspec/specs/cockpit/projection/spec.md` 只写了 `Read routes keep the documented local-dev behaviour`。
- 证据：`runtime/explore/c2-2026-12-02/evidence/{11,12,13,14,40,41,117}`（跨 home 读 200）。

## 未决问题

1. 读路由允许的根集合取向：在保留写侧已收紧边界的前提下，明确将读侧成文契约定义为"localhost 单用户本机任意合法 `isRunDir` run bundle 可读（受 `G17`/`G18` containment 保护）"，还是强行限制为仅 DSH workspace registry 已注册工作区？

## 下一步

- [ ] 选定读侧契约（推荐方案 3：保留本机单用户读路径并写入 `docs/architecture/cockpit.md` + `cockpit/projection/spec.md` 威胁模型与负例测试，维持写侧严格校验）。

## 方案与取舍

- **选择：先补成文契约，再决定是否收紧**。理由是客户端当前确实会传任意 cwd/runRoot，直接收紧可能打断"单 run 会话"与旧书签；先把现状写清楚，才能判断收紧的代价。
- **不选：把这条并入 BUG-339**。鉴权与根集合是两个不同的契约（一个是谁能调用、一个是能碰哪些根），混在一起会让修复边界不清。

## 验收标准

- AC1：`docs/architecture/cockpit.md`（或 openspec spec）有成文条款写明 `/bizsim/*` 接受的根集合，且与实现一致。
- AC2：若选择收紧，测试断言"registry 外的 run 路径被拒绝"，且"单 run 会话"路径仍可用。
- AC3：若选择保留宽松读，补一条威胁模型说明（localhost、单用户、无多租户）与对应负例。
