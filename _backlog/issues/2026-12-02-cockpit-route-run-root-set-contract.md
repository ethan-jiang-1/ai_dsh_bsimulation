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

1. 明确写"本机任意 run bundle 可读"并给出威胁模型（localhost、单用户、不做多租户）——零代码改动，只补文档与一条负例测试；
2. 限定为"DSH workspace registry 中已注册的工作区 + 当前会话绑定的 run"——需要改 `runFrom`/`run-settings` 的接受判据，并处理"单 run 会话"路径；
3. 保留宽松读、收紧写：写路由只接受已注册工作区。

## 当前情况

- 实现：`packages/bizsim-pack/src/cockpit/routes.mjs::runFrom` 只做 `isDirectoryPath` + `hasDirectStateFile` + `isRunDir`；`/bizsim/final`、`/bizsim/run-settings`、`/bizsim/cases` 各自复用同一套路径参数。
- 成文：`docs/architecture/cockpit.md`（"Every run path must be an absolute directory with `state.json` and `RUN_RECORD.md`"）——它描述的是**格式**，不是**根集合**；同文件 Limits 只说 "local dev read path … not an authenticated multi-tenant API"。
- 证据：`runtime/explore/c2-2026-12-02/evidence/{11,12,13,14,40,41,117}`（跨 home 读 200；无 cookie 下同样成立）。
- 相关但不同：鉴权缺口本身按成文限制归 BUG-339（只主张写侧）；本卡只讨论"根集合"这条契约。

## 未决问题

1. 产品是否接受"本机任意 run bundle 可读"？若接受，是否需要在 `docs/architecture/cockpit.md` 的 Limits 里写明，并补一条"非本机调用不可达"的威胁模型？
2. 收紧到 registry 是否会破坏"单 run 会话"（`resolveRunForSession` 从 cwd 解析）？需要先枚举客户端实际会传哪些 `run` 值（`packages/bizsim-pack/src/client/store.mjs` 传 session cwd；`packages/bizsim-pack/src/client/surfaces/doc-actions.mjs` 传 runRoot）。
3. 写路由（`cases/new`、`run-settings`、`workspace/default`）是否应该比读路由更严？

## 下一步

- [ ] 人回答未决问题 1（决定是补文档还是改实现）。
- [ ] 若补文档：在 `docs/architecture/cockpit.md` 写"接受的根集合 + 威胁模型"，并加一条负例测试（registry 外路径的行为）。
- [ ] 若改实现：先写红测（跨 home `?run=` 必须拒绝），走 bug-fix。

## 方案与取舍

- **选择：先补成文契约，再决定是否收紧**。理由是客户端当前确实会传任意 cwd/runRoot，直接收紧可能打断"单 run 会话"与旧书签；先把现状写清楚，才能判断收紧的代价。
- **不选：把这条并入 BUG-339**。鉴权与根集合是两个不同的契约（一个是谁能调用、一个是能碰哪些根），混在一起会让修复边界不清。

## 验收标准

- AC1：`docs/architecture/cockpit.md`（或 openspec spec）有成文条款写明 `/bizsim/*` 接受的根集合，且与实现一致。
- AC2：若选择收紧，测试断言"registry 外的 run 路径被拒绝"，且"单 run 会话"路径仍可用。
- AC3：若选择保留宽松读，补一条威胁模型说明（localhost、单用户、无多租户）与对应负例。
