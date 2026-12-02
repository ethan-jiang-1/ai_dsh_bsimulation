---
status: 调查中
opened: 2026-12-02
severity: P1
fix: none
---

# BUG-339: unauthenticated write routes create and modify product state; the documented limit covers only the read path

## 症状

宿主页面要求登录 token，但 pack 注册的 8 条 `/bizsim/*` 路由全部不鉴权（其中 7 条已用无 cookie 请求逐条实测，含 `GET /bizsim/final` 吐出 837B 正文）。**读侧**是写下来的产品限制（见下），本卡只主张**写侧**：

- `POST /bizsim/cases/new`（无 cookie）→ **201**，并在请求指定的任意目录生成完整 case bundle；
- `POST /bizsim/run-settings?workspace=<另一个 home 的工作区>`（无 cookie）→ **200**，落盘 `runs/_run-settings.json`（**跨 home 写**）；
- `POST /bizsim/session/enter`、`POST /bizsim/workspace/default` 同样无需凭据。

对照：首页 `/` → 401；同一个 host 上 `GET /bizsim/workspace`、`GET /bizsim/projection?run=…` → 200（无 cookie）。

`docs/architecture/cockpit.md` 的 Limits 段落只覆盖读侧，逐字：

> The host route is a local dev **read path** and validates only a run bundle; it is not an authenticated multi-tenant API.

同一文件同一节把 `POST /bizsim/cases/new`、`POST /bizsim/session/enter`、`GET/POST /bizsim/run-settings` 明确列为 **write routes**。即写路由不在该限制范围内，"免凭据可创建案件/改设置"没有成文授权；而读侧越界按章程归 issue（"缺成文约束"与"已有 seam 未使用"分开记）。

（顺带一个文档缺口：该段落说 "registers seven routes ... plus two write routes"，实际注册 8 条，`POST /bizsim/workspace/default` 未被文档点名——`docs/architecture/cockpit.md:53` 对比 `packages/bizsim-pack/src/cockpit/routes.mjs` 的 8 个 `register`。）

契约出处：宿主为插件提供了统一鉴权 seam —— `vendor/dsh/packages/host/open-in-app/src/index.ts` 在 handler 开头调用 `connectionOf(ctx).requestRejection(req)`，注释写明 "browser authentication (the login-token cookie) gates every caller"；`vendor/dsh/packages/experimental/inspector/src/host/plugin.ts` 用 `ctx.connection.authorizeIndex`。即宿主能力存在，是 pack 注册路由时没有调用。

## 根因

<!-- 机制而非位置：trigger → mechanism → symptom；点名 owner（模块/符号），不写行号；
     说出哪些相邻路径必须不受影响（boundary），以及什么观察能证伪它。 -->

## 复现

```sh
P=<隔离 dev host 端口>          # 任一台 `bash runtime/explore/bin/isolate.sh up <dir> --port $P` 起的宿主
curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$P/"                     # 401
curl -s -o /dev/null -w '%{http_code}\n' "http://127.0.0.1:$P/bizsim/workspace"     # 200（无 cookie）
curl -s "http://127.0.0.1:$P/bizsim/projection?run=<另一个 home 的 run 绝对路径>" | head -c 200
curl -s -X POST -H 'content-type: application/json' -d '{"settings":{"locale":"en"}}' \
  -w '\n%{http_code}\n' "http://127.0.0.1:$P/bizsim/run-settings?workspace=<已存在的目录>"   # 200 并落盘
ls <已存在的目录>/runs/_run-settings.json
```

会话证据：`runtime/explore/c2-2026-12-02/evidence/1[0-4]-*`（无 cookie 与带 cookie 的对照、跨 home 投影响应体、写路由落盘快照）。

## 本该红的检查

- **入口**：宿主的 `requestRejection` seam 从未被 pack 的路由测试覆盖；`probes/e2e/*` 全部带 cookie 访问，没有一条"无 token 必须 401"的负例。
- **类型/契约**：`openspec/` 没有写"`/bizsim/*` 与页面同级鉴权"，所以 gate 也无从检查（这条缺成文约束本身应进 issue）。

## 修复编组

<!-- 单修写 solo；多修写 cluster。primary 写共同契约与全组卡号，member 在 同组 写 primary。
     编组边界是“一个契约家族（一条规则 + 必须应用它的 owner 集合）”，不是同一文件/同一波/同一症状。
     一个 cluster 用一个 fix change：primary 卡 --issue，其余 --carried。 -->
- 编组: <solo | cluster>
- 共同契约: <one sentence; cluster only>
- 同组: <BUG-xxx, ...; cluster only>
- 不并组: <BUG-yyy: different contract; optional>

## 修好判据

<!-- 永久回归 + 必须保持绿色的 boundary；测试最晚在 `已落修` 时存在。 -->
- 永久回归: <file> :: <test title>

## 红绿证据

<!-- 已落修必须填：prove-red 读下面的 ```diff 作为反向变异补丁（`git diff -R`）。 -->
- 先红: `node --test --test-name-pattern="<test title>" <file>` -> <observed failure>
- 后绿: 同一命令 -> pass
- 变异: `pnpm backlog:prove-red <card-id>`（反向补丁见下）

```diff
<reverse patch of the fix; must apply to HEAD>
```

## 修复关联

<!-- 必须至少命名一个存在的系统路径（代码/测试/文档/gate），用反引号。
     同时点名 fix change，以及扫过或有意留下的同类位置。 -->
