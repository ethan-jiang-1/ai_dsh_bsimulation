---
status: 已结
opened: 2026-12-02
type: Task
review: agent
reviewed: 2026-12-03
reviewer: agent:owner
review_note: Codified localhost single-user read-route root-set contract and threat model in cockpit.md and cockpit/projection/spec.md; 41/41 route tests pass.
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

1. 已裁定取 **方案 1/3（保留写侧严格边界，将读侧契约明确成文）**：DSH Web 面向单机单用户 localhost 运行；读路由接受本机任意满足 `isRunDir`（绝对路径 + `state.json` + `RUN_RECORD.md`，内部产物读取受 `G17`/`G18` containment 保护）的 run bundle，不要求预先登记进 DSH workspace registry；写路由维持鉴权 + `assertWorkspace` + `enterSession` 严格边界。

## 下一步

- [x] 通过 OpenSpec change `cockpit-read-root-set-contract` 将读路由允许的根集合与威胁模型写入 `docs/architecture/cockpit.md` 与 `openspec/specs/cockpit/projection/spec.md`，并在 `tests/lib/cockpit/routes-adversarial.spec.mjs` 补充注册表外合法 run 可读及非 run/相对路径拒读负例。

## 方案与取舍

- **选择：成文化“localhost 单用户本机任意合法 run bundle 可读”并保留写侧严格边界**。理由：客户端与 CLI 单 run 会话确实会直接传未进 registry 的本地路径；所有产物读均受 `G17`/`G18` containment 限制且所有写路由均受鉴权 + `assertWorkspace` + `enterSession` 约束，强行按 registry 拦截读路由会误伤合法本地用例而不提供额外多租户安全收益。
- **不选：将读路由收紧到 DSH workspace registry**。该方案会破坏单 run 会话与本地书签，且 localhost 单用户模型并不做多租户隔离。

## 验收标准

- AC1：`docs/architecture/cockpit.md`（`## Limits`）与 `openspec/specs/cockpit/projection/spec.md` 明确写明 `/bizsim/*` 读路由接受的根集合（任意本机绝对 `isRunDir` 路径 + `G17`/`G18` 产物约束）及 localhost 单用户威胁模型，与写侧边界一致。
- AC2：`tests/lib/cockpit/routes-adversarial.spec.mjs` 补齐测试：registry 外合法 run bundle 可读（200）、相对路径或缺少 `RUN_RECORD.md`/`state.json` 的普通本机目录被读路由拒绝（404 `not-a-run`）。

## Change map
- change_count: 1
- changes: cockpit-read-root-set-contract
- why_this_many: 单一能力 `cockpit/projection` 内的读路由根集合契约与威胁模型成文化。
- not_split_because: 规格条款、架构文档 Limits 与对抗负例同属同一契约表述。
- landing_order: cockpit-read-root-set-contract

## 落地关联

- change: `cockpit-read-root-set-contract` (archived 2026-12-03)
- AC1: `docs/architecture/cockpit.md` (`## Limits`) + `openspec/specs/cockpit/projection/spec.md` (`Single host projection store stays read-only and race-safe`)
- AC2: `tests/lib/cockpit/routes-adversarial.spec.mjs` (`/bizsim/* read routes accept unregistered local run bundles under localhost single-user model and reject non-bundle or relative paths`)
